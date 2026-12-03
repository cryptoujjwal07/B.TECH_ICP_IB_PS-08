import cron from 'node-cron';
import cronParser from 'cron-parser';
import { executeRun, getActiveRunCount } from './runner.js';

const scheduledJobs = new Map();

/**
 * Validate both parts of a project schedule before registering a cron job.
 * node-cron validates the expression, while Intl validates IANA timezone names.
 */
export function validateSchedule(cronExpr, tz = 'Asia/Kolkata', options = {}) {
  const count = Math.min(10, Math.max(1, Number(options.count) || 5));
  const errors = [];

  if (typeof cronExpr !== 'string' || !cronExpr.trim() || !cron.validate(cronExpr.trim())) {
    errors.push('Cron expression must be a valid 5- or 6-field expression.');
  }

  if (typeof tz !== 'string' || !tz.trim()) {
    errors.push('Timezone is required.');
  } else {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date());
    } catch {
      errors.push(`Unknown timezone: ${tz}`);
    }
  }

  if (errors.length) return { valid: false, errors, nextRuns: [] };

  try {
    const interval = cronParser.parseExpression(cronExpr.trim(), {
      tz: tz.trim(),
      currentDate: options.currentDate || new Date(),
    });
    const nextRuns = Array.from({ length: count }, () => interval.next().toDate());
    return { valid: true, errors: [], nextRuns };
  } catch (err) {
    return {
      valid: false,
      errors: [err.message || 'Unable to calculate upcoming schedule times.'],
      nextRuns: [],
    };
  }
}

export function computeNextRunAt(cronExpr, tz = 'Asia/Kolkata') {
  const result = validateSchedule(cronExpr, tz, { count: 1 });
  return result.valid ? result.nextRuns[0] : null;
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

  if (!project.schedule?.enabled) {
    await models.Project.updateOne({ _id: project._id }, { $set: { nextRunAt: null } });
    return false;
  }

  const validation = validateSchedule(cronExpr, tz, { count: 1 });
  if (!validation.valid) {
    await models.Project.updateOne({ _id: project._id }, { $set: { nextRunAt: null } });
    console.warn(`[Scheduler] Skipping project ${key}: ${validation.errors.join(' ')}`);
    return false;
  }

  const nextRunAt = validation.nextRuns[0];
  await models.Project.updateOne({ _id: project._id }, { $set: { nextRunAt } });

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
  return true;
}

export async function initScheduler({ models, env, decryptToken }) {
  const projects = await models.Project.find({ 'schedule.enabled': true });
  for (const project of projects) {
    await refreshProjectSchedule({ project, models, env, decryptToken });
  }
  console.log(`[Scheduler] Initialized ${scheduledJobs.size} project cron job(s)`);
}
