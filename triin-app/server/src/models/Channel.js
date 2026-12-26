import mongoose from 'mongoose';

const channelSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, lowercase: true },
    desc: { type: String, default: '' },
    isPrivate: { type: Boolean, default: false },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

channelSchema.index({ workspaceId: 1, name: 1 }, { unique: true });

export default mongoose.model('Channel', channelSchema);
