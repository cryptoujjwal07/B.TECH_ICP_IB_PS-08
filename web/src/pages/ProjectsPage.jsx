import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  RotateCcw,
  GitBranch,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';

export function ProjectsPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState('');

  const loadProjects = async () => {
    setError('');
    try {
      const data = await apiRequest('/projects');
      setProjects(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleRunNow = async (projectId) => {
    setBusyId(projectId);
    setError('');
    try {
      const data = await apiRequest(`/projects/${projectId}/runs`, { method: 'POST' });
      navigate(`/app/runs/${data.run._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const togglePause = async (project) => {
    setBusyId(project._id);
    setError('');
    try {
      const endpoint = project.paused ? 'resume' : 'pause';
      await apiRequest(`/projects/${project._id}/${endpoint}`, { method: 'POST' });
      setToast(project.paused ? 'Project resumed' : 'Kill switch engaged: project paused');
      await loadProjects();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Connected Projects</h1>
            <p className="text-sm text-slate-400">
              Monitor automated daily runs, inspect PRs, or trigger a run immediately.
            </p>
          </div>
          <Link
            to="/app/projects/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Connect Repository
          </Link>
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

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div key={n} className="h-56 bg-[#161B22] border border-[#30363D] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-10 text-center space-y-3">
            <p className="text-slate-300 font-medium">No GitHub repositories connected yet</p>
            <p className="text-xs text-slate-400">
              Connect your GitHub PAT and select a repository with a tasks.json backlog to start.
            </p>
            <Link
              to="/app/projects/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#7C3AED] text-white text-sm"
            >
              <Plus className="w-4 h-4" /> Connect First Repo
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {projects.map((p) => (
              <div
                key={p._id}
                className={`bg-[#161B22] border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                  p.paused ? 'border-[#F85149]/50' : 'border-[#30363D]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/app/projects/${p._id}/tasks`}
                          className="text-lg font-semibold text-white hover:text-[#C4B5FD]"
                        >
                          {p.name}
                        </Link>
                        {p.isDemo && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-400 flex items-center gap-2 mt-1">
                        <span>
                          {p.repo.owner}/{p.repo.name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <GitBranch className="w-3 h-3" /> {p.repo.baseBranch}
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={p.autonomy} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="bg-[#0D1117] border border-[#30363D] rounded-md p-2.5">
                      <div className="text-slate-400">Tasks Done</div>
                      <div className="text-base font-semibold text-white mt-0.5">
                        {p.taskStats?.done ?? 0} / {p.taskStats?.total ?? 0}
                      </div>
                    </div>
                    <div className="bg-[#0D1117] border border-[#30363D] rounded-md p-2.5">
                      <div className="text-slate-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-[#3FB950]" /> Passed
                      </div>
                      <div className="text-base font-semibold text-[#3FB950] mt-0.5">
                        {p.runsSummary?.succeeded ?? 0}
                      </div>
                    </div>
                    <div className="bg-[#0D1117] border border-[#30363D] rounded-md p-2.5">
                      <div className="text-slate-400 flex items-center gap-1">
                        <XCircle className="w-3 h-3 text-[#F85149]" /> Failed/Human
                      </div>
                      <div className="text-base font-semibold text-[#D29922] mt-0.5">
                        {(p.runsSummary?.failed ?? 0) + (p.runsSummary?.needsHuman ?? 0)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Next: {p.nextRunAt ? new Date(p.nextRunAt).toLocaleString() : 'Manual only'}
                    </span>
                    {p.lastRun ? (
                      <Link
                        to={`/app/runs/${p.lastRun._id}`}
                        className="inline-flex items-center gap-1.5 hover:text-white"
                      >
                        Last: <StatusBadge status={p.lastRun.status} />
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : (
                      <span>No runs yet</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#30363D]">
                  <div className="flex items-center gap-2 text-xs">
                    <Link
                      to={`/app/projects/${p._id}/tasks`}
                      className="px-2.5 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-slate-500 text-slate-200"
                    >
                      Task Board
                    </Link>
                    <Link
                      to={`/app/projects/${p._id}/runs`}
                      className="px-2.5 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-slate-500 text-slate-200"
                    >
                      Runs
                    </Link>
                    <Link
                      to={`/app/projects/${p._id}/settings`}
                      className="px-2.5 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-slate-500 text-slate-200"
                    >
                      Settings
                    </Link>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === p._id}
                      onClick={() => togglePause(p)}
                      className={`px-2.5 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1 border ${
                        p.paused
                          ? 'border-[#3FB950]/40 text-[#3FB950] hover:bg-[#3FB950]/10'
                          : 'border-[#F85149]/40 text-[#F85149] hover:bg-[#F85149]/10'
                      }`}
                    >
                      {p.paused ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" /> Resume
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5" /> Kill Switch
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === p._id || p.paused || p.isRunning}
                      onClick={() => handleRunNow(p._id)}
                      className="px-3 py-1.5 rounded bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      {busyId === p._id || p.isRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {p.isRunning ? 'Running...' : 'Run Now'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
