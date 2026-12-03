import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  Plus,
  Play,
  RefreshCw,
  UploadCloud,
  Code2,
  HelpCircle,
  ArrowUp,
  ArrowDown,
  Trash2,
  ExternalLink,
  X,
  BarChart3,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';

const STATUS_COLUMNS = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'NEEDS_HUMAN', 'BLOCKED'];

export function TaskBoardPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [role, setRole] = useState('OWNER');
  const [tasks, setTasks] = useState([]);
  const [tasksJson, setTasksJson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [showJson, setShowJson] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiDesc, setAiDesc] = useState('');
  const [aiDraft, setAiDraft] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [runningNow, setRunningNow] = useState(false);
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [showInsights, setShowInsights] = useState(true);

  const loadAll = async () => {
    setError('');
    try {
      const [pData, tData] = await Promise.all([
        apiRequest(`/projects/${id}`),
        apiRequest(`/projects/${id}/tasks`),
      ]);
      setInsightsLoading(true);
      apiRequest(`/projects/${id}/tasks/insights`)
        .then((insightData) => setInsights(insightData.insights || null))
        .catch(() => setInsights(null))
        .finally(() => setInsightsLoading(false));
      setProject(pData.project);
      setRole(pData.role);
      setTasks(tData.items || []);
      setTasksJson(tData.tasksJson);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  const saveAllTasks = async (nextTasks, syncToRepo = false) => {
    setError('');
    setToast('');
    try {
      const payload = {
        conventions: project?.conventions || '',
        syncToRepo,
        tasks: nextTasks.map((t) => ({
          taskId: t.taskId,
          title: t.title,
          description: t.description || '',
          acceptance: t.acceptance || [],
          priority: Number(t.priority || 1),
          dependsOn: t.dependsOn || [],
          filesHint: t.filesHint || [],
          status: t.status || 'TODO',
        })),
      };
      const res = await apiRequest(`/projects/${id}/tasks`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setToast(res.repoSynced ? 'Saved and synced tasks.json to GitHub' : 'Task backlog saved');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRunNow = async () => {
    setRunningNow(true);
    setError('');
    try {
      const data = await apiRequest(`/projects/${id}/runs`, { method: 'POST' });
      navigate(`/app/runs/${data.run._id}`);
    } catch (err) {
      setError(err.message);
      setRunningNow(false);
    }
  };

  const handleSyncFromRepo = async () => {
    setError('');
    setToast('');
    try {
      await apiRequest(`/projects/${id}/tasks/sync`, { method: 'POST' });
      setToast('Imported tasks from repository tasks.json');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGenerateBacklog = async (e) => {
    e.preventDefault();
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/projects/${id}/tasks/generate`, {
        method: 'POST',
        body: JSON.stringify({ description: aiDesc, conventions: project?.conventions }),
      });
      setAiDraft(res.draft);
    } catch (err) {
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleAcceptAiDraft = async () => {
    if (!aiDraft) return;
    await saveAllTasks(aiDraft.tasks, false);
    setShowAiModal(false);
    setAiDraft(null);
    setAiDesc('');
  };

  const adjustPriority = async (task, delta) => {
    const nextPriority = Math.max(1, Math.min(10, (task.priority || 1) + delta));
    try {
      await apiRequest(`/projects/${id}/tasks/${task.taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority: nextPriority }),
      });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveTaskModal = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    const exists = tasks.some((t) => t.taskId === editingTask.originalId);
    let next;
    if (exists) {
      next = tasks.map((t) => (t.taskId === editingTask.originalId ? editingTask : t));
    } else {
      next = [...tasks, editingTask];
    }
    await saveAllTasks(next, false);
    setEditingTask(null);
  };

  const handleDeleteTask = async (taskId) => {
    const next = tasks.filter((t) => t.taskId !== taskId);
    await saveAllTasks(next, false);
  };

  const isOwner = role === 'OWNER';

  return (
    <Layout project={project}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">{project?.name || 'Task Board'}</h1>
            <p className="text-xs font-mono text-slate-400">
              {project ? `${project.repo.owner}/${project.repo.name} (${project.repo.baseBranch})` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJson(!showJson)}
              className="px-3 py-1.5 rounded-md bg-[#161B22] border border-[#30363D] hover:border-slate-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
            >
              <Code2 className="w-3.5 h-3.5" /> {showJson ? 'Hide' : 'Preview'} tasks.json
            </button>

            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={handleSyncFromRepo}
                  className="px-3 py-1.5 rounded-md bg-[#161B22] border border-[#30363D] hover:border-slate-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Pull from Repo
                </button>
                <button
                  type="button"
                  onClick={() => saveAllTasks(tasks, true)}
                  className="px-3 py-1.5 rounded-md bg-[#161B22] border border-[#30363D] hover:border-slate-500 text-xs text-slate-200 inline-flex items-center gap-1.5"
                >
                  <UploadCloud className="w-3.5 h-3.5" /> Sync to Repo
                </button>
                <button
                  type="button"
                  onClick={() => setShowAiModal(true)}
                  className="px-3 py-1.5 rounded-md bg-[#161B22] border border-[#7C3AED]/50 text-[#C4B5FD] hover:bg-[#7C3AED]/10 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> AI Backlog
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingTask({
                      originalId: null,
                      taskId: `T-${String(tasks.length + 1).padStart(3, '0')}`,
                      title: '',
                      description: '',
                      acceptance: [],
                      priority: 1,
                      dependsOn: [],
                      filesHint: [],
                      status: 'TODO',
                    })
                  }
                  className="px-3 py-1.5 rounded-md bg-[#161B22] border border-[#30363D] hover:border-slate-500 text-xs text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Task
                </button>
                <button
                  type="button"
                  disabled={runningNow || project?.paused}
                  onClick={handleRunNow}
                  className="px-3.5 py-1.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> {runningNow ? 'Starting...' : 'Run Now'}
                </button>
              </>
            )}
          </div>
        </div>

        {toast && (
          <div className="p-3 rounded-md bg-[#3FB950]/15 border border-[#3FB950]/40 text-xs text-[#7EE787]">
            {toast}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-md bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}

        {insights && (
          <section className="rounded-xl border border-[#30363D] bg-[#0D1117] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInsights((value) => !value)}
              className="w-full flex flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-[#161B22]/70"
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-violet-300" />
                <span className="text-sm font-semibold text-white">Backlog Health</span>
                <span className="text-xs text-slate-500">Quality and readiness overview</span>
              </div>
              <span className="text-xs text-violet-300">{showInsights ? 'Hide report' : 'Show report'}</span>
            </button>
            {showInsights && (
              <div className="border-t border-[#30363D] p-4 space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
                  {[
                    ['Health score', `${insights.score}/100`],
                    ['Completion', `${insights.summary.completionPercent}%`],
                    ['Ready to start', insights.summary.readyToStart],
                    ['Blocked / human', insights.summary.blocked],
                    ['Dependencies', insights.summary.dependencyCount],
                    ['Findings', insights.summary.findings],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-[#30363D] bg-[#161B22] p-3">
                      <p className="text-[11px] text-slate-500">{label}</p>
                      <p className="mt-1 text-lg font-semibold text-white tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(insights.statusCounts).map(([status, count]) => (
                    <span key={status} className="px-2 py-1 rounded-md bg-[#161B22] border border-[#30363D] text-[11px] text-slate-300">
                      {status.replaceAll('_', ' ')}: <strong>{count}</strong>
                    </span>
                  ))}
                </div>
                {insights.findings.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-300" /> Recommendations ({insights.findings.length})
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                      {insights.findings.slice(0, 8).map((finding) => (
                        <div key={`${finding.taskId}-${finding.code}`} className="rounded-lg border border-[#30363D] bg-[#161B22] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-violet-300">{finding.taskId}</span>
                            <span className={`text-[10px] uppercase tracking-wide ${finding.severity === 'critical' ? 'text-[#FFA198]' : finding.severity === 'warning' ? 'text-amber-300' : 'text-slate-500'}`}>{finding.severity}</span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-white">{finding.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{finding.recommendation}</p>
                        </div>
                      ))}
                    </div>
                    {insights.findings.length > 8 && (
                      <p className="text-[11px] text-slate-500">Showing 8 of {insights.findings.length} findings. Fix the highest-priority items first.</p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-emerald-300">
                    <ShieldCheck className="w-4 h-4" /> No backlog quality issues detected.
                  </div>
                )}
                <p className="text-[10px] text-slate-600">{insightsLoading ? 'Refreshing report…' : `Generated ${new Date(insights.generatedAt).toLocaleString()}`}</p>
              </div>
            )}
          </section>
        )}

        {showJson && tasksJson && (
          <pre className="bg-[#161B22] border border-[#30363D] rounded-lg p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-80">
            {JSON.stringify(tasksJson, null, 2)}
          </pre>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-64 bg-[#161B22] border border-[#30363D] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {STATUS_COLUMNS.map((col) => {
              const colTasks = tasks.filter((t) => t.status === col);
              return (
                <div
                  key={col}
                  className="bg-[#161B22] border border-[#30363D] rounded-xl p-3 flex flex-col gap-3 min-h-[220px]"
                >
                  <div className="flex items-center justify-between px-1">
                    <StatusBadge status={col} />
                    <span className="text-xs text-slate-400">{colTasks.length}</span>
                  </div>

                  {colTasks.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center py-8 border border-dashed border-[#30363D] rounded-lg">
                      No tasks in {col}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {colTasks.map((t) => (
                        <div
                          key={t.taskId}
                          className="bg-[#0D1117] border border-[#30363D] rounded-lg p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs text-[#C4B5FD] font-semibold">
                                  {t.taskId}
                                </span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#161B22] border border-[#30363D] text-slate-300">
                                  P{t.priority}
                                </span>
                              </div>
                              <div className="text-sm font-medium text-white">{t.title}</div>
                            </div>

                            {isOwner && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  title="Higher priority"
                                  onClick={() => adjustPriority(t, -1)}
                                  className="p-1 text-slate-400 hover:text-white"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Lower priority"
                                  onClick={() => adjustPriority(t, 1)}
                                  className="p-1 text-slate-400 hover:text-white"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {t.description && (
                            <p className="text-xs text-slate-400 line-clamp-2">{t.description}</p>
                          )}

                          {(t.dependsOn || []).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {t.dependsOn.map((dep) => (
                                <span
                                  key={dep}
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#161B22] border border-[#30363D] text-slate-300"
                                >
                                  needs {dep}
                                </span>
                              ))}
                            </div>
                          )}

                          {t.ineligibleReason && t.status === 'TODO' && (
                            <div
                              title={t.ineligibleReason}
                              className="text-[11px] text-[#D29922] flex items-center gap-1"
                            >
                              <HelpCircle className="w-3 h-3 shrink-0" />
                              <span className="truncate">{t.ineligibleReason}</span>
                            </div>
                          )}

                          {t.humanReason && (
                            <div className="text-[11px] text-[#FFA198] bg-[#F85149]/10 p-1.5 rounded">
                              {t.humanReason}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-1 border-t border-[#21262D] text-[11px]">
                            <div className="flex items-center gap-2">
                              {t.prUrl && (
                                <a
                                  href={t.prUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sky-400 hover:underline inline-flex items-center gap-1"
                                >
                                  PR #{t.prNumber} <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                              {t.lastRunId && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/app/runs/${t.lastRunId}`)}
                                  className="text-slate-400 hover:text-white underline"
                                >
                                  Last Run
                                </button>
                              )}
                            </div>

                            {isOwner && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingTask({ ...t, originalId: t.taskId })}
                                  className="text-slate-400 hover:text-white"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(t.taskId)}
                                  className="text-slate-500 hover:text-[#F85149]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit / Create Task Modal */}
      {editingTask && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTaskModal}
            className="bg-[#161B22] border border-[#30363D] rounded-xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">
                {editingTask.originalId ? `Edit ${editingTask.originalId}` : 'New Task'}
              </h3>
              <button type="button" onClick={() => setEditingTask(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Task ID</label>
                <input
                  type="text"
                  required
                  value={editingTask.taskId}
                  onChange={(e) => setEditingTask({ ...editingTask, taskId: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Status</label>
                <select
                  value={editingTask.status}
                  onChange={(e) => setEditingTask({ ...editingTask, status: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                >
                  {STATUS_COLUMNS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Title</label>
              <input
                type="text"
                required
                value={editingTask.title}
                onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Description</label>
              <textarea
                rows={3}
                value={editingTask.description}
                onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Priority (1 = highest)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={editingTask.priority}
                  onChange={(e) => setEditingTask({ ...editingTask, priority: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Depends On (comma-separated)</label>
                <input
                  type="text"
                  value={(editingTask.dependsOn || []).join(', ')}
                  onChange={(e) =>
                    setEditingTask({
                      ...editingTask,
                      dependsOn: e.target.value
                        .split(',')
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="T-001, T-002"
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Files Hint (comma-separated)</label>
              <input
                type="text"
                value={(editingTask.filesHint || []).join(', ')}
                onChange={(e) =>
                  setEditingTask({
                    ...editingTask,
                    filesHint: e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="src/routes/, tests/"
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Acceptance Criteria (one per line)</label>
              <textarea
                rows={3}
                value={(editingTask.acceptance || []).join('\n')}
                onChange={(e) =>
                  setEditingTask({
                    ...editingTask,
                    acceptance: e.target.value
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="px-4 py-2 rounded border border-[#30363D] text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-medium text-white"
              >
                Save Task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI Backlog Generator Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#161B22] border border-[#30363D] rounded-xl max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#7C3AED]" /> AI Backlog Generator
              </h3>
              <button type="button" onClick={() => setShowAiModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleGenerateBacklog} className="space-y-3">
              <textarea
                rows={4}
                required
                value={aiDesc}
                onChange={(e) => setAiDesc(e.target.value)}
                placeholder="Describe your project (e.g., Build a REST API for booking pandits with Express, Mongoose, Zod validation, filtering, and Vitest tests)..."
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="px-4 py-2 rounded bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-xs font-medium text-white"
              >
                {aiLoading ? 'Generating with Gemini...' : 'Draft Tasks'}
              </button>
            </form>

            {aiDraft && (
              <div className="space-y-3 border-t border-[#30363D] pt-3">
                <div className="text-xs text-[#3FB950]">
                  Generated {aiDraft.tasks.length} validated tasks. Review before replacing backlog:
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {aiDraft.tasks.map((t) => (
                    <div key={t.taskId} className="p-2.5 rounded bg-[#0D1117] border border-[#30363D] text-xs">
                      <span className="font-mono text-[#C4B5FD]">{t.taskId}</span> •{' '}
                      <span className="text-white font-medium">{t.title}</span>
                      <div className="text-slate-400 mt-0.5">{t.description}</div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAiDraft(null)}
                    className="px-3 py-1.5 rounded border border-[#30363D] text-xs text-slate-300"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleAcceptAiDraft}
                    className="px-4 py-1.5 rounded bg-[#3FB950] text-black font-semibold text-xs"
                  >
                    Save Draft to Backlog
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
