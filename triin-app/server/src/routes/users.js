import express from 'express';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

// 1. Search friends by @username
router.get('/search', verifyToken, async (req, res) => {
  try {
    const raw = (req.query.q || '').trim().replace(/^@/, '');
    if (!raw) return res.json([]);

    const regex = new RegExp(raw, 'i');
    const users = await User.find({
      _id: { $ne: req.user.id },
      $or: [{ username: regex }, { name: regex }, { email: regex }],
    })
      .select('name username email')
      .limit(10)
      .lean();

    res.json(
      users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        username: u.username || u.email.split('@')[0],
        email: u.email,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Search failed', error: err.message });
  }
});

// 2. Get ALL my VibeIn 1-to-1 conversations (for sidebar)
router.get('/conversations', verifyToken, async (req, res) => {
  try {
    const convos = await Conversation.find({ participants: req.user.id })
      .populate('participants', 'name username email')
      .sort({ lastMessageAt: -1 })
      .lean();

    const formatted = convos.map((c) => {
      const friend = c.participants.find((p) => p._id.toString() !== req.user.id);
      return {
        id: c._id.toString(),
        friend: friend
          ? {
              id: friend._id.toString(),
              name: friend.name,
              username: friend.username || friend.email.split('@')[0],
            }
          : null,
        lastMessage: c.lastMessage,
        lastMessageAt: c.lastMessageAt,
      };
    });

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load chats', error: err.message });
  }
});

// 3. Open or create a 1-to-1 conversation (NO Workspace created!)
router.post('/dm', verifyToken, async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId) {
      return res.status(400).json({ message: 'targetUserId is required' });
    }

    const friend = await User.findById(targetUserId).select('name username email');
    if (!friend) {
      return res.status(404).json({ message: 'User not found' });
    }

    let convo = await Conversation.findOne({
      participants: { $all: [req.user.id, targetUserId], $size: 2 },
    });

    if (!convo) {
      convo = await Conversation.create({
        participants: [req.user.id, targetUserId],
      });
    }

    res.json({
      id: convo._id.toString(),
      friend: {
        id: friend._id.toString(),
        name: friend.name,
        username: friend.username || friend.email.split('@')[0],
      },
      lastMessage: convo.lastMessage,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to open DM', error: err.message });
  }
});

// 4. Get messages for a 1-to-1 conversation
router.get('/conversations/:id/messages', verifyToken, async (req, res) => {
  try {
    const msgs = await Message.find({ conversationId: req.params.id })
      .sort({ createdAt: 1 })
      .populate('senderId', 'name')
      .lean();

    res.json(
      msgs.map((m) => ({
        id: m._id.toString(),
        conversationId: m.conversationId?.toString(),
        senderId: m.senderId?._id?.toString() || m.senderId?.toString(),
        name: m.senderId?.name || 'User',
        initials: (m.senderId?.name || 'U').slice(0, 2).toUpperCase(),
        text: m.content,
        time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        edited: m.edited,
        reactions: m.reactions || [],
      }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load messages', error: err.message });
  }
});

export default router;
