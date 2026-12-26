import express from 'express';
import crypto from 'crypto';
import Workspace from '../models/Workspace.js';
import Membership from '../models/Membership.js';
import Channel from '../models/Channel.js';
import Message from '../models/Message.js';
import { verifyToken } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = express.Router();

// All routes below require a valid JWT
router.use(verifyToken);


// Helper to generate a clean invite code (e.g., WORK-A1B2C3)
const generateInviteCode = (mode) => {
  const prefix = mode.slice(0, 4).toUpperCase();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${suffix}`;
};

// GET /api/workspaces?mode=workin
router.get('/', async (req, res) => {
  try {
    const memberships = await Membership.find({ userId: req.user.id }).populate('workspaceId');
    let list = memberships
      .filter((m) => m.workspaceId)
      .map((m) => ({
        id: m.workspaceId._id,
        name: m.workspaceId.name,
        short: m.workspaceId.short,
        mode: m.workspaceId.mode,
        inviteCode: m.workspaceId.inviteCode,
        role: m.role,
      }));

    if (req.query.mode) {
      list = list.filter((w) => w.mode === req.query.mode);
    }

    res.json(list);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load workspaces', error: err.message });
  }
});

// POST /api/workspaces
router.post('/', async (req, res) => {
  try {
    const { name, mode = 'workin' } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ message: 'Workspace name is required' });
    }

    const short = name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const workspace = await Workspace.create({
      name: name.trim(),
      short: short || 'WS',
      mode,
      ownerId: req.user.id,
      inviteCode: generateInviteCode(mode),
    });

    await Membership.create({
      workspaceId: workspace._id,
      userId: req.user.id,
      role: 'Owner',
    });

    const generalChannel = await Channel.create({
      workspaceId: workspace._id,
      name: 'general',
      desc: `General discussion for ${workspace.name}`,
      isPrivate: false,
      members: [req.user.id],
      createdBy: req.user.id,
    });

    res.status(201).json({
      workspace: {
        id: workspace._id,
        name: workspace.name,
        short: workspace.short,
        mode: workspace.mode,
        inviteCode: workspace.inviteCode,
        role: 'Owner',
      },
      defaultChannel: {
        id: generalChannel._id,
        name: generalChannel.name,
        desc: generalChannel.desc,
        isPrivate: generalChannel.isPrivate,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create workspace', error: err.message });
  }
});

// POST /api/workspaces/join
router.post('/join', async (req, res) => {
  try {
    const { inviteCode } = req.body;
    const workspace = await Workspace.findOne({ inviteCode: inviteCode?.trim().toUpperCase() });
    if (!workspace) {
      return res.status(404).json({ message: 'Invalid invite code' });
    }

    await Membership.findOneAndUpdate(
      { workspaceId: workspace._id, userId: req.user.id },
      { $setOnInsert: { role: 'Member' } },
      { upsert: true, returnDocument: 'after' }
    );

    res.json({
      id: workspace._id,
      name: workspace.name,
      short: workspace.short,
      mode: workspace.mode,
      inviteCode: workspace.inviteCode,
      role: 'Member',
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to join workspace', error: err.message });
  }
});

// GET /api/workspaces/:workspaceId/channels
router.get('/:workspaceId/channels', async (req, res) => {
  try {
    const channels = await Channel.find({ workspaceId: req.params.workspaceId }).sort({ createdAt: 1 });
    res.json(
      channels.map((ch) => ({
        id: ch._id,
        name: ch.name,
        desc: ch.desc,
        isPrivate: ch.isPrivate,
        unread: 0,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load channels', error: err.message });
  }
});

// POST /api/workspaces/:workspaceId/channels (Owner/Admin only)
router.post('/:workspaceId/channels', requireRole('Owner', 'Admin'), async (req, res) => {
  try {
    const { name, desc = '', isPrivate = false } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ message: 'Channel name is required' });
    }

    const channel = await Channel.create({
      workspaceId: req.params.workspaceId,
      name: name.trim().toLowerCase().replace(/\s+/g, '-'),
      desc,
      isPrivate,
      members: [req.user.id],
      createdBy: req.user.id,
    });

    res.status(201).json({
      id: channel._id,
      name: channel.name,
      desc: channel.desc,
      isPrivate: channel.isPrivate,
      unread: 0,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create channel', error: err.message });
  }
});

// GET /api/workspaces/:workspaceId/channels/:channelId/messages
router.get('/:workspaceId/channels/:channelId/messages', async (req, res) => {
  try {
    const messages = await Message.find({
      workspaceId: req.params.workspaceId,
      channelId: req.params.channelId,
    })
      .populate('senderId', 'name email')
      .sort({ createdAt: 1 })
      .limit(100);

    res.json(
      messages.map((m) => ({
        id: m._id,
        channelId: m.channelId,
        senderId: m.senderId?._id?.toString(),
        name: m.senderId?.name || 'Unknown',
        initials: (m.senderId?.name || 'U').slice(0, 2).toUpperCase(),
        role: 'Member',
        text: m.content,
        edited: m.edited || false,
        reactions: (m.reactions || []).map((r) => ({
          emoji: r.emoji,
          users: (r.users || []).map((id) => id.toString()),
        })),
        time: new Date(m.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load messages', error: err.message });
  }
});

// GET /api/workspaces/:workspaceId/members
router.get('/:workspaceId/members', async (req, res) => {
  try {
    const memberships = await Membership.find({ workspaceId: req.params.workspaceId })
      .populate('userId', 'name email')
      .sort({ createdAt: 1 });

    res.json(
      memberships
        .filter((m) => m.userId)
        .map((m) => ({
          id: m.userId._id,
          name: m.userId.name,
          email: m.userId.email,
          initials: m.userId.name.slice(0, 2).toUpperCase(),
          role: m.role,
          status: 'online',
        }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load members', error: err.message });
  }
});

export default router;
