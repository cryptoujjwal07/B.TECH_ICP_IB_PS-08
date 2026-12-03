import mongoose from 'mongoose';

const stepSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      enum: ['PICK', 'CONTEXT', 'GENERATE', 'APPLY', 'VERIFY', 'RETRY', 'PUSH', 'PR'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED'],
      default: 'PENDING',
    },
    startedAt: { type: Date, default: null },
    ms: { type: Number, default: 0 },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const runSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    taskId: { type: String, default: null },
    taskTitle: { type: String, default: '' },
    trigger: { type: String, enum: ['SCHEDULE', 'MANUAL'], default: 'MANUAL' },
    status: {
      type: String,
      enum: ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'NEEDS_HUMAN', 'CANCELLED', 'SKIPPED'],
      default: 'QUEUED',
    },
    steps: { type: [stepSchema], default: [] },
    attempts: { type: Number, default: 0 },
    diffStats: {
      files: { type: Number, default: 0 },
      additions: { type: Number, default: 0 },
      deletions: { type: Number, default: 0 },
    },
    diffText: { type: String, default: '' },
    changedFiles: { type: [String], default: [] },
    contextFiles: { type: [String], default: [] },
    aiSummary: { type: String, default: '' },
    testOutput: { type: String, default: '' },
    trivialTestWarning: { type: Boolean, default: false },
    tokens: {
      in: { type: Number, default: 0 },
      out: { type: Number, default: 0 },
    },
    costPaise: { type: Number, default: 0 },
    prUrl: { type: String, default: null },
    prNumber: { type: Number, default: null },
    branch: { type: String, default: null },
    dryRun: { type: Boolean, default: false },
    error: { type: String, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

runSchema.index({ projectId: 1, createdAt: -1 });

export const Run = mongoose.model('Run', runSchema);
