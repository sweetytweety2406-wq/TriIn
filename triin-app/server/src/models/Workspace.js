import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    short: { type: String, required: true, uppercase: true, maxlength: 2 },
    mode: {
      type: String,
      enum: ['studyin', 'workin', 'vibein'],
      default: 'workin',
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    inviteCode: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

export default mongoose.model('Workspace', workspaceSchema);
