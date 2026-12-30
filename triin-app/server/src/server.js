import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import { initSockets } from './sockets/chatSocket.js';
import workspaceRoutes from './routes/workspaces.js';
import statusRoutes from './routes/status.js';
import userRoutes from './routes/users.js';
dotenv.config();
import path from 'path';

const app = express();
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  },
});

app.set('io', io);

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '25mb' })); // <-- replace app.use(express.json()); with this

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'TriIn API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);

app.use('/api/status', statusRoutes);
app.use('/api/users', userRoutes);

// Initialize Socket.IO
initSockets(io);

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => {
      console.log(`TriIn server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
  });
