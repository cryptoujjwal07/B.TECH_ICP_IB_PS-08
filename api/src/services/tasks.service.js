import { z } from 'zod';
import { AppError } from '../utils/errors.js';

export const TaskItemInputSchema = z.object({
  taskId: z.string().min(1).max(32),
  title: z.string().min(1).max(200),
  description: z.string().optional().default(''),
  acceptance: z.array(z.string()).optional().default([]),
  priority: z.coerce.number().int().min(1).max(10).optional().default(1),
  dependsOn: z.array(z.string()).optional().default([]),
  filesHint: z.array(z.string()).optional().default([]),
  status: z
    .enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'NEEDS_HUMAN', 'BLOCKED'])
    .optional()
    .default('TODO'),
});

export const TasksPayloadSchema = z.object({
  conventions: z.string().optional(),
  tasks: z.array(TaskItemInputSchema),
});

/**
 * Validates that taskIds are unique, all dependsOn references exist,
 * and there are no dependency cycles (returns cycle path on error).
 */
export function validateTaskGraph(tasks) {
  const seen = new Set();
  for (const t of tasks) {
    if (seen.has(t.taskId)) {
      throw new AppError(400, 'DUPLICATE_TASK_ID', `Duplicate taskId: ${t.taskId}`);
    }
    seen.add(t.taskId);
  }

  for (const t of tasks) {
    for (const dep of t.dependsOn || []) {
      if (!seen.has(dep)) {
        throw new AppError(
          400,
          'UNKNOWN_DEPENDENCY',
          `Task ${t.taskId} depends on unknown task ${dep}`
        );
      }
      if (dep === t.taskId) {
        throw new AppError(
          400,
          'DEPENDENCY_CYCLE',
          `Dependency cycle detected: ${t.taskId} -> ${t.taskId}`
        );
      }
    }
  }

  const adj = new Map(tasks.map((t) => [t.taskId, t.dependsOn || []]));
  const state = new Map(); // 0=unvisited, 1=visiting, 2=visited
  const stack = [];

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const dep of adj.get(node) || []) {
      const st = state.get(dep) || 0;
      if (st === 1) {
        const cycleStart = stack.indexOf(dep);
        const cyclePath = [...stack.slice(cycleStart), dep].join(' -> ');
        throw new AppError(
          400,
          'DEPENDENCY_CYCLE',
          `Dependency cycle detected: ${cyclePath}`
        );
      }
      if (st === 0) dfs(dep);
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const t of tasks) {
    if ((state.get(t.taskId) || 0) === 0) dfs(t.taskId);
  }
}

export function buildTasksJsonDocument(project, tasks) {
  return {
    project: `${project.repo.owner}/${project.repo.name}`,
    conventions: project.conventions || '',
    tasks: tasks.map((t) => ({
      id: t.taskId,
      title: t.title,
      description: t.description,
      acceptance: t.acceptance,
      priority: t.priority,
      dependsOn: t.dependsOn,
      filesHint: t.filesHint,
      status: t.status,
    })),
  };
}
