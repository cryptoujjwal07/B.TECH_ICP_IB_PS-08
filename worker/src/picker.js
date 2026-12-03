export function explainTaskIneligibility(task, taskMap, maxRetries = 2) {
  if (task.status !== 'TODO') {
    if (task.status === 'IN_REVIEW') return 'Waiting for PR review/merge';
    if (task.status === 'IN_PROGRESS') return 'Currently executing';
    if (task.status === 'DONE') return 'Already completed';
    if (task.status === 'NEEDS_HUMAN') return task.humanReason || 'Needs human intervention';
    if (task.status === 'BLOCKED') return 'Marked as blocked';
    return `Status is ${task.status}`;
  }
  if (task.prNumber) {
    return `Open PR #${task.prNumber} exists`;
  }
  if ((task.attempts || 0) >= maxRetries) {
    return `Max retry attempts (${maxRetries}) reached`;
  }
  const unmet = (task.dependsOn || []).filter((depId) => {
    const dep = taskMap.get(depId);
    return !dep || dep.status !== 'DONE';
  });
  if (unmet.length > 0) {
    return `Waiting on dependencies: ${unmet.join(', ')}`;
  }
  return null;
}

/**
 * Picks the highest-priority eligible task:
 * status === 'TODO', all dependsOn tasks are 'DONE', attempts < maxRetries, no open PR.
 * Ordered by priority ascending, then taskId ascending.
 */
export function pickNextTask(tasks, maxRetries = 2) {
  const taskMap = new Map(tasks.map((t) => [t.taskId, t]));
  const eligible = tasks.filter(
    (t) => explainTaskIneligibility(t, taskMap, maxRetries) === null
  );

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return String(a.taskId).localeCompare(String(b.taskId));
  });

  return eligible[0];
}
