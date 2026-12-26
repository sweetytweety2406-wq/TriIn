import jwt from 'jsonwebtoken';
import Message from '../models/Message.js';
import Membership from '../models/Membership.js';
import Conversation from '../models/Conversation.js';

export const initSockets = (io) => {
  // Authenticated Socket Handshake
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Unauthorized socket connection'));
    }
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch {
      next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket) => {
    /* console.log(`Socket connected: ${socket.user.name} (${socket.id})`); */

    socket.on('join_channel', (channelId) => {
      socket.join(`channel:${channelId}`);
    });

    socket.on('leave_channel', (channelId) => {
      socket.leave(`channel:${channelId}`);
    });

    // --- VibeIn 1-to-1 DM Rooms ---
    socket.on('join_dm', (conversationId) => {
      if (conversationId) socket.join(`dm:${conversationId}`);
    });

    socket.on('leave_dm', (conversationId) => {
      if (conversationId) socket.leave(`dm:${conversationId}`);
    });

    socket.on('send_dm', async ({ conversationId, content }, ack) => {
      try {
        if (!conversationId || !content?.trim()) {
          return ack?.({ ok: false, error: 'Missing conversationId or content' });
        }

        const saved = await Message.create({
          conversationId,
          senderId: socket.user.id,
          content: content.trim(),
        });

        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: content.trim(),
          lastMessageAt: new Date(),
        });

        const payload = {
          id: saved._id.toString(),
          conversationId: conversationId.toString(),
          senderId: socket.user.id,
          name: socket.user.name || 'User',
          initials: (socket.user.name || 'U').slice(0, 2).toUpperCase(),
          text: saved.content,
          time: new Date(saved.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          edited: false,
          reactions: [],
        };

        io.to(`dm:${conversationId}`).emit('new_dm_message', payload);
        ack?.({ ok: true, message: payload });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on('send_message', async ({ workspaceId, channelId, content }, ack) => {
      try {
        const saved = await Message.create({
          workspaceId,
          channelId,
          senderId: socket.user.id,
          content,
        });

        const payload = {
          id: saved._id,
          channelId,
          senderId: socket.user.id,
          name: socket.user.name,
          initials: socket.user.name.slice(0, 2).toUpperCase(),
          text: saved.content,
          time: new Date(saved.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        io.to(`channel:${channelId}`).emit('new_message', payload);
        if (ack) ack({ ok: true, message: payload });
      } catch (err) {
        if (ack) ack({ ok: false, error: 'Failed to save message' });
      }
    });

    // Edit a message (sender only)
    socket.on('edit_message', async ({ messageId, channelId, content }, ack) => {
      try {
        if (!content?.trim()) {
          return ack?.({ ok: false, error: 'Message cannot be empty' });
        }

        const message = await Message.findById(messageId);
        if (!message) {
          return ack?.({ ok: false, error: 'Message not found' });
        }

        if (message.senderId.toString() !== socket.user.id) {
          return ack?.({ ok: false, error: 'You can only edit your own messages' });
        }

        message.content = content.trim();
        message.edited = true;
        await message.save();

        io.to(`channel:${channelId}`).emit('message_edited', {
          id: message._id.toString(),
          channelId,
          text: message.content,
          edited: true,
        });

        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: 'Failed to edit message' });
      }
    });

    // Delete a message (sender OR workspace Owner/Admin)
    socket.on('delete_message', async ({ messageId, workspaceId, channelId }, ack) => {
      try {
        const message = await Message.findById(messageId);
        if (!message) {
          return ack?.({ ok: false, error: 'Message not found' });
        }

        const isSender = message.senderId.toString() === socket.user.id;
        let isPrivileged = false;

        if (!isSender) {
          const membership = await Membership.findOne({
            workspaceId,
            userId: socket.user.id,
          });
          isPrivileged = ['Owner', 'Admin'].includes(membership?.role);
        }

        if (!isSender && !isPrivileged) {
          return ack?.({ ok: false, error: 'Permission denied' });
        }

        await message.deleteOne();

        io.to(`channel:${channelId}`).emit('message_deleted', {
          id: messageId,
          channelId,
        });

        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: 'Failed to delete message' });
      }
    });

    // Toggle an emoji reaction on a message
    socket.on('toggle_reaction', async ({ messageId, channelId, emoji }, ack) => {
      try {
        if (!emoji) return ack?.({ ok: false, error: 'Emoji is required' });

        const message = await Message.findById(messageId);
        if (!message) return ack?.({ ok: false, error: 'Message not found' });

        const userId = socket.user.id;
        let reaction = message.reactions.find((r) => r.emoji === emoji);

        if (!reaction) {
          message.reactions.push({ emoji, users: [userId] });
        } else {
          const idx = reaction.users.findIndex((id) => id.toString() === userId);
          if (idx > -1) {
            reaction.users.splice(idx, 1);
            if (reaction.users.length === 0) {
              message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
            }
          } else {
            reaction.users.push(userId);
          }
        }

        await message.save();

        const formattedReactions = message.reactions.map((r) => ({
          emoji: r.emoji,
          users: r.users.map((id) => id.toString()),
        }));

        io.to(`channel:${channelId}`).emit('message_reacted', {
          id: message._id.toString(),
          channelId,
          reactions: formattedReactions,
        });

        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: 'Failed to toggle reaction' });
      }
    });

    socket.on('typing_start', ({ channelId }) => {
      socket.to(`channel:${channelId}`).emit('user_typing', {
        name: socket.user.name,
        channelId,
      });
    });

    socket.on('typing_stop', ({ channelId }) => {
      socket.to(`channel:${channelId}`).emit('user_stop_typing', { channelId });
    });

    // --- WebRTC Call Signaling ---
    socket.on('call:offer', ({ channelId, offer, mode }) => {
      socket.to(`channel:${channelId}`).emit('call:offer', {
        from: socket.user.id,
        name: socket.user.name,
        offer,
        mode, // 'audio' | 'video'
      });
    });

    socket.on('call:answer', ({ channelId, answer }) => {
      socket.to(`channel:${channelId}`).emit('call:answer', {
        from: socket.user.id,
        answer,
      });
    });

    socket.on('call:ice-candidate', ({ channelId, candidate }) => {
      socket.to(`channel:${channelId}`).emit('call:ice-candidate', {
        from: socket.user.id,
        candidate,
      });
    });

    socket.on('call:end', ({ channelId }) => {
      socket.to(`channel:${channelId}`).emit('call:end', {
        from: socket.user.id,
      });
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.user.name}`);
    });
  });
};
