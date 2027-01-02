import mongoose from 'mongoose';

const statusSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  mode: { type: String, enum: ['studyin', 'workin', 'vibein'], default: 'vibein' },
  type: { type: String, enum: ['text', 'image', 'video', 'audio'], default: 'text' },
  text: { type: String, default: '', maxlength: 220 },
  mediaUrl: { type: String, default: '' }, // data URL (or Cloudinary URL later)
  bgColor: { type: String, default: '#a855f7' },
  viewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  reactions: [
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      emoji: { type: String, required: true },
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 86400, // 24 hours auto-delete
  },
});

export default mongoose.model('Status', statusSchema);
