import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import { Layout } from '../components/Layout.jsx';
import { apiRequest } from '../lib/api.js';

export function AnalyticsPage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [githubDays, setGithubDays] = useState(30);
  const [githubActivity, setGithubActivity] = useState(null);
  const [githubLoading, setGithubLoading] = useState(true);
  const [githubError, setGithubError] = useState('');

  useEffect(() => {
    Promise.all([apiRequest(`/projects/${id}`), apiRequest(`/projects/${id}/analytics`)])
      .then(([p, a]) => {
        setProject(p.project);
        setAnalytics(a);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    setGithubLoading(true);
    setGithubError('');
    apiRequest('/projects/' + id + '/github-activity?days=' + githubDays)
      .then((activity) => { if (!cancelled) setGithubActivity(activity); })
      .catch((err) => { if (!cancelled) setGithubError(err.message); })
      .finally(() => { if (!cancelled) setGithubLoading(false); });
    return () => { cancelled = true; };
  }, [id, githubDays]);

  return (
    <Layout project={project}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Project Analytics</h1>
          <p className="text-xs text-slate-400">
            Success rate, retry behavior, throughput, and AI token cost per task.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}

        {loading || !analytics ? (
          <div className="h-64 bg-[#161B22] border border-[#30363D] rounded-xl animate-pulse" />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Success Rate', value: `${analytics.summary.successRate}%`, color: 'text-[#3FB950]' },
                { label: 'Avg Retries / Run', value: analytics.summary.avgRetries, color: 'text-[#D29922]' },
                {
                  label: 'Total Cost',
                  value: `₹${(analytics.summary.totalCostPaise / 100).toFixed(2)}`,
                  color: 'text-[#C4B5FD]',
                },
                {
                  label: 'Tasks Completed',
                  value: `${analytics.summary.tasksDone} / ${analytics.summary.tasksTotal}`,
                  color: 'text-white',
                },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-[#161B22] border border-[#30363D] rounded-xl p-4">
                  <div className="text-xs text-slate-400">{kpi.label}</div>
                  <div className={`text-2xl font-bold mt-1 ${kpi.color}`}>{kpi.value}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">Runs Outcome by Day</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
                      <XAxis dataKey="date" stroke="#8B949E" fontSize={11} />
                      <YAxis stroke="#8B949E" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0D1117', borderColor: '#30363D', fontSize: 12 }}
                      />
                      <Bar dataKey="succeeded" name="Succeeded" fill="#3FB950" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="failed" name="Failed / Needs Human" fill="#F85149" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">AI Token Cost (Paise / Day)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
                      <XAxis dataKey="date" stroke="#8B949E" fontSize={11} />
                      <YAxis stroke="#8B949E" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0D1117', borderColor: '#30363D', fontSize: 12 }}
                      />
                      <Line type="monotone" dataKey="costPaise" name="Cost (paise)" stroke="#7C3AED" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
        <section className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">GitHub Repository Activity</h2>
              <p className="text-xs text-slate-400 mt-1">Commit activity for {project?.repo?.owner}/{project?.repo?.name}</p>
            </div>
            <select value={githubDays} onChange={(event) => setGithubDays(Number(event.target.value))} className="bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 text-xs text-white">
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
          </div>
          {githubLoading ? (
            <div className="h-40 rounded-lg bg-[#0D1117] animate-pulse" />
          ) : githubError ? (
            <p className="text-xs text-[#FFA198]">{githubError}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#0D1117] p-3"><div className="text-xs text-slate-400">Commits fetched</div><div className="text-xl font-bold text-white mt-1">{githubActivity?.commitsFetched ?? 0}</div></div>
                <div className="rounded-lg bg-[#0D1117] p-3"><div className="text-xs text-slate-400">Contributors</div><div className="text-xl font-bold text-white mt-1">{githubActivity?.contributors?.length ?? 0}</div></div>
              </div>
              {githubActivity?.truncated && <p className="text-xs text-amber-300">Showing up to 100 commits returned by GitHub for this period.</p>}
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={githubActivity?.timeline || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#30363D" />
                    <XAxis dataKey="date" stroke="#8B949E" fontSize={11} />
                    <YAxis stroke="#8B949E" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#0D1117', borderColor: '#30363D', fontSize: 12 }} />
                    <Line type="monotone" dataKey="commits" name="Commits" stroke="#58A6FF" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-white">Top Contributors</h3>
                  {(githubActivity?.contributors || []).slice(0, 5).map((person) => (
                    <div key={person.login} className="flex items-center justify-between text-xs border-b border-[#30363D] py-2">
                      <span className="text-slate-200">{person.login}</span><span className="text-slate-400">{person.commits} commits</span>
                    </div>
                  ))}
                  {!githubActivity?.contributors?.length && <p className="text-xs text-slate-500">No contributor activity in this period.</p>}
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-white">Recent Commits</h3>
                  {(githubActivity?.recentCommits || []).map((commit) => (
                    <a key={commit.sha} href={commit.htmlUrl} target="_blank" rel="noreferrer" className="block border-b border-[#30363D] py-2 hover:text-[#58A6FF]">
                      <div className="text-xs text-slate-200 truncate">{commit.message}</div>
                      <div className="text-[11px] text-slate-500 mt-1">{commit.author} · {commit.committedAt ? new Date(commit.committedAt).toLocaleString() : 'Date unavailable'}</div>
                    </a>
                  ))}
                  {!githubActivity?.recentCommits?.length && <p className="text-xs text-slate-500">No commits found in this period.</p>}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </Layout>
  );
}
