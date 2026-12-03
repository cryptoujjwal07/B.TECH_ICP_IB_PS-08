import cron from 'node-cron';
import cronParser from 'cron-parser';
import { executeRun, getActiveRunCount } from './runner.js';

const scheduledJobs = new Map();

export function computeNextRunAt(cronExpr, tz = 'Asia/Kolkata') {
  try {
    const interval = cronParser.parseExpression(cronExpr, { tz });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

export async function refreshProjectSchedule({ project, models, env, decryptToken }) {
  const key = String(project._id);
  const existing = scheduledJobs.get(key);
  if (existing) {
    existing.stop();
    scheduledJobs.delete(key);
  }

  const cronExpr = project.schedule?.cron;
  const tz = project.schedule?.tz || 'Asia/Kolkata';

  if (!project.schedule?.enabled || !cronExpr || !cron.validate(cronExpr)) {
    return;
  }

  const nextRunAt = computeNextRunAt(cronExpr, tz);
  if (nextRunAt) {
    await models.Project.updateOne({ _id: project._id }, { $set: { nextRunAt } });
  }

  const job = cron.schedule(
    cronExpr,
    async () => {
      try {
        const fresh = await models.Project.findById(project._id);
        if (!fresh || fresh.paused || fresh.disabledByAdmin || !fresh.schedule?.enabled) return;

        const settings = (await models.PlatformSettings.findOne({ key: 'global' })) || {};
        const maxConcurrent = settings.maxConcurrentRuns ?? env.maxConcurrentRuns ?? 2;
        if (settings.globalKillSwitch || getActiveRunCount() >= maxConcurrent) return;

        const existingLock = await models.Lock.findOne({ projectId: fresh._id });
        if (existingLock) return;

        const run = await models.Run.create({
          projectId: fresh._id,
          trigger: 'SCHEDULE',
          status: 'QUEUED',
        });

        await models.Project.updateOne(
          { _id: fresh._id },
          { $set: { nextRunAt: computeNextRunAt(cronExpr, tz) } }
        );

        await executeRun({
          runId: run._id,
          projectId: fresh._id,
          trigger: 'SCHEDULE',
          models,
          env,
          decryptToken,
        });
      } catch (err) {
        console.error(`[Scheduler] Project ${key} tick error:`, err.message);
      }
    },
    { timezone: tz }
  );

  scheduledJobs.set(key, job);
}

export async function initScheduler({ models, env, decryptToken }) {
  const projects = await models.Project.find({ 'schedule.enabled': true });
  for (const project of projects) {
    await refreshProjectSchedule({ project, models, env, decryptToken });
  }
  console.log(`[Scheduler] Initialized ${scheduledJobs.size} project cron job(s)`);
}
