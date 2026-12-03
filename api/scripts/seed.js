import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Run } from '../src/models/Run.js';
import { RunLog } from '../src/models/RunLog.js';
import { Lock } from '../src/models/Lock.js';
import { PlatformSettings } from '../src/models/PlatformSettings.js';

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Project.deleteMany({}),
    Task.deleteMany({}),
    Run.deleteMany({}),
    RunLog.deleteMany({}),
    Lock.deleteMany({}),
    PlatformSettings.deleteMany({}),
  ]);

  await PlatformSettings.create({
    key: 'global',
    maxRunsPerDay: 50,
    maxTokensPerDay: 500000,
    maxConcurrentRuns: 2,
    globalKillSwitch: false,
    inRatePaisePer1k: 1.2,
    outRatePaisePer1k: 4.8,
  });

  const [adminHash, ownerHash, reviewerHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Owner@123', 10),
    bcrypt.hash('Reviewer@123', 10),
  ]);

  const admin = await User.create({
    name: 'Platform Admin',
    email: 'admin@demo.com',
    passwordHash: adminHash,
    role: 'ADMIN',
  });

  const owner1 = await User.create({
    name: 'Divya Sharma',
    email: 'owner@demo.com',
    passwordHash: ownerHash,
    role: 'USER',
    githubLogin: 'divya-dev-demo',
  });

  const owner2 = await User.create({
    name: 'Arjun Mehta',
    email: 'owner2@demo.com',
    passwordHash: ownerHash,
    role: 'USER',
    githubLogin: 'arjun-demo',
  });

  const reviewer = await User.create({
    name: 'Riya Reviewer',
    email: 'reviewer@demo.com',
    passwordHash: reviewerHash,
    role: 'USER',
    githubLogin: 'riya-review',
  });

  const project1 = await Project.create({
    ownerId: owner1._id,
    reviewers: [reviewer._id],
    name: 'Pooja Booking API (Demo)',
    conventions: 'Express + Mongoose, ESM, Zod validation, tests with Vitest',
    repo: { owner: 'divya-dev-demo', name: 'pooja-booking-api', baseBranch: 'main' },
    schedule: { cron: '0 2 * * *', tz: 'Asia/Kolkata', enabled: true },
    commands: { install: 'npm ci', lint: 'npm run lint', test: 'npm test', build: '' },
    limits: {
      maxFiles: 8,
      maxLines: 400,
      timeoutSec: 120,
      maxRetries: 2,
      forbiddenPaths: ['.env', '.env.*', '.github/workflows', 'package-lock.json'],
    },
    autonomy: 'PR_ONLY',
    model: 'gemini-2.5-flash',
    paused: false,
    nextRunAt: new Date(Date.now() + 1000 * 60 * 60 * 6),
    dailyBudgetPaise: 5000,
    isDemo: true,
  });

  const project2 = await Project.create({
    ownerId: owner2._id,
    reviewers: [reviewer._id],
    name: 'TaskFlow Microservice (Demo)',
    conventions: 'Node.js Express REST API, Zod, node:test',
    repo: { owner: 'arjun-demo', name: 'taskflow-api', baseBranch: 'main' },
    schedule: { cron: '30 3 * * *', tz: 'Asia/Kolkata', enabled: true },
    commands: { install: 'npm install', lint: '', test: 'npm test', build: '' },
    limits: { maxFiles: 6, maxLines: 300, timeoutSec: 90, maxRetries: 2 },
    autonomy: 'DRY_RUN',
    model: 'gemini-2.5-flash',
    paused: false,
    nextRunAt: new Date(Date.now() + 1000 * 60 * 60 * 9),
    dailyBudgetPaise: 4000,
    isDemo: true,
  });

  const p1Tasks = [
    {
      taskId: 'T-001',
      title: 'Add Pandit Mongoose model',
      description: 'Create Pandit schema with name, languages[], city, rating, pricePerPooja (paise)',
      acceptance: ['Model exports Pandit', 'Unit test validates required fields'],
      priority: 1,
      dependsOn: [],
      filesHint: ['src/models/'],
      status: 'DONE',
      attempts: 1,
      prNumber: 14,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/14',
      branch: 'autodev/T-001-add-pandit-model',
    },
    {
      taskId: 'T-002',
      title: 'GET /pandits with city & language filters',
      description: 'Paginated listing endpoint filtered by city and language query params',
      acceptance: ['Returns 200 with items/total', 'Tests cover filter combinations'],
      priority: 2,
      dependsOn: ['T-001'],
      filesHint: ['src/routes/', 'src/app.js'],
      status: 'DONE',
      attempts: 2,
      prNumber: 15,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/15',
      branch: 'autodev/T-002-get-pandits-filters',
    },
    {
      taskId: 'T-003',
      title: 'POST /bookings with Zod validation',
      description: 'Validate panditId, slotDate, and userPhone using Zod and persist booking',
      acceptance: ['400 on invalid phone', '201 on valid booking'],
      priority: 1,
      dependsOn: ['T-001'],
      filesHint: ['src/routes/', 'src/models/'],
      status: 'IN_REVIEW',
      attempts: 1,
      prNumber: 16,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/16',
      branch: 'autodev/T-003-post-bookings-zod',
    },
    {
      taskId: 'T-004',
      title: 'GET /health readiness check',
      description: 'Return service uptime and database connection status',
      acceptance: ['GET /health returns 200 JSON'],
      priority: 1,
      dependsOn: [],
      filesHint: ['src/app.js'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'T-005',
      title: 'Refactor legacy billing adapter across 14 modules',
      description: 'Migrate old payment adapter across entire codebase',
      acceptance: ['All adapters updated'],
      priority: 3,
      dependsOn: [],
      filesHint: ['src/services/'],
      status: 'NEEDS_HUMAN',
      attempts: 2,
      humanReason: 'Patch touches 14 files, exceeding maxFiles limit of 8',
    },
    {
      taskId: 'T-006',
      title: 'GET /bookings/:id cancellation endpoint',
      description: 'Allow cancelling upcoming booking before 24h cutoff',
      acceptance: ['Returns 409 if within 24h', 'Unit tests pass'],
      priority: 2,
      dependsOn: ['T-003'],
      filesHint: ['src/routes/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'T-007',
      title: 'Add Pandit availability slots endpoint',
      description: 'Return open 2-hour slots for a pandit on a given ISO date',
      acceptance: ['Excludes already booked slots'],
      priority: 3,
      dependsOn: ['T-003'],
      filesHint: ['src/routes/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'T-008',
      title: 'Add rate limiting middleware to booking routes',
      description: 'Prevent booking spam with 30 req/min limit per IP',
      acceptance: ['429 returned after threshold'],
      priority: 4,
      dependsOn: [],
      filesHint: ['src/middlewares/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'T-009',
      title: 'Add booking summary email formatter',
      description: 'Pure helper generating plain text and HTML booking confirmations',
      acceptance: ['Unit tests verify currency formatting in INR'],
      priority: 4,
      dependsOn: [],
      filesHint: ['src/utils/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'T-010',
      title: 'Admin revenue aggregation endpoint',
      description: 'Aggregate daily revenue in paise for confirmed bookings',
      acceptance: ['Admin role check enforced'],
      priority: 5,
      dependsOn: ['T-006'],
      filesHint: ['src/routes/'],
      status: 'BLOCKED',
      attempts: 0,
    },
  ].map((t) => ({ ...t, projectId: project1._id }));

  const p2Tasks = [
    {
      taskId: 'TF-001',
      title: 'Add health check route',
      description: 'Add GET /api/health returning ok status',
      acceptance: ['GET /api/health returns 200'],
      priority: 1,
      dependsOn: [],
      filesHint: ['src/app.js'],
      status: 'DONE',
      attempts: 1,
    },
    {
      taskId: 'TF-002',
      title: 'Add in-memory task validation helper',
      description: 'Validate title length and priority range',
      acceptance: ['Tests validate invalid payloads'],
      priority: 1,
      dependsOn: [],
      filesHint: ['src/validators/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'TF-003',
      title: 'Add pagination helper for task lists',
      description: 'Slice items and compute totalPages',
      acceptance: ['Unit tests cover edge pages'],
      priority: 2,
      dependsOn: ['TF-002'],
      filesHint: ['src/utils/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'TF-004',
      title: 'Add search filter by tag',
      description: 'Case-insensitive tag filtering',
      acceptance: ['Matches partial tags'],
      priority: 3,
      dependsOn: ['TF-003'],
      filesHint: ['src/routes/'],
      status: 'TODO',
      attempts: 0,
    },
    {
      taskId: 'TF-005',
      title: 'Add request duration logger middleware',
      description: 'Log method, path, status, and latency in ms',
      acceptance: ['Middleware calls next()'],
      priority: 2,
      dependsOn: [],
      filesHint: ['src/middlewares/'],
      status: 'NEEDS_HUMAN',
      attempts: 2,
      humanReason: 'Tests failed after 2 retries on mock logger assertion',
    },
  ].map((t) => ({ ...t, projectId: project2._id }));

  await Task.insertMany([...p1Tasks, ...p2Tasks]);

  const sampleDiff = `--- a/src/routes/pandit.routes.js
+++ b/src/routes/pandit.routes.js
@@ -0,0 +1,18 @@
+import { Router } from 'express';
+import { Pandit } from '../models/Pandit.js';
+
+const router = Router();
+
+router.get('/', async (req, res) => {
+  const { city, language, page = 1, limit = 10 } = req.query;
+  const filter = {};
+  if (city) filter.city = city;
+  if (language) filter.languages = language;
+  const items = await Pandit.find(filter).skip((page - 1) * limit).limit(Number(limit));
+  const total = await Pandit.countDocuments(filter);
+  res.json({ items, total });
+});
+
+export default router;`;

  const stepsOk = [
    { name: 'PICK', status: 'SUCCEEDED', ms: 120, detail: 'Picked eligible task' },
    { name: 'CONTEXT', status: 'SUCCEEDED', ms: 1840, detail: '6 files (~9.2k tokens)' },
    { name: 'GENERATE', status: 'SUCCEEDED', ms: 3420, detail: 'Structured patch JSON generated' },
    { name: 'APPLY', status: 'SUCCEEDED', ms: 90, detail: '2 files (+48/-4)' },
    { name: 'VERIFY', status: 'SUCCEEDED', ms: 6200, detail: 'npm ci -> lint -> test passed' },
    { name: 'RETRY', status: 'SKIPPED', ms: 0, detail: 'Passed on first attempt' },
    { name: 'PUSH', status: 'SUCCEEDED', ms: 1410, detail: 'autodev/branch' },
    { name: 'PR', status: 'SUCCEEDED', ms: 850, detail: 'Pull request opened' },
  ];

  const runsSeed = [
    {
      projectId: project1._id,
      taskId: 'T-001',
      taskTitle: 'Add Pandit Mongoose model',
      trigger: 'MANUAL',
      status: 'SUCCEEDED',
      steps: stepsOk,
      attempts: 0,
      diffStats: { files: 2, additions: 54, deletions: 0 },
      diffText: sampleDiff,
      changedFiles: ['src/models/Pandit.js', 'tests/pandit.model.test.js'],
      contextFiles: ['package.json', 'src/app.js'],
      aiSummary: 'Created Pandit Mongoose model and schema validation unit tests.',
      testOutput: 'PASS tests/pandit.model.test.js (3 tests)',
      tokens: { in: 6200, out: 1450 },
      costPaise: 310,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/14',
      prNumber: 14,
      branch: 'autodev/T-001-add-pandit-model',
      startedAt: new Date(Date.now() - 86400000 * 3),
      finishedAt: new Date(Date.now() - 86400000 * 3 + 14000),
    },
    {
      projectId: project1._id,
      taskId: 'T-002',
      taskTitle: 'GET /pandits with city & language filters',
      trigger: 'SCHEDULE',
      status: 'SUCCEEDED',
      steps: stepsOk.map((s) =>
        s.name === 'RETRY' ? { ...s, status: 'SUCCEEDED', ms: 4100, detail: 'Fixed after 1 retry' } : s
      ),
      attempts: 1,
      diffStats: { files: 3, additions: 72, deletions: 4 },
      diffText: sampleDiff,
      changedFiles: ['src/routes/pandit.routes.js', 'src/app.js', 'tests/pandit.routes.test.js'],
      contextFiles: ['package.json', 'src/app.js', 'src/models/Pandit.js'],
      aiSummary: 'Added paginated GET /pandits route with city and language filters.',
      testOutput: 'PASS tests/pandit.routes.test.js (4 tests)',
      tokens: { in: 9200, out: 2100 },
      costPaise: 425,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/15',
      prNumber: 15,
      branch: 'autodev/T-002-get-pandits-filters',
      startedAt: new Date(Date.now() - 86400000 * 2),
      finishedAt: new Date(Date.now() - 86400000 * 2 + 21000),
    },
    {
      projectId: project1._id,
      taskId: 'T-003',
      taskTitle: 'POST /bookings with Zod validation',
      trigger: 'SCHEDULE',
      status: 'SUCCEEDED',
      steps: stepsOk,
      attempts: 0,
      diffStats: { files: 3, additions: 88, deletions: 3 },
      diffText: sampleDiff,
      changedFiles: ['src/models/Booking.js', 'src/routes/booking.routes.js', 'tests/booking.test.js'],
      contextFiles: ['package.json', 'src/app.js'],
      aiSummary: 'Added Booking model and Zod-validated POST /bookings endpoint.',
      testOutput: 'PASS tests/booking.test.js (5 tests)',
      tokens: { in: 8100, out: 1900 },
      costPaise: 380,
      prUrl: 'https://github.com/divya-dev-demo/pooja-booking-api/pull/16',
      prNumber: 16,
      branch: 'autodev/T-003-post-bookings-zod',
      startedAt: new Date(Date.now() - 86400000),
      finishedAt: new Date(Date.now() - 86400000 + 16000),
    },
    {
      projectId: project1._id,
      taskId: 'T-005',
      taskTitle: 'Refactor legacy billing adapter across 14 modules',
      trigger: 'MANUAL',
      status: 'NEEDS_HUMAN',
      steps: [
        { name: 'PICK', status: 'SUCCEEDED', ms: 80, detail: 'T-005' },
        { name: 'CONTEXT', status: 'SUCCEEDED', ms: 1400, detail: '8 files' },
        { name: 'GENERATE', status: 'SUCCEEDED', ms: 3100, detail: 'Generated 14-file patch' },
        { name: 'APPLY', status: 'FAILED', ms: 20, detail: 'Patch touches 14 files > maxFiles (8)' },
        { name: 'VERIFY', status: 'PENDING', ms: 0, detail: '' },
        { name: 'RETRY', status: 'PENDING', ms: 0, detail: '' },
        { name: 'PUSH', status: 'PENDING', ms: 0, detail: '' },
        { name: 'PR', status: 'PENDING', ms: 0, detail: '' },
      ],
      attempts: 2,
      tokens: { in: 7400, out: 1600 },
      costPaise: 290,
      error: 'Patch touches 14 files, exceeding limit of 8. Nothing pushed.',
      startedAt: new Date(Date.now() - 3600000 * 12),
      finishedAt: new Date(Date.now() - 3600000 * 12 + 4600),
    },
    {
      projectId: project1._id,
      taskId: 'T-004',
      taskTitle: 'GET /health readiness check',
      trigger: 'MANUAL',
      status: 'FAILED',
      attempts: 1,
      tokens: { in: 3100, out: 400 },
      costPaise: 95,
      error: 'npm ci timed out after 120s; process tree killed',
      startedAt: new Date(Date.now() - 3600000 * 18),
      finishedAt: new Date(Date.now() - 3600000 * 18 + 120000),
    },
    {
      projectId: project1._id,
      taskId: null,
      taskTitle: '',
      trigger: 'SCHEDULE',
      status: 'SKIPPED',
      attempts: 0,
      tokens: { in: 0, out: 0 },
      costPaise: 0,
      error: 'No eligible TODO task (dependencies pending)',
      startedAt: new Date(Date.now() - 3600000 * 30),
      finishedAt: new Date(Date.now() - 3600000 * 30 + 120),
    },
    {
      projectId: project2._id,
      taskId: 'TF-001',
      taskTitle: 'Add health check route',
      trigger: 'MANUAL',
      status: 'SUCCEEDED',
      steps: stepsOk,
      attempts: 0,
      diffStats: { files: 2, additions: 28, deletions: 0 },
      diffText: sampleDiff,
      changedFiles: ['src/app.js', 'tests/health.test.js'],
      dryRun: true,
      aiSummary: 'Added GET /api/health endpoint (DRY_RUN mode).',
      testOutput: 'PASS tests/health.test.js (2 tests)',
      tokens: { in: 4100, out: 920 },
      costPaise: 145,
      startedAt: new Date(Date.now() - 86400000 * 2),
      finishedAt: new Date(Date.now() - 86400000 * 2 + 9800),
    },
    {
      projectId: project2._id,
      taskId: 'TF-005',
      taskTitle: 'Add request duration logger middleware',
      trigger: 'MANUAL',
      status: 'NEEDS_HUMAN',
      attempts: 2,
      tokens: { in: 8900, out: 2400 },
      costPaise: 320,
      error: 'Verification failed after 2 retries; code was NOT pushed.',
      startedAt: new Date(Date.now() - 3600000 * 8),
      finishedAt: new Date(Date.now() - 3600000 * 8 + 18500),
    },
    {
      projectId: project2._id,
      taskId: 'TF-002',
      taskTitle: 'Add in-memory task validation helper',
      trigger: 'SCHEDULE',
      status: 'CANCELLED',
      attempts: 0,
      tokens: { in: 1200, out: 0 },
      costPaise: 14,
      error: 'Run cancelled by kill switch',
      startedAt: new Date(Date.now() - 3600000 * 40),
      finishedAt: new Date(Date.now() - 3600000 * 40 + 2100),
    },
    {
      projectId: project2._id,
      taskId: 'TF-002',
      taskTitle: 'Add in-memory task validation helper',
      trigger: 'MANUAL',
      status: 'SUCCEEDED',
      attempts: 0,
      dryRun: true,
      diffStats: { files: 2, additions: 41, deletions: 2 },
      diffText: sampleDiff,
      changedFiles: ['src/validators/task.js', 'tests/validator.test.js'],
      aiSummary: 'Created Zod task payload validator (DRY_RUN).',
      testOutput: 'PASS tests/validator.test.js (4 tests)',
      tokens: { in: 5100, out: 1180 },
      costPaise: 190,
      startedAt: new Date(Date.now() - 3600000 * 2),
      finishedAt: new Date(Date.now() - 3600000 * 2 + 11000),
    },
  ];

  const createdRuns = await Run.insertMany(runsSeed);

  const sampleLogs = [
    { stream: 'system', line: 'Picked task T-002: GET /pandits with city & language filters (priority 2)' },
    { stream: 'system', line: 'Cloning divya-dev-demo/pooja-booking-api (main) into isolated workspace...' },
    { stream: 'system', line: 'Built context: 6 files (~9200 tokens)' },
    { stream: 'system', line: 'Attempt 1/3: Calling Gemini (gemini-2.5-flash)...' },
    { stream: 'system', line: 'Applied patch to 3 file(s) (+72/-4)' },
    { stream: 'system', line: '$ npm ci' },
    { stream: 'stdout', line: 'added 112 packages in 3.2s' },
    { stream: 'system', line: '$ npm test' },
    { stream: 'stderr', line: 'FAIL tests/pandit.routes.test.js — expected 200, got 500 (missing await)' },
    { stream: 'system', line: 'Retrying (1/2) with failing output...' },
    { stream: 'system', line: 'Attempt 2/3: Calling Gemini (gemini-2.5-flash)...' },
    { stream: 'system', line: '$ npm test' },
    { stream: 'stdout', line: 'PASS tests/pandit.routes.test.js (4 tests passed)' },
    { stream: 'system', line: 'Opened PR #15: https://github.com/divya-dev-demo/pooja-booking-api/pull/15' },
  ];

  const logDocs = [];
  for (const r of createdRuns) {
    sampleLogs.forEach((l, idx) => {
      logDocs.push({
        runId: r._id,
        seq: idx + 1,
        stream: l.stream,
        line: l.line,
        at: new Date(),
      });
    });
  }
  await RunLog.insertMany(logDocs);

  console.log('Seeded AutoDev demo data successfully:');
  console.log('  Admin   : admin@demo.com / Admin@123');
  console.log('  Owner 1 : owner@demo.com / Owner@123');
  console.log('  Owner 2 : owner2@demo.com / Owner@123');
  console.log('  Reviewer: reviewer@demo.com / Reviewer@123');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
