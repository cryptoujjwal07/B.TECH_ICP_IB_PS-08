import mongoose from 'mongoose';

const lockSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, unique: true },
  runId: { type: mongoose.Schema.Types.ObjectId, ref: 'Run', required: true },
  expiresAt: { type: Date, required: true, expires: 0 }, // TTL index expires at exact Date
});

export const Lock = mongoose.model('Lock', lockSchema);
