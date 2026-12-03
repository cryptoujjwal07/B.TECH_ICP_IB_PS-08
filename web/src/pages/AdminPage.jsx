import React, { useEffect, useState } from 'react';
import { ShieldAlert, Save, PowerOff } from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { apiRequest } from '../lib/api.js';

export function AdminPage() {
  const [settings, setSettings] = useState(null);
  const [activeLocks, setActiveLocks] = useState(0);
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const loadAdmin = async () => {
    setError('');
    try {
      const [lim, proj] = await Promise.all([
        apiRequest('/admin/limits'),
        apiRequest('/admin/projects'),
      ]);
      setSettings(lim.settings);
      setActiveLocks(lim.activeLocks || 0);
      setProjects(proj.items || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleSaveLimits = async (e) => {
    e.preventDefault();
    setToast('');
    setError('');
    try {
      const res = await apiRequest('/admin/limits', {
        method: 'PATCH',
        body: JSON.stringify({
          maxRunsPerDay: Number(settings.maxRunsPerDay),
          maxTokensPerDay: Number(settings.maxTokensPerDay),
          maxConcurrentRuns: Number(settings.maxConcurrentRuns),
          globalKillSwitch: Boolean(settings.globalKillSwitch),
        }),
      });
      setSettings(res.settings);
      setToast('Global platform limits updated');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleKillAll = async () => {
    try {
      await apiRequest('/admin/kill-all', { method: 'POST' });
      setToast('Global kill switch engaged — all projects paused');
      await loadAdmin();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleProjectDisable = async (p) => {
    try {
      await apiRequest(`/admin/projects/${p._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          disabledByAdmin: !p.disabledByAdmin,
          paused: !p.disabledByAdmin,
          pausedReason: !p.disabledByAdmin ? 'Disabled by Admin' : '',
        }),
      });
      await loadAdmin();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-[#F85149]" /> Platform Admin Console
            </h1>
            <p className="text-xs text-slate-400">
              Active worker locks: <strong className="text-white">{activeLocks}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleKillAll}
            className="px-4 py-2 rounded-md bg-[#F85149] hover:bg-[#da3633] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <PowerOff className="w-4 h-4" /> Kill All Projects
          </button>
        </div>

        {toast && (
          <div className="p-3 rounded bg-[#3FB950]/15 border border-[#3FB950]/40 text-xs text-[#7EE787]">
            {toast}
          </div>
        )}
        {error && (
          <div className="p-3 rounded bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}

        {settings && (
          <form
            onSubmit={handleSaveLimits}
            className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label className="block text-xs text-slate-300 mb-1">Max Runs / Day</label>
              <input
                type="number"
                value={settings.maxRunsPerDay}
                onChange={(e) => setSettings({ ...settings, maxRunsPerDay: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Max Tokens / Day</label>
              <input
                type="number"
                value={settings.maxTokensPerDay}
                onChange={(e) => setSettings({ ...settings, maxTokensPerDay: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Max Concurrent Runs</label>
              <input
                type="number"
                value={settings.maxConcurrentRuns}
                onChange={(e) => setSettings({ ...settings, maxConcurrentRuns: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs text-slate-300 flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.globalKillSwitch}
                  onChange={(e) => setSettings({ ...settings, globalKillSwitch: e.target.checked })}
                />
                Global Kill
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
            </div>
          </form>
        )}

        <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1117] border-b border-[#30363D] text-slate-400">
              <tr>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Runs (Failed)</th>
                <th className="px-4 py-3">Last Status</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262D]">
              {projects.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-3 font-medium text-white">
                    {p.name}{' '}
                    <span className="font-mono text-slate-400 text-[11px]">
                      ({p.repo.owner}/{p.repo.name})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{p.ownerId?.email || '—'}</td>
                  <td className="px-4 py-3 text-slate-300">
                    {p.totalRuns} ({p.failedRuns})
                  </td>
                  <td className="px-4 py-3">
                    {p.lastRun ? <StatusBadge status={p.lastRun.status} /> : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {p.paused ? (
                      <StatusBadge status="CANCELLED" />
                    ) : (
                      <StatusBadge status="SUCCEEDED" />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleProjectDisable(p)}
                      className="px-2.5 py-1 rounded border border-[#30363D] hover:border-[#F85149] text-slate-300"
                    >
                      {p.disabledByAdmin ? 'Enable' : 'Disable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
