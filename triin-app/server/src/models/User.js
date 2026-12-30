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
friends: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
friendRequests: [{
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
}],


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
