import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, required: true },
    body: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    taskId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    acceptance: { type: [String], default: [] },
    priority: { type: Number, default: 1, min: 1, max: 10 },
    dependsOn: { type: [String], default: [] },
    filesHint: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'NEEDS_HUMAN', 'BLOCKED'],
      default: 'TODO',
    },
    attempts: { type: Number, default: 0, min: 0 },
    prNumber: { type: Number, default: null },
    prUrl: { type: String, default: null },
    branch: { type: String, default: null },
    lastRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'Run', default: null },
    humanReason: { type: String, default: '' },
    comments: { type: [commentSchema], default: [] },
  },
  { timestamps: true }
);

taskSchema.index({ projectId: 1, taskId: 1 }, { unique: true });

export const Task = mongoose.model('Task', taskSchema);
