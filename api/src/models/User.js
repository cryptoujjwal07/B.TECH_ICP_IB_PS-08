import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['USER', 'ADMIN'], default: 'USER' },
    githubTokenEnc: { type: String, default: null, select: false },
    githubLogin: { type: String, default: null },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    githubConnected: Boolean(this.githubLogin),
    githubLogin: this.githubLogin,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
