import mongoose from 'mongoose';

const membershipSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: {
      type: String,
      enum: ['Owner', 'Admin', 'Member'],
      default: 'Member',
    },
  },
  { timestamps: true }
);

// Prevent duplicate membership for the same user in the same workspace
membershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });

export default mongoose.model('Membership', membershipSchema);
