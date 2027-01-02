import express from 'express';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { verifyToken } from '../middleware/auth.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import Status from '../models/Status.js';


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
// 4. Get messages for a 1-to-1 conversation
router.get('/conversations/:id/messages', verifyToken, async (req, res) => {
  try {
    const msgs = await Message.find({ conversationId: req.params.id })
      .sort({ createdAt: 1 })
      .populate('senderId', 'name')
      .lean();

    // 👇 REPLACE the old res.json(...) with this one:
    res.json(
      msgs.map((m) => ({
        id: m._id.toString(),
        conversationId: m.conversationId?.toString(),
        senderId: m.senderId?._id?.toString() || m.senderId?.toString(),
        name: m.senderId?.name || 'User',
        initials: (m.senderId?.name || 'U').slice(0, 2).toUpperCase(),
        text: m.content,
        messageType: m.messageType || 'text',
        mediaUrl: m.mediaUrl || '',
        time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        edited: m.edited,
        reactions: m.reactions || [],
      }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load messages', error: err.message });
  }
});


// 1. Get my social stats + friends, pending requests & followers
router.get('/social', verifyToken, async (req, res) => {
  try {
    const me = await User.findById(req.user.id)
      .populate('friends', 'name username')
      .populate('followers', 'name username')
      .populate('friendRequests.from', 'name username');

    const pendingRequests = (me.friendRequests || []).filter((r) => r.status === 'pending');

    res.json({
      counts: {
        friends: me.friends.length,
        followers: me.followers.length,
        following: me.following.length,
        requests: pendingRequests.length,
      },
      friends: me.friends.map((u) => ({ id: u._id, name: u.name, username: u.username })),
      followers: me.followers.map((u) => ({ id: u._id, name: u.name, username: u.username })),
      requests: pendingRequests.map((r) => ({
        id: r._id,
        from: { id: r.from._id, name: r.from.name, username: r.from.username },
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load social data' });
  }
});

// 2. Send a friend request (+ auto-follow)
router.post('/friend-request', verifyToken, async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (targetUserId === req.user.id) {
      return res.status(400).json({ message: 'Cannot add yourself' });
    }

    const [me, target] = await Promise.all([
      User.findById(req.user.id),
      User.findById(targetUserId),
    ]);
    if (!target) return res.status(404).json({ message: 'User not found' });

    const alreadyFriends = me.friends.some((id) => id.equals(target._id));
    if (alreadyFriends) return res.status(400).json({ message: 'Already friends' });

    const alreadyRequested = target.friendRequests.some(
      (r) => r.from.equals(me._id) && r.status === 'pending'
    );
    if (alreadyRequested) return res.status(400).json({ message: 'Request already sent' });

    target.friendRequests.push({ from: me._id, status: 'pending' });

    // Also add follower/following link
    if (!me.following.some((id) => id.equals(target._id))) me.following.push(target._id);
    if (!target.followers.some((id) => id.equals(me._id))) target.followers.push(me._id);

    await Promise.all([me.save(), target.save()]);
    res.json({ message: 'Friend request sent!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to send request' });
  }
});

// 3. Accept or reject a friend request
router.post('/friend-request/respond', verifyToken, async (req, res) => {
  try {
    const { requestId, action } = req.body; // action: 'accept' | 'reject'
    const me = await User.findById(req.user.id);
    const reqItem = me.friendRequests.id(requestId);
    if (!reqItem) return res.status(404).json({ message: 'Request not found' });

    if (action === 'accept') {
      reqItem.status = 'accepted';
      const sender = await User.findById(reqItem.from);

      if (!me.friends.some((id

      ) => id.equals(sender._id))) me.friends.push(sender._id);
      if (!sender.friends.some((id) => id.equals(me._id))) sender.friends.push(me._id);

      await Promise.all([me.save(), sender.save()]);
      return res.json({ message: 'Friend request accepted!' });
    }

    reqItem.status = 'rejected';
    await me.save();
    res.json({ message: 'Friend request rejected' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to respond to request' });
  }
});

// Create uploads folder if it doesn't exist
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
});

// Upload audio or video message
router.post('/upload', verifyToken, upload.single('media'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    res.json({ url: fileUrl, filename: req.file.filename });
  } catch (err) {
    res.status(500).json({ message: 'Upload failed', error: err.message });
  }
});

// 5. Get Friends-Only Stories (own + accepted friends only, last 24h)
router.get('/stories', verifyToken, async (req, res) => {
  try {
    const me = await User.findById(req.user.id).select('friends');
    const allowedUserIds = [req.user.id, ...(me.friends || [])];

    const stories = await Status.find({
      userId: { $in: allowedUserIds },
      mode: 'vibein',
    })
      .populate('userId', 'name username')
      .populate('viewers', 'name username')
      .sort({ createdAt: -1 })
      .lean();

    const formatted = stories.map((s) => ({
      id: s._id.toString(),
      user: s.userId
        ? {
            id: s.userId._id.toString(),
            name: s.userId.name,
            username: s.userId.username || '',
          }
        : null,
      type: s.type,
      text: s.text,
      mediaUrl: s.mediaUrl,
      bgColor: s.bgColor,
      viewers: s.viewers || [],
      reactions: s.reactions || [],
      seen: (s.viewers || []).some((v) => v._id?.toString() === req.user.id),
      createdAt: s.createdAt,
    }));

    res.json({ stories: formatted });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load stories', error: err.message });
  }
});

// 6. Mark a story as viewed
router.post('/stories/:id/view', verifyToken, async (req, res) => {
  try {
    await Status.findByIdAndUpdate(req.params.id, {
      $addToSet: { viewers: req.user.id },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to mark story viewed', error: err.message });
  }
});

// 7. React to a story with an emoji
router.post('/stories/:id/react', verifyToken, async (req, res) => {
  try {
    const { emoji } = req.body;
    if (!emoji) return res.status(400).json({ message: 'Emoji is required' });

    const story = await Status.findById(req.params.id);
    if (!story) return res.status(404).json({ message: 'Story not found' });

    const existing = story.reactions.find((r) => r.user?.toString() === req.user.id);
    if (existing) {
      existing.emoji = emoji;
    } else {
      story.reactions.push({ user: req.user.id, emoji });
    }

    await story.save();
    res.json({ ok: true, reactions: story.reactions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to react to story', error: err.message });
  }
});


// 8. Create a new VibeIn Story (saves to MongoDB Status model)
router.post('/stories', verifyToken, async (req, res) => {
  try {
    const { type, text, mediaUrl, bgColor } = req.body;
    const story = await Status.create({
      userId: req.user.id,
      mode: 'vibein',
      type: type || 'image',
      text: text || '',
      mediaUrl: mediaUrl || '',
      bgColor: bgColor || '#a855f7',
    });

    const populated = await story.populate('userId', 'name username');
    res.status(201).json({
      story: {
        id: populated._id.toString(),
        user: {
          id: populated.userId._id.toString(),
          name: populated.userId.name,
          username: populated.userId.username || '',
        },
        type: populated.type,
        text: populated.text,
        mediaUrl: populated.mediaUrl,
        bgColor: populated.bgColor,
        viewers: [],
        reactions: [],
        seen: false,
        createdAt: populated.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to post story', error: err.message });
  }
});



export default router;
