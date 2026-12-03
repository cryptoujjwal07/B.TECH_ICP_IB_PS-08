import { Router } from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Run } from '../models/Run.js';
import { RunLog } from '../models/RunLog.js';
import { Lock } from '../models/Lock.js';
import { User } from '../models/User.js';
import { PlatformSettings } from '../models/PlatformSettings.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import {
  requireAuth,
  loadProjectAccess,
  requireProjectOwner,
} from '../middlewares/auth.middleware.js';
import { decryptSecret } from '../services/crypto.service.js';
import { executeRun, runEventBus, getActiveRunCount } from '../../../worker/src/runner.js';
import { env } from '../config/env.js';

const router = Router();

router.post(
  '/projects/:id/runs',
  requireAuth,
  loadProjectAccess,
  requireProjectOwner,
  async (req, res, next) => {
    try {
      const settings = (await PlatformSettings.findOne({ key: 'global' })) || {};
      if (settings.globalKillSwitch) {
        throw new AppError(403, 'GLOBAL_KILL_SWITCH', 'Global kill switch is active');
      }
      if (req.project.paused || req.project.disabledByAdmin) {
        throw new AppError(409, 'PROJECT_PAUSED', 'Project is paused; resume before running');
      }

      const existingLock = await Lock.findOne({ projectId: req.project._id });
      if (existingLock) {
        throw new AppError(409, 'RUN_IN_PROGRESS', 'A run is already active for this project');
      }

      const maxConcurrent = settings.maxConcurrentRuns ?? env.maxConcurrentRuns ?? 2;
      if (getActiveRunCount() >= maxConcurrent) {
        throw new AppError(
          429,
          'CONCURRENCY_LIMIT',
          `Max concurrent runs (${maxConcurrent}) reached; try again shortly`
        );
      }

      const run = await Run.create({
        projectId: req.project._id,
        trigger: 'MANUAL',
        status: 'QUEUED',
        dryRun: req.project.autonomy === 'DRY_RUN',
      });

      // Fire background execution immediately; client streams via SSE
      setImmediate(() => {
        executeRun({
          runId: run._id,
          projectId: req.project._id,
          trigger: 'MANUAL',
          models: { Project, Task, Run, RunLog, Lock, User, PlatformSettings },
          env,
          decryptToken: decryptSecret,
        }).catch((err) => {
          console.error('[Run Background Error]', err?.message || err);
        });
      });

      return sendSuccess(res, { run }, 'Run started', 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/projects/:id/runs', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const statusFilter = req.query.status ? String(req.query.status) : null;
    const search = String(req.query.search || '').trim();

    const filter = { projectId: req.project._id };
    if (statusFilter) filter.status = statusFilter;
    if (search) {
      filter.$or = [
        { taskId: { $regex: search, $options: 'i' } },
        { taskTitle: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Run.countDocuments(filter);
    const items = await Run.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    return sendSuccess(res, {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    next(err);
  }
});

async function loadRunWithAccess(req, res, next) {
  try {
    const run = await Run.findById(req.params.runId).lean();
    if (!run) throw new AppError(404, 'RUN_NOT_FOUND', 'Run not found');

    const project = await Project.findById(run.projectId).lean();
    if (!project) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');

    const uid = String(req.user._id);
    const allowed =
      req.user.role === 'ADMIN' ||
      String(project.ownerId) === uid ||
      project.reviewers.some((r) => String(r) === uid);

    if (!allowed) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this run');
    }

    req.run = run;
    req.project = project;
    next();
  } catch (err) {
    next(err);
  }
}

router.get('/runs/:runId', requireAuth, loadRunWithAccess, async (req, res, next) => {
  try {
    const logs = await RunLog.find({ runId: req.run._id })
      .sort({ seq: 1 })
      .limit(2000)
      .lean();

    return sendSuccess(res, {
      run: req.run,
      project: {
        _id: req.project._id,
        name: req.project.name,
        repo: req.project.repo,
        paused: req.project.paused,
        autonomy: req.project.autonomy,
      },
      logs,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/runs/:runId/stream', requireAuth, loadRunWithAccess, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const runKey = String(req.run._id);

  // Send historical logs first
  const existingLogs = await RunLog.find({ runId: req.run._id }).sort({ seq: 1 }).lean();
  for (const l of existingLogs) {
    res.write(`event: log\ndata: ${JSON.stringify(l)}\n\n`);
  }
  res.write(
    `event: step\ndata: ${JSON.stringify({ steps: req.run.steps, status: req.run.status })}\n\n`
  );

  if (['SUCCEEDED', 'FAILED', 'NEEDS_HUMAN', 'CANCELLED', 'SKIPPED'].includes(req.run.status)) {
    res.write(`event: done\ndata: ${JSON.stringify({ status: req.run.status })}\n\n`);
    res.end();
    return;
  }

  const handler = ({ event, data }) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    if (event === 'done') {
      cleanup();
      res.end();
    }
  };

  const heartbeat = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 15000);

  const cleanup = () => {
    clearInterval(heartbeat);
    runEventBus.off(runKey, handler);
  };

  runEventBus.on(runKey, handler);
  req.on('close', cleanup);
});

export default router;
