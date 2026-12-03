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

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'NEEDS_HUMAN', 'BLOCKED'];

/**
 * Build a read-only quality report for a project's task backlog.
 * The report deliberately returns recommendations rather than mutating tasks.
 */
export function analyzeTaskBacklog(tasks = []) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const taskById = new Map(safeTasks.map((task) => [task.taskId, task]));
  const statusCounts = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0]));
  const priorityCounts = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0]));
  const findings = [];
  let dependencyCount = 0;
  let completedDependencies = 0;
  let readyToStart = 0;
  let highPriorityCount = 0;

  const addFinding = (task, code, severity, message, recommendation) => {
    findings.push({
      code,
      severity,
      taskId: task.taskId,
      title: task.title,
      message,
      recommendation,
    });
  };

  for (const task of safeTasks) {
    const status = statusCounts[task.status] === undefined ? 'TODO' : task.status;
    statusCounts[status] += 1;
    const priority = Math.min(10, Math.max(1, Number(task.priority) || 1));
    priorityCounts[String(priority)] += 1;
    if (priority <= 3) highPriorityCount += 1;

    const dependencies = Array.isArray(task.dependsOn) ? task.dependsOn : [];
    dependencyCount += dependencies.length;
    const allDependenciesDone = dependencies.every((dependencyId) => {
      const dependency = taskById.get(dependencyId);
      if (dependency?.status === 'DONE') completedDependencies += 1;
      return dependency?.status === 'DONE';
    });

    if (task.status === 'TODO' && allDependenciesDone) readyToStart += 1;
    if (!String(task.description || '').trim()) {
      addFinding(task, 'MISSING_DESCRIPTION', 'warning', 'Task has no description.', 'Add context so the implementation is understandable.');
    }
    if (!Array.isArray(task.acceptance) || task.acceptance.filter((item) => String(item).trim()).length === 0) {
      addFinding(task, 'MISSING_ACCEPTANCE', 'warning', 'Task has no acceptance criteria.', 'Add at least one observable condition for completion.');
    }
    if (!Array.isArray(task.filesHint) || task.filesHint.length === 0) {
      addFinding(task, 'MISSING_FILE_HINTS', 'info', 'No likely files are listed.', 'Add file hints to help the worker inspect the right parts of the repository.');
    }
    if (priority <= 3 && ['BLOCKED', 'NEEDS_HUMAN'].includes(task.status)) {
      addFinding(task, 'HIGH_PRIORITY_AT_RISK', 'critical', 'A high-priority task needs human attention.', 'Resolve the blocker before starting lower-priority work.');
    }
    if (task.status === 'TODO' && dependencies.length > 0 && !allDependenciesDone) {
      const pending = dependencies.filter((dependencyId) => taskById.get(dependencyId)?.status !== 'DONE');
      addFinding(task, 'DEPENDENCIES_PENDING', 'warning', `Waiting for ${pending.join(', ')}.`, 'Complete the prerequisite tasks before scheduling this task.');
    }
  }

  const total = safeTasks.length;
  const done = statusCounts.DONE;
  const completionPercent = total ? Math.round((done / total) * 100) : 0;
  const actionableFindings = findings.filter((finding) => finding.severity !== 'info').length;
  const score = total
    ? Math.max(0, Math.min(100, Math.round(100 - (actionableFindings / total) * 12)))
    : 0;

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.taskId.localeCompare(b.taskId));

  return {
    generatedAt: new Date().toISOString(),
    score,
    summary: {
      total,
      done,
      completionPercent,
      readyToStart,
      blocked: statusCounts.BLOCKED + statusCounts.NEEDS_HUMAN,
      highPriority: highPriorityCount,
      dependencyCount,
      completedDependencies,
      findings: findings.length,
      criticalFindings: findings.filter((finding) => finding.severity === 'critical').length,
    },
    statusCounts,
    priorityCounts,
    findings,
  };
}
