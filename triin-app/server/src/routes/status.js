import express from 'express';
import Status from '../models/Status.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.use(verifyToken);

// GET /api/status?mode=vibein
router.get('/', async (req, res) => {
  try {
    const filter = req.query.mode ? { mode: req.query.mode } : {};
    const statuses = await Status.find(filter)
      .populate('userId', 'name')
      .sort({ createdAt: 1 }); // Oldest -> Newest inside a user's story reel

    res.json(
      statuses
        .filter((s) => s.userId)
        .map((s) => ({
          id: s._id,
          userId: s.userId._id.toString(),
          name: s.userId.name,
          initials: s.userId.name.slice(0, 2).toUpperCase(),
          mode: s.mode,
          type: s.type || 'text',
          text: s.text || '',
          mediaUrl: s.mediaUrl || '',
          bgColor: s.bgColor,
          createdAt: s.createdAt,
        }))
    );
  } catch (err) {
    res.status(500).json({ message: 'Failed to load statuses', error: err.message });
  }
});

// POST /api/status
router.post('/', async (req, res) => {
  try {
    const { type = 'text', text = '', mediaUrl = '', bgColor = '#a855f7', mode = 'vibein' } = req.body;

    if (type === 'text' && !text.trim()) {
      return res.status(400).json({ message: 'Status text is required' });
    }
    if (type !== 'text' && !mediaUrl) {
      return res.status(400).json({ message: 'Please select a file to upload' });
    }

    const status = await Status.create({
      userId: req.user.id,
      mode,
      type,
      text: text.trim(),
      mediaUrl,
      bgColor,
    });

    const payload = {
      id: status._id,
      userId: req.user.id,
      name: req.user.name,
      initials: (req.user.name || 'U').slice(0, 2).toUpperCase(),
      mode: status.mode,
      type: status.type,
      text: status.text,
      mediaUrl: status.mediaUrl,
      bgColor: status.bgColor,
      createdAt: status.createdAt,
    };

    req.app.get('io')?.emit('new_status', payload);
    res.status(201).json(payload);
  } catch (err) {
    res.status(500).json({ message: 'Failed to post status', error: err.message });
  }
});



// DELETE /api/status/:id (only the story owner can delete)
router.delete('/:id', async (req, res) => {
  try {
    const status = await Status.findById(req.params.id);
    if (!status) {
      return res.status(404).json({ message: 'Story not found' });
    }
    if (status.userId.toString() !== req.user.id.toString()) {
      return res.status(403).json({ message: 'You can only delete your own story' });
    }

    await Status.findByIdAndDelete(req.params.id);

    req.app.get('io')?.emit('delete_status', {
      id: req.params.id,
      userId: req.user.id.toString(),
    });

    res.json({ message: 'Story deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete story', error: err.message });
  }
});


export default router;
