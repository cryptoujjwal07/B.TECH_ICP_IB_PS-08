import { Router } from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { env } from '../config/env.js';
import { verifyWebhookSignature } from '../services/github.service.js';
import { AppError, sendSuccess } from '../utils/errors.js';

const router = Router();

router.post('/github', async (req, res, next) => {
  try {
    if (env.githubWebhookSecret) {
      const sig = req.headers['x-hub-signature-256'];
      const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      const valid = verifyWebhookSignature(raw, sig, env.githubWebhookSecret);
      if (!valid) {
        throw new AppError(401, 'INVALID_SIGNATURE', 'Webhook HMAC signature verification failed');
      }
    }

    const ghEvent = req.headers['x-github-event'];
    if (ghEvent !== 'pull_request') {
      return sendSuccess(res, { ignored: true }, `Ignored event ${ghEvent || 'unknown'}`);
    }

    const { action, pull_request: pr, repository } = req.body || {};
    if (!pr || !repository) {
      return sendSuccess(res, { ignored: true }, 'Missing PR payload');
    }

    const project = await Project.findOne({
      'repo.owner': repository.owner?.login,
      'repo.name': repository.name,
    });

    if (!project) {
      return sendSuccess(res, { ignored: true }, 'No matching project');
    }

    const task = await Task.findOne({
      projectId: project._id,
      prNumber: pr.number,
    });

    if (!task) {
      return sendSuccess(res, { ignored: true }, 'No matching task for PR');
    }

    if (action === 'closed') {
      if (pr.merged) {
        task.status = 'DONE';
        await task.save();
        return sendSuccess(res, { taskId: task.taskId, status: 'DONE' }, 'Task marked DONE');
      } else {
        task.status = 'TODO';
        task.prNumber = null;
        task.prUrl = null;
        await task.save();
        return sendSuccess(res, { taskId: task.taskId, status: 'TODO' }, 'PR closed without merge; task reopened');
      }
    }

    return sendSuccess(res, { ignored: true }, `Unhandled PR action: ${action}`);
  } catch (err) {
    next(err);
  }
});

export default router;
