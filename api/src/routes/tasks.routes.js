import { Router } from 'express';
import { z } from 'zod';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { AppError, sendSuccess } from '../utils/errors.js';
import {
  requireAuth,
  loadProjectAccess,
  requireProjectOwner,
} from '../middlewares/auth.middleware.js';
import {
  TasksPayloadSchema,
  validateTaskGraph,
  buildTasksJsonDocument,
  analyzeTaskBacklog,
} from '../services/tasks.service.js';
import { decryptSecret } from '../services/crypto.service.js';
import { syncTasksJsonToRepo, fetchTasksJsonFromRepo } from '../../../worker/src/git.js';
import { generateBacklogWithLLM } from '../../../worker/src/llm.js';
import { explainTaskIneligibility } from '../../../worker/src/picker.js';
import { env } from '../config/env.js';

const router = Router({ mergeParams: true });

router.get('/insights', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const tasks = await Task.find({ projectId: req.project._id })
      .select('taskId title description acceptance priority dependsOn filesHint status')
      .lean();
    return sendSuccess(res, { insights: analyzeTaskBacklog(tasks) });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const tasks = await Task.find({ projectId: req.project._id }).sort({ priority: 1, taskId: 1 }).lean();
    const taskMap = new Map(tasks.map((t) => [t.taskId, t]));
    const maxRetries = (req.project.limits?.maxRetries ?? 2) + 1;

    const enriched = tasks.map((t) => ({
      ...t,
      ineligibleReason: explainTaskIneligibility(t, taskMap, maxRetries),
    }));

    return sendSuccess(res, {
      items: enriched,
      tasksJson: buildTasksJsonDocument(req.project, tasks),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const parsed = TasksPayloadSchema.parse(req.body);
    validateTaskGraph(parsed.tasks);

    if (parsed.conventions !== undefined) {
      req.project.conventions = parsed.conventions;
      await req.project.save();
    }

    const existing = await Task.find({ projectId: req.project._id }).lean();
    const existingMap = new Map(existing.map((t) => [t.taskId, t]));

    await Task.deleteMany({ projectId: req.project._id });
    const docs = parsed.tasks.map((t) => {
      const prev = existingMap.get(t.taskId);
      return {
        projectId: req.project._id,
        taskId: t.taskId,
        title: t.title,
        description: t.description,
        acceptance: t.acceptance,
        priority: t.priority,
        dependsOn: t.dependsOn,
        filesHint: t.filesHint,
        status: t.status,
        attempts: prev?.attempts ?? 0,
        prNumber: prev?.prNumber ?? null,
        prUrl: prev?.prUrl ?? null,
        branch: prev?.branch ?? null,
        lastRunId: prev?.lastRunId ?? null,
        comments: prev?.comments ?? [],
      };
    });

    const inserted = await Task.insertMany(docs);

    // Best-effort sync to GitHub repo tasks.json if requested or token connected
    let repoSynced = false;
    if (req.body.syncToRepo) {
      const owner = await User.findById(req.project.ownerId).select('+githubTokenEnc');
      if (owner?.githubTokenEnc) {
        const pat = decryptSecret(owner.githubTokenEnc);
        await syncTasksJsonToRepo({
          owner: req.project.repo.owner,
          repo: req.project.repo.name,
          baseBranch: req.project.repo.baseBranch,
          tasksPath: req.project.tasksPath || 'tasks.json',
          token: pat,
          tasksPayload: buildTasksJsonDocument(req.project, inserted),
          authorName: owner.name,
        });
        repoSynced = true;
      }
    }

    return sendSuccess(
      res,
      {
        items: inserted,
        repoSynced,
        tasksJson: buildTasksJsonDocument(req.project, inserted),
      },
      repoSynced ? 'Tasks saved and synced to tasks.json' : 'Tasks saved'
    );
  } catch (err) {
    next(err);
  }
});

router.patch('/:taskId', requireAuth, loadProjectAccess, async (req, res, next) => {
  try {
    const task = await Task.findOne({
      projectId: req.project._id,
      taskId: req.params.taskId,
    });
    if (!task) throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');

    if (req.projectRole === 'REVIEWER') {
      // Reviewer can only mark DONE/TODO (reopen) or add a comment per permission matrix
      const ReviewerPatch = z.object({
        status: z.enum(['DONE', 'TODO', 'BLOCKED']).optional(),
        comment: z.string().min(1).optional(),
      });
      const body = ReviewerPatch.parse(req.body);
      if (body.status) task.status = body.status;
      if (body.comment) {
        task.comments.push({
          authorId: req.user._id,
          authorName: req.user.name,
          body: body.comment,
        });
      }
      await task.save();
      return sendSuccess(res, { task }, 'Task updated by reviewer');
    }

    if (req.projectRole !== 'OWNER') {
      throw new AppError(403, 'FORBIDDEN', 'Only owner or reviewer can update tasks');
    }

    const OwnerPatch = z.object({
      title: z.string().min(1).optional(),
      description: z.string().optional(),
      acceptance: z.array(z.string()).optional(),
      priority: z.coerce.number().int().min(1).max(10).optional(),
      dependsOn: z.array(z.string()).optional(),
      filesHint: z.array(z.string()).optional(),
      status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'NEEDS_HUMAN', 'BLOCKED']).optional(),
      comment: z.string().min(1).optional(),
    });
    const body = OwnerPatch.parse(req.body);

    if (body.comment) {
      task.comments.push({
        authorId: req.user._id,
        authorName: req.user.name,
        body: body.comment,
      });
      delete body.comment;
    }

    Object.assign(task, body);
    if (body.status === 'TODO') {
      task.humanReason = '';
    }

    // Validate entire graph after update
    const allTasks = await Task.find({ projectId: req.project._id }).lean();
    const updatedGraph = allTasks.map((t) =>
      t.taskId === task.taskId ? task.toObject() : t
    );
    validateTaskGraph(updatedGraph);

    await task.save();
    return sendSuccess(res, { task }, 'Task updated');
  } catch (err) {
    next(err);
  }
});

router.post('/generate', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const { description, conventions } = z
      .object({
        description: z.string().min(10, 'Provide at least a short project description'),
        conventions: z.string().optional().default(''),
      })
      .parse(req.body);

    const draft = await generateBacklogWithLLM({
      apiKey: env.geminiApiKey,
      model: req.project.model || env.geminiModel,
      description,
      conventions: conventions || req.project.conventions,
    });

    validateTaskGraph(draft.tasks);
    return sendSuccess(res, { draft }, 'AI backlog generated for review');
  } catch (err) {
    next(err);
  }
});

router.post('/sync', requireAuth, loadProjectAccess, requireProjectOwner, async (req, res, next) => {
  try {
    const owner = await User.findById(req.project.ownerId).select('+githubTokenEnc');
    if (!owner?.githubTokenEnc) {
      throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'Connect GitHub token first');
    }
    const pat = decryptSecret(owner.githubTokenEnc);
    const json = await fetchTasksJsonFromRepo({
      owner: req.project.repo.owner,
      repo: req.project.repo.name,
      baseBranch: req.project.repo.baseBranch,
      tasksPath: req.project.tasksPath || 'tasks.json',
      token: pat,
    });

    const normalized = (json.tasks || []).map((t) => ({
      taskId: t.id || t.taskId,
      title: t.title,
      description: t.description || '',
      acceptance: t.acceptance || [],
      priority: t.priority ?? 1,
      dependsOn: t.dependsOn || [],
      filesHint: t.filesHint || [],
      status: t.status || 'TODO',
    }));
    validateTaskGraph(normalized);

    await Task.deleteMany({ projectId: req.project._id });
    const inserted = await Task.insertMany(
      normalized.map((t) => ({ ...t, projectId: req.project._id }))
    );
    if (json.conventions) {
      req.project.conventions = json.conventions;
      await req.project.save();
    }

    return sendSuccess(res, { items: inserted }, 'Imported tasks from repository tasks.json');
  } catch (err) {
    next(err);
  }
});

export default router;
