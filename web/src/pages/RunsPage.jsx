import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Play, ExternalLink, Search } from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';

export function RunsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [runs, setRuns] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRuns = async () => {
    setError('');
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (search) qs.set('search', search);
      const [pData, rData] = await Promise.all([
        apiRequest(`/projects/${id}`),
        apiRequest(`/projects/${id}/runs?${qs.toString()}`),
      ]);
      setProject(pData.project);
      setRuns(rData.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns();
  }, [id, statusFilter]);

  const handleRunNow = async () => {
    try {
      const data = await apiRequest(`/projects/${id}/runs`, { method: 'POST' });
      navigate(`/app/runs/${data.run._id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout project={project}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Run History</h1>
            <p className="text-xs text-slate-400">
              Every autonomous execution, retry count, token cost, and PR outcome.
            </p>
          </div>
          <button
            type="button"
            disabled={project?.paused}
            onClick={handleRunNow}
            className="px-4 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> Trigger Run Now
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRuns()}
              placeholder="Search task ID or title (press Enter)..."
              className="w-full pl-9 pr-3 py-2 rounded-md bg-[#161B22] border border-[#30363D] text-xs text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-md bg-[#161B22] border border-[#30363D] text-xs text-white"
          >
            <option value="">All Statuses</option>
            {['SUCCEEDED', 'RUNNING', 'NEEDS_HUMAN', 'FAILED', 'SKIPPED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1117] border-b border-[#30363D] text-slate-400">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Trigger</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Retries</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">PR / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262D]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading runs...
                  </td>
                </tr>
              ) : runs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No runs recorded yet.
                  </td>
                </tr>
              ) : (
                runs.map((r) => {
                  const durMs =
                    r.startedAt && r.finishedAt
                      ? new Date(r.finishedAt).getTime() - new Date(r.startedAt).getTime()
                      : 0;
                  return (
                    <tr key={r._id} className="hover:bg-[#0D1117]/50">
                      <td className="px-4 py-3">
                        <Link to={`/app/runs/${r._id}`} className="font-medium text-white hover:text-[#C4B5FD]">
                          <span className="font-mono text-[#C4B5FD] mr-1.5">{r.taskId || '—'}</span>
                          {r.taskTitle || r.error || 'No task selected'}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {r.trigger} {r.dryRun ? '(DRY_RUN)' : ''}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-300">{r.attempts ?? 0}</td>
                      <td className="px-4 py-3 text-slate-300">₹{((r.costPaise || 0) / 100).toFixed(2)}</td>
                      <td className="px-4 py-3 text-slate-400">
                        {durMs ? `${(durMs / 1000).toFixed(1)}s` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {r.prUrl && (
                            <a
                              href={r.prUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-400 hover:underline inline-flex items-center gap-1"
                            >
                              PR #{r.prNumber} <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <Link to={`/app/runs/${r._id}`} className="text-[#C4B5FD] hover:underline">
                            Inspect
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
