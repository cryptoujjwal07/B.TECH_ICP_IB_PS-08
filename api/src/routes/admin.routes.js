import { Router } from 'express';
import { z } from 'zod';
import { PlatformSettings } from '../models/PlatformSettings.js';
import { Project } from '../models/Project.js';
import { Run } from '../models/Run.js';
import { Lock } from '../models/Lock.js';
import { sendSuccess } from '../utils/errors.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth, requireAdmin);

async function getOrCreateSettings() {
  let doc = await PlatformSettings.findOne({ key: 'global' });
  if (!doc) {
    doc = await PlatformSettings.create({ key: 'global' });
  }
  return doc;
}

router.get('/limits', async (_req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    const activeLocks = await Lock.countDocuments();
    return sendSuccess(res, { settings, activeLocks });
  } catch (err) {
    next(err);
  }
});

router.patch('/limits', async (req, res, next) => {
  try {
    const schema = z.object({
      maxRunsPerDay: z.coerce.number().int().min(1).optional(),
      maxTokensPerDay: z.coerce.number().int().min(1000).optional(),
      maxConcurrentRuns: z.coerce.number().int().min(1).max(10).optional(),
      globalKillSwitch: z.boolean().optional(),
      inRatePaisePer1k: z.coerce.number().min(0).optional(),
      outRatePaisePer1k: z.coerce.number().min(0).optional(),
    });
    const patch = schema.parse(req.body);
    const settings = await getOrCreateSettings();
    Object.assign(settings, patch);
    await settings.save();
    return sendSuccess(res, { settings }, 'Platform limits updated');
  } catch (err) {
    next(err);
  }
});

router.get('/projects', async (_req, res, next) => {
  try {
    const projects = await Project.find()
      .populate('ownerId', 'name email githubLogin')
      .sort({ createdAt: -1 })
      .lean();

    const enriched = await Promise.all(
      projects.map(async (p) => {
        const [totalRuns, failedRuns, lastRun] = await Promise.all([
          Run.countDocuments({ projectId: p._id }),
          Run.countDocuments({ projectId: p._id, status: { $in: ['FAILED', 'NEEDS_HUMAN'] } }),
          Run.findOne({ projectId: p._id }).sort({ createdAt: -1 }).lean(),
        ]);
        return { ...p, totalRuns, failedRuns, lastRun };
      })
    );

    return sendSuccess(res, { items: enriched });
  } catch (err) {
    next(err);
  }
});

router.patch('/projects/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      paused: z.boolean().optional(),
      disabledByAdmin: z.boolean().optional(),
      pausedReason: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $set: body },
      { new: true }
    );
    return sendSuccess(res, { project }, 'Project updated by Admin');
  } catch (err) {
    next(err);
  }
});

router.post('/kill-all', async (_req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    settings.globalKillSwitch = true;
    await settings.save();
    await Project.updateMany({}, { $set: { paused: true, pausedReason: 'Global admin kill switch' } });
    return sendSuccess(res, { settings }, 'All projects paused and global kill switch engaged');
  } catch (err) {
    next(err);
  }
});

export default router;
