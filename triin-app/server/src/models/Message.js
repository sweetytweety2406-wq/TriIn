import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: false },
    channelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Channel', required: false },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true, trim: true },
    type: { type: String, enum: ['text', 'file', 'system'], default: 'text' },
    edited: { type: Boolean, default: false },

    reactions: [
  {
    emoji: { type: String, required: true },
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },

],
messageType: { type: String, enum: ['text', 'audio', 'video'], default: 'text' },
mediaUrl: { type: String, default: '' },
duration: { type: String, default: '' },



  },
  { timestamps: true }
);

messageSchema.index({ channelId: 1, createdAt: -1 });

export default mongoose.model('Message', messageSchema);
