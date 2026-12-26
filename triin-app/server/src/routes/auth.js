import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

const signToken = (user) =>
  jwt.sign(
    { id: user._id, name: user.name, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, mode } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      defaultMode: ['studyin', 'workin', 'vibein'].includes(mode) ? mode : 'workin',
    });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: { id: user._id, name: user.name, email: user.email, mode: user.defaultMode },
    });
  } catch (err) {
    res.status(500).json({ message: 'Signup failed', error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password, mode } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Update defaultMode if the user explicitly picked one on login
    if (mode && ['studyin', 'workin', 'vibein'].includes(mode) && mode !== user.defaultMode) {
      user.defaultMode = mode;
      await user.save();
    }

    const token = signToken(user);
    res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email, mode: user.defaultMode },
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

// PATCH /api/auth/mode
router.patch('/mode', verifyToken, async (req, res) => {
  try {
    const { mode } = req.body;
    if (!['studyin', 'workin', 'vibein'].includes(mode)) {
      return res.status(400).json({ message: 'Invalid mode' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { defaultMode: mode },
      { new: true }
    );
    res.json({ mode: user.defaultMode });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update mode' });
  }
});

export default router;
