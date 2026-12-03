import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Circle,
  MinusCircle,
  Download,
  ExternalLink,
  AlertTriangle,
  Search,
  Pause,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { DiffViewer } from '../components/DiffViewer.jsx';
import { apiRequest, getStreamUrl } from '../lib/api.js';

function StepIcon({ status }) {
  if (status === 'SUCCEEDED') return <CheckCircle2 className="w-4 h-4 text-[#3FB950]" />;
  if (status === 'FAILED') return <XCircle className="w-4 h-4 text-[#F85149]" />;
  if (status === 'RUNNING') return <Loader2 className="w-4 h-4 text-[#7C3AED] animate-spin" />;
  if (status === 'SKIPPED') return <MinusCircle className="w-4 h-4 text-slate-500" />;
  return <Circle className="w-4 h-4 text-slate-600" />;
}

export function RunDetailPage() {
  const { runId } = useParams();
  const [run, setRun] = useState(null);
  const [project, setProject] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logSearch, setLogSearch] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const logEndRef = useRef(null);

  const loadRun = async () => {
    try {
      const data = await apiRequest(`/runs/${runId}`);
      setRun(data.run);
      setProject(data.project);
      setLogs(data.logs || []);
      return data.run;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let es = null;
    loadRun().then((initialRun) => {
      if (!initialRun) return;
      if (['QUEUED', 'RUNNING'].includes(initialRun.status)) {
        es = new EventSource(getStreamUrl(runId));
        es.addEventListener('log', (evt) => {
          const entry = JSON.parse(evt.data);
          setLogs((prev) => {
            if (prev.some((l) => l.seq === entry.seq)) return prev;
            return [...prev, entry];
          });
        });
        es.addEventListener('step', (evt) => {
          const payload = JSON.parse(evt.data);
          setRun((prev) => (prev ? { ...prev, steps: payload.steps, status: payload.status } : prev));
        });
        es.addEventListener('done', () => {
          es?.close();
          loadRun();
        });
      }
    });

    return () => es?.close();
  }, [runId]);

  useEffect(() => {
    if (autoScroll && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const handleMarkTask = async (nextStatus) => {
    if (!project || !run?.taskId) return;
    setError('');
    try {
      await apiRequest(`/projects/${project._id}/tasks/${run.taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setToast(`Task ${run.taskId} marked ${nextStatus}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleKillSwitch = async () => {
    if (!project) return;
    await apiRequest(`/projects/${project._id}/pause`, { method: 'POST' });
    setToast('Kill switch triggered');
    loadRun();
  };

  const downloadLogs = () => {
    const content = logs.map((l) => `[${l.stream}] ${l.line}`).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autodev-run-${runId}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLogs = logs.filter((l) =>
    logSearch ? l.line.toLowerCase().includes(logSearch.toLowerCase()) : true
  );

  if (loading) {
    return (
      <Layout>
        <div className="h-64 bg-[#161B22] border border-[#30363D] rounded-xl animate-pulse" />
      </Layout>
    );
  }

  return (
    <Layout project={project}>
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-md bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}
        {toast && (
          <div className="p-3 rounded-md bg-[#3FB950]/15 border border-[#3FB950]/40 text-xs text-[#7EE787]">
            {toast}
          </div>
        )}

        {run && (
          <>
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-sm text-[#C4B5FD] font-semibold">
                    {run.taskId || 'RUN'}
                  </span>
                  <h1 className="text-xl font-bold text-white">
                    {run.taskTitle || 'Scheduled / Manual Run'}
                  </h1>
                  <StatusBadge status={run.status} />
                  {run.dryRun && <StatusBadge status="DRY_RUN" />}
                </div>
                <div className="text-xs text-slate-400 flex flex-wrap gap-4">
                  <span>Trigger: {run.trigger}</span>
                  <span>Retries: {run.attempts}</span>
                  <span>
                    Tokens: {run.tokens?.in || 0} in / {run.tokens?.out || 0} out
                  </span>
                  <span>Cost: ₹{((run.costPaise || 0) / 100).toFixed(2)}</span>
                  {run.branch && <span className="font-mono text-slate-300">Branch: {run.branch}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {project && (
                  <Link
                    to={`/app/projects/${project._id}/runs`}
                    className="px-3 py-1.5 rounded border border-[#30363D] text-xs text-slate-300 hover:text-white"
                  >
                    All Runs
                  </Link>
                )}
                {['QUEUED', 'RUNNING'].includes(run.status) && (
                  <button
                    type="button"
                    onClick={handleKillSwitch}
                    className="px-3 py-1.5 rounded border border-[#F85149]/40 text-[#F85149] text-xs inline-flex items-center gap-1"
                  >
                    <Pause className="w-3.5 h-3.5" /> Kill Switch
                  </button>
                )}
                {run.prUrl && (
                  <a
                    href={run.prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-1.5 rounded bg-[#3FB950] text-black font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    Open PR #{run.prNumber} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {run.taskId && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleMarkTask('DONE')}
                      className="px-3 py-1.5 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium"
                    >
                      Mark Task DONE
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkTask('TODO')}
                      className="px-3 py-1.5 rounded border border-[#30363D] text-xs text-slate-300 hover:text-white"
                    >
                      Reopen TODO
                    </button>
                  </>
                )}
              </div>
            </div>

            {run.error && (
              <div className="p-4 rounded-lg bg-[#F85149]/10 border border-[#F85149]/40 text-xs text-[#FFA198] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>{run.error}</div>
              </div>
            )}

            {run.trivialTestWarning && (
              <div className="p-3 rounded-lg bg-[#D29922]/15 border border-[#D29922]/40 text-xs text-[#D29922] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Heuristic Warning: Generated tests contain trivial assertions (e.g. expect(true)). Review carefully before merging.
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Step Timeline + Context */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 space-y-3">
                  <h2 className="text-sm font-semibold text-white">Pipeline Timeline</h2>
                  <div className="space-y-2.5">
                    {(run.steps || []).map((step) => (
                      <div
                        key={step.name}
                        className="flex items-start justify-between gap-2 p-2 rounded-md bg-[#0D1117] border border-[#21262D]"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5">
                            <StepIcon status={step.status} />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-white">{step.name}</div>
                            {step.detail && (
                              <div className="text-[11px] text-slate-400">{step.detail}</div>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {step.ms ? `${(step.ms / 1000).toFixed(1)}s` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 space-y-2">
                  <h2 className="text-sm font-semibold text-white">Context Files Sent to AI</h2>
                  {(run.contextFiles || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No context files recorded.</p>
                  ) : (
                    <ul className="space-y-1 font-mono text-xs text-slate-300">
                      {run.contextFiles.map((f) => (
                        <li key={f} className="truncate">
                          • {f}
                        </li>
                      ))}
                    </ul>
                  )}
                  {run.aiSummary && (
                    <div className="pt-2 border-t border-[#30363D] text-xs text-slate-300">
                      <span className="text-slate-400">AI Summary: </span>
                      {run.aiSummary}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Live Console Logs */}
              <div className="lg:col-span-8 bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-[#30363D] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">Execution Console</span>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Filter logs..."
                        className="pl-8 pr-2.5 py-1 rounded bg-[#0D1117] border border-[#30363D] text-xs text-white"
                      />
                    </div>
                    <label className="text-xs text-slate-400 flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoScroll}
                        onChange={(e) => setAutoScroll(e.target.checked)}
                      />
                      Auto-scroll
                    </label>
                    <button
                      type="button"
                      onClick={downloadLogs}
                      className="p-1.5 rounded border border-[#30363D] text-slate-300 hover:text-white"
                      title="Download logs"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-[#0D1117] p-4 font-mono text-xs h-[420px] overflow-y-auto space-y-1">
                  {filteredLogs.length === 0 ? (
                    <div className="text-slate-500">Waiting for logs...</div>
                  ) : (
                    filteredLogs.map((l, idx) => (
                      <div
                        key={`${l.seq}-${idx}`}
                        className={
                          l.stream === 'stderr'
                            ? 'text-[#FFA198]'
                            : l.stream === 'system'
                            ? 'text-[#A78BFA]'
                            : 'text-slate-200'
                        }
                      >
                        <span className="text-slate-600 select-none mr-2">
                          {String(l.seq).padStart(3, '0')}
                        </span>
                        {l.line}
                      </div>
                    ))
                  )}
                  <div ref={logEndRef} />
                </div>
              </div>
            </div>

            {/* Code Review & Diff Viewer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Code Review & Diff</h2>
                <div className="text-xs text-slate-400">
                  {run.diffStats?.files || 0} file(s) •{' '}
                  <span className="text-[#3FB950]">+{run.diffStats?.additions || 0}</span>{' '}
                  <span className="text-[#F85149]">-{run.diffStats?.deletions || 0}</span>
                </div>
              </div>
              <DiffViewer diffText={run.diffText} />
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
