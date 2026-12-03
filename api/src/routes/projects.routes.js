import { Router } from 'express';
import { z } from 'zod';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Run } from '../models/Run.js';
import { User } from '../models/User.js';
import { Lock } from '../models/Lock.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import {
  requireAuth,
  loadProjectAccess,
  requireProjectOwner,
  requireOwnerOrAdmin,
} from '../middlewares/auth.middleware.js';
import { decryptSecret } from '../services/crypto.service.js';
import { getRepositoryActivity } from '../services/github.service.js';
import { refreshProjectSchedule, validateSchedule } from '../../../worker/src/scheduler.js';
import { env } from '../config/env.js';

const router = Router();

const CreateProjectSchema = z.object({
  name: z.string().min(2).max(100),
  conventions: z.string().optional().default(''),
  repo: z.object({
    owner: z.string().min(1),
    name: z.string().min(1),
    baseBranch: z.string().min(1).default('main'),
  }),
  schedule: z
    .object({
      cron: z.string().default('0 2 * * *'),
      tz: z.string().default('Asia/Kolkata'),
      enabled: z.boolean().default(true),
    })
    .optional(),
  commands: z
    .object({
      install: z.string().default('npm ci'),
      lint: z.string().default(''),
      test: z.string().default('npm test'),
      build: z.string().default(''),
    })
    .optional(),
  limits: z
    .object({
      maxFiles: z.coerce.number().int().min(1).max(30).default(8),
      maxLines: z.coerce.number().int().min(10).max(5000).default(400),
      timeoutSec: z.coerce.number().int().min(10).max(600).default(120),
      maxRetries: z.coerce.number().int().min(0).max(2).default(2),
      forbiddenPaths: z.array(z.string()).optional(),
    })
    .optional(),
  autonomy: z.enum(['PR_ONLY', 'AUTO_MERGE_IF_GREEN', 'DRY_RUN']).default('PR_ONLY'),
  model: z.string().default('gemini-2.5-flash'),
  tasksPath: z.string().default('tasks.json'),
  dailyBudgetPaise: z.coerce.number().int().min(100).default(5000),
});

const UpdateProjectSchema = CreateProjectSchema.partial();
const SchedulePreviewSchema = z.object({
  cron: z.string().min(1),
  tz: z.string().min(1),
  count: z.coerce.number().int().min(1).max(10).default(5),
});

function assertValidSchedule(schedule) {
  const result = validateSchedule(schedule.cron, schedule.tz, { count: 1 });
  if (!result.valid) {
    throw new AppError(400, 'INVALID_SCHEDULE', 'Project schedule is invalid', result.errors);
  }
}

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = CreateProjectSchema.parse(req.body);
    assertValidSchedule(data.schedule || { cron: '0 2 * * *', tz: 'Asia/Kolkata' });
    const project = await Project.create({
      ...data,
      ownerId: req.user._id,
    });

    await refreshProjectSchedule({
      project,
      models: { Project, Task, Run, Lock, User },
      env,
      decryptToken: decryptSecret,
    });

    const refreshed = await Project.findById(project._id);
    return sendSuccess(res, { project: refreshed }, 'Project created', 201);
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const search = String(req.query.search || '').trim();

    const filter =
      req.user.role === 'ADMIN'
        ? {}
        : { $or: [{ ownerId: req.user._id }, { reviewers: req.user._id }] };

    if (search) {
      filter.$and = [
        {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { 'repo.name': { $regex: search, $options: 'i' } },
            { 'repo.owner': { $regex: search, $options: 'i' } },
          ],
        },
      ];
    }

    const total = await Project.countDocuments(filter);
    const projects = await Project.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const enriched = await Promise.all(
      projects.map(async (p) => {
        const [tasks, lastRun, activeLock, runStats] = await Promise.all([
          Task.find({ projectId: p._id }).select('status').lean(),
          Run.findOne({ projectId: p._id }).sort({ createdAt: -1 }).lean(),
          Lock.findOne({ projectId: p._id }).lean(),
          Run.aggregate([
            { $match: { projectId: p._id } },
            {
              $group: {
                _id: '$status',
                count: { $sum: 1 },
              },
            },
          ]),
        ]);

        const counts = { total: tasks.length, done: 0, todo: 0, inReview: 0, needsHuman: 0 };
        for (const t of tasks) {
          if (t.status === 'DONE') counts.done += 1;
          else if (t.status === 'TODO') counts.todo += 1;
          else if (t.status === 'IN_REVIEW') counts.inReview += 1;
          else if (t.status === 'NEEDS_HUMAN') counts.needsHuman += 1;
        }

        const runsSummary = { succeeded: 0, failed: 0, needsHuman: 0 };
        for (const r of runStats) {
          if (r._id === 'SUCCEEDED') runsSummary.succeeded = r.count;
          if (r._id === 'FAILED') runsSummary.failed = r.count;
          if (r._id === 'NEEDS_HUMAN') runsSummary.needsHuman = r.count;
        }

        return {
          ...p,
          taskStats: counts,
          runsSummary,
          lastRun: lastRun
            ? {
                _id: lastRun._id,
                status: lastRun.status,
                taskId: lastRun.taskId,
                createdAt: lastRun.createdAt,
                prUrl: lastRun.prUrl,
              }
            : null,
          isRunning: Boolean(activeLock),
        };
      })
    );

    return sendSuccess(res, {
      items: enriched,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/schedule/preview', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const input = SchedulePreviewSchema.parse(req.body);
    const result = validateSchedule(input.cron, input.tz, { count: input.count });
    if (!result.valid) {
      throw new AppError(400, 'INVALID_SCHEDULE', 'Unable to preview this schedule', result.errors);
    }

    return sendSuccess(res, {
      valid: true,
      cron: input.cron,
      timezone: input.tz,
      nextRuns: result.nextRuns.map((date) => date.toISOString()),
    }, 'Upcoming schedule times calculated');
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const activeLock = await Lock.findOne({ projectId: req.project._id }).lean();
    return sendSuccess(res, {
      project: req.project,
      role: req.projectRole,
      isRunning: Boolean(activeLock),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const patch = UpdateProjectSchema.parse(req.body);
    if (patch.schedule) assertValidSchedule(patch.schedule);
    const updated = await Project.findByIdAndUpdate(
      req.project._id,
      { $set: patch },
      { new: true, runValidators: true }
    );

    await refreshProjectSchedule({
      project: updated,
      models: { Project, Task, Run, Lock, User },
      env,
      decryptToken: decryptSecret,
    });

    const refreshed = await Project.findById(updated._id);
    return sendSuccess(res, { project: refreshed }, 'Project settings updated');
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pause', requireAuth, loadProjectAccess, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    req.project.paused = true;
    req.project.pausedReason = req.body?.reason || 'Paused via kill switch';
    await req.project.save();
    return sendSuccess(res, { project: req.project }, 'Project paused');
  } catch (err) {
    next(err);
  }
});

router.post('/:id/resume', requireAuth, loadProjectAccess, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    if (req.project.disabledByAdmin && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'ADMIN_DISABLED', 'Project was disabled by an Admin');
    }
    req.project.paused = false;
    req.project.pausedReason = '';
    req.project.disabledByAdmin = false;
    await req.project.save();
    return sendSuccess(res, { project: req.project }, 'Project resumed');
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reviewers', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Reviewer email not found');
    if (!req.project.reviewers.some((r) => String(r) === String(user._id))) {
      req.project.reviewers.push(user._id);
      await req.project.save();
    }
    return sendSuccess(res, { reviewers: req.project.reviewers }, 'Reviewer added');
  } catch (err) {
    next(err);
  }
});

router.get('/:id/github-activity', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const { days } = z.object({
      days: z.coerce.number().int().refine((value) => [7, 30, 90].includes(value), {
        message: 'Days must be 7, 30, or 90',
      }).default(30),
    }).parse(req.query);

    const owner = await User.findById(req.project.ownerId).select('+githubTokenEnc');
    if (!owner?.githubTokenEnc) {
      throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'The project owner has not connected GitHub');
    }

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const until = new Date().toISOString();
    const pat = decryptSecret(owner.githubTokenEnc);
    let activity;
    try {
      activity = await getRepositoryActivity(pat, {
        owner: req.project.repo.owner,
        repo: req.project.repo.name,
        since,
        until,
      });
    } catch (error) {
      if (error.status === 404) {
        throw new AppError(404, 'GITHUB_REPO_NOT_FOUND', 'Repository not found or inaccessible to the connected GitHub account');
      }
      if (error.status === 403) {
        throw new AppError(403, 'GITHUB_ACCESS_DENIED', 'GitHub denied access or the API rate limit was reached');
      }
      throw error;
    }

    return sendSuccess(res, {
      ...activity,
      days,
      repository: req.project.repo.owner + '/' + req.project.repo.name,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/analytics', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const [runs, tasks] = await Promise.all([
      Run.find({ projectId: req.project._id }).sort({ createdAt: 1 }).lean(),
      Task.find({ projectId: req.project._id }).lean(),
    ]);

    const finished = runs.filter((r) => ['SUCCEEDED', 'FAILED', 'NEEDS_HUMAN'].includes(r.status));
    const succeeded = runs.filter((r) => r.status === 'SUCCEEDED').length;
    const successRate = finished.length ? Math.round((succeeded / finished.length) * 100) : 0;
    const avgRetries = runs.length
      ? Number((runs.reduce((s, r) => s + (r.attempts || 0), 0) / runs.length).toFixed(2))
      : 0;
    const totalCostPaise = Number(
      runs.reduce((s, r) => s + (r.costPaise || 0), 0).toFixed(2)
    );
    const avgCostPerTask = tasks.length ? Number((totalCostPaise / tasks.length).toFixed(2)) : 0;

    // Group by day for chart
    const dailyMap = new Map();
    for (const r of runs) {
      const day = new Date(r.createdAt).toISOString().slice(0, 10);
      if (!dailyMap.has(day)) {
        dailyMap.set(day, { date: day, succeeded: 0, failed: 0, costPaise: 0 });
      }
      const entry = dailyMap.get(day);
      if (r.status === 'SUCCEEDED') entry.succeeded += 1;
      else if (r.status === 'FAILED' || r.status === 'NEEDS_HUMAN') entry.failed += 1;
      entry.costPaise = Number((entry.costPaise + (r.costPaise || 0)).toFixed(2));
    }

    return sendSuccess(res, {
      summary: {
        totalRuns: runs.length,
        succeeded,
        successRate,
        avgRetries,
        totalCostPaise,
        avgCostPerTask,
        tasksDone: tasks.filter((t) => t.status === 'DONE').length,
        tasksTotal: tasks.length,
      },
      timeline: Array.from(dailyMap.values()),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
