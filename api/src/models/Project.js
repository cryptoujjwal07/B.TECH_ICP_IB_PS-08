import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reviewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    name: { type: String, required: true, trim: true },
    conventions: { type: String, default: '' },
    repo: {
      owner: { type: String, required: true, trim: true },
      name: { type: String, required: true, trim: true },
      baseBranch: { type: String, default: 'main', trim: true },
    },
    schedule: {
      cron: { type: String, default: '0 2 * * *' },
      tz: { type: String, default: 'Asia/Kolkata' },
      enabled: { type: Boolean, default: true },
    },
    commands: {
      install: { type: String, default: 'npm ci' },
      lint: { type: String, default: '' },
      test: { type: String, default: 'npm test' },
      build: { type: String, default: '' },
    },
    limits: {
      maxFiles: { type: Number, default: 8, min: 1, max: 30 },
      maxLines: { type: Number, default: 400, min: 10, max: 5000 },
      timeoutSec: { type: Number, default: 120, min: 10, max: 600 },
      maxRetries: { type: Number, default: 2, min: 0, max: 2 },
      forbiddenPaths: {
        type: [String],
        default: ['.env', '.env.*', '.github/workflows', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'],
      },
    },
    autonomy: {
      type: String,
      enum: ['PR_ONLY', 'AUTO_MERGE_IF_GREEN', 'DRY_RUN'],
      default: 'PR_ONLY',
    },
    model: { type: String, default: 'gemini-2.5-flash' },
    paused: { type: Boolean, default: false },
    pausedReason: { type: String, default: '' },
    nextRunAt: { type: Date, default: null },
    tasksPath: { type: String, default: 'tasks.json' },
    dailyBudgetPaise: { type: Number, default: 5000 },
    allowStackedPRs: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    disabledByAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

projectSchema.index({ 'repo.owner': 1, 'repo.name': 1, ownerId: 1 }, { unique: true });

export const Project = mongoose.model('Project', projectSchema);
