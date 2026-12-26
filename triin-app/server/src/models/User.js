import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: {
  type: String,
  unique: true,
  sparse: true,
  lowercase: true,
  trim: true,
},

    passwordHash: { type: String, required: true },
    defaultMode: {
      type: String,
      enum: ['studyin', 'workin', 'vibein'],
      default: 'workin',
    },
    avatarUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
