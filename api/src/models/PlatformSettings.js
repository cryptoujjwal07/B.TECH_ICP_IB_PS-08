import mongoose from 'mongoose';

const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    maxRunsPerDay: { type: Number, default: 50, min: 1 },
    maxTokensPerDay: { type: Number, default: 500000, min: 1000 },
    maxConcurrentRuns: { type: Number, default: 2, min: 1, max: 10 },
    globalKillSwitch: { type: Boolean, default: false },
    inRatePaisePer1k: { type: Number, default: 1.2 },
    outRatePaisePer1k: { type: Number, default: 4.8 },
  },
  { timestamps: true }
);

export const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema);
