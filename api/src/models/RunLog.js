import mongoose from 'mongoose';

const runLogSchema = new mongoose.Schema({
  runId: { type: mongoose.Schema.Types.ObjectId, ref: 'Run', required: true, index: true },
  seq: { type: Number, required: true },
  stream: { type: String, enum: ['stdout', 'stderr', 'system'], default: 'system' },
  line: { type: String, required: true },
  at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }, // 30-day TTL
});

runLogSchema.index({ runId: 1, seq: 1 });

export const RunLog = mongoose.model('RunLog', runLogSchema);
