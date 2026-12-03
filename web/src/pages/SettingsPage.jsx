import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Save, Pause, RotateCcw, UserPlus } from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { apiRequest } from '../lib/api.js';

export function SettingsPage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [role, setRole] = useState('OWNER');
  const [form, setForm] = useState(null);
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [schedulePreview, setSchedulePreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const loadProject = async () => {
    setError('');
    try {
      const data = await apiRequest(`/projects/${id}`);
      const p = data.project;
      setProject(p);
      setRole(data.role);
      setForm({
        name: p.name,
        conventions: p.conventions || '',
        baseBranch: p.repo.baseBranch,
        cron: p.schedule?.cron || '0 2 * * *',
        tz: p.schedule?.tz || 'Asia/Kolkata',
        scheduleEnabled: p.schedule?.enabled ?? true,
        install: p.commands?.install || '',
        lint: p.commands?.lint || '',
        test: p.commands?.test || '',
        build: p.commands?.build || '',
        maxFiles: p.limits?.maxFiles ?? 8,
        maxLines: p.limits?.maxLines ?? 400,
        timeoutSec: p.limits?.timeoutSec ?? 120,
        maxRetries: p.limits?.maxRetries ?? 2,
        forbiddenPaths: (p.limits?.forbiddenPaths || []).join(', '),
        autonomy: p.autonomy || 'PR_ONLY',
        model: p.model || 'gemini-2.5-flash',
        dailyBudgetPaise: p.dailyBudgetPaise ?? 5000,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProject();
  }, [id]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setToast('');
    try {
      await apiRequest(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          conventions: form.conventions,
          repo: { ...project.repo, baseBranch: form.baseBranch },
          schedule: { cron: form.cron, tz: form.tz, enabled: form.scheduleEnabled },
          commands: {
            install: form.install,
            lint: form.lint,
            test: form.test,
            build: form.build,
          },
          limits: {
            maxFiles: Number(form.maxFiles),
            maxLines: Number(form.maxLines),
            timeoutSec: Number(form.timeoutSec),
            maxRetries: Number(form.maxRetries),
            forbiddenPaths: form.forbiddenPaths
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          },
          autonomy: form.autonomy,
          model: form.model,
          dailyBudgetPaise: Number(form.dailyBudgetPaise),
        }),
      });
      setToast('Project settings saved');
      await loadProject();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSchedulePreview = async () => {
    setPreviewLoading(true);
    setPreviewError('');
    setSchedulePreview([]);
    try {
      const result = await apiRequest(`/projects/${id}/schedule/preview`, {
        method: 'POST',
        body: JSON.stringify({ cron: form.cron, tz: form.tz, count: 5 }),
      });
      setSchedulePreview(result.nextRuns || []);
    } catch (err) {
      setPreviewError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const toggleKillSwitch = async () => {
    try {
      const endpoint = project.paused ? 'resume' : 'pause';
      await apiRequest(`/projects/${id}/${endpoint}`, { method: 'POST' });
      setToast(project.paused ? 'Project resumed' : 'Kill switch engaged');
      await loadProject();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddReviewer = async (e) => {
    e.preventDefault();
    setError('');
    setToast('');
    try {
      await apiRequest(`/projects/${id}/reviewers`, {
        method: 'POST',
        body: JSON.stringify({ email: reviewerEmail }),
      });
      setReviewerEmail('');
      setToast('Reviewer invited to project');
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading || !form) {
    return (
      <Layout>
        <div className="h-64 bg-[#161B22] border border-[#30363D] rounded-xl animate-pulse" />
      </Layout>
    );
  }

  const isOwner = role === 'OWNER';

  return (
    <Layout project={project}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Project Settings</h1>
            <p className="text-xs text-slate-400">
              Configure schedule, sandbox commands, safety limits, and autonomy mode.
            </p>
          </div>
          {(isOwner || role === 'ADMIN') && (
            <button
              type="button"
              onClick={toggleKillSwitch}
              className={`px-4 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border ${
                project.paused
                  ? 'border-[#3FB950]/40 text-[#3FB950] hover:bg-[#3FB950]/10'
                  : 'border-[#F85149]/50 bg-[#F85149]/15 text-[#F85149] hover:bg-[#F85149]/25'
              }`}
            >
              {project.paused ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" /> Resume Project
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Emergency Kill Switch
                </>
              )}
            </button>
          )}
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

        <form onSubmit={handleSave} className="bg-[#161B22] border border-[#30363D] rounded-xl p-6 space-y-5">
          <fieldset disabled={!isOwner} className="space-y-5 disabled:opacity-70">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Project Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Base Branch</label>
                <input
                  type="text"
                  value={form.baseBranch}
                  onChange={(e) => setForm({ ...form, baseBranch: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Daily Cron</label>
                <input
                  type="text"
                  value={form.cron}
                  onChange={(e) => setForm({ ...form, cron: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Timezone</label>
                <input
                  type="text"
                  value={form.tz}
                  onChange={(e) => setForm({ ...form, tz: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.scheduleEnabled}
                    onChange={(e) => setForm({ ...form, scheduleEnabled: e.target.checked })}
                  />
                  Enable Daily Schedule
                </label>
              </div>
            </div>

            <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">Schedule Preview</p>
                  <p className="text-xs text-slate-400">Check the next five run times before saving your cron settings.</p>
                </div>
                <button
                  type="button"
                  onClick={handleSchedulePreview}
                  disabled={previewLoading || !form.cron.trim() || !form.tz.trim()}
                  className="px-3 py-2 rounded-md border border-[#7C3AED]/50 text-xs text-violet-300 hover:bg-[#7C3AED]/10 disabled:opacity-50"
                >
                  {previewLoading ? 'Calculating...' : 'Preview Schedule'}
                </button>
              </div>
              {previewError && <p role="alert" className="text-xs text-[#FFA198]">{previewError}</p>}
              {schedulePreview.length > 0 && (
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {schedulePreview.map((runAt, index) => (
                    <li key={runAt} className="text-xs text-slate-300 flex items-center gap-2">
                      <span className="text-violet-300 font-mono">{index + 1}.</span>
                      <time dateTime={runAt}>{new Date(runAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Install Command</label>
                <input
                  type="text"
                  value={form.install}
                  onChange={(e) => setForm({ ...form, install: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Lint Command</label>
                <input
                  type="text"
                  value={form.lint}
                  onChange={(e) => setForm({ ...form, lint: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Test Command</label>
                <input
                  type="text"
                  value={form.test}
                  onChange={(e) => setForm({ ...form, test: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Build Command</label>
                <input
                  type="text"
                  value={form.build}
                  onChange={(e) => setForm({ ...form, build: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Max Files / Run</label>
                <input
                  type="number"
                  value={form.maxFiles}
                  onChange={(e) => setForm({ ...form, maxFiles: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Max Changed Lines</label>
                <input
                  type="number"
                  value={form.maxLines}
                  onChange={(e) => setForm({ ...form, maxLines: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Timeout (sec)</label>
                <input
                  type="number"
                  value={form.timeoutSec}
                  onChange={(e) => setForm({ ...form, timeoutSec: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Max Retries (0–2)</label>
                <input
                  type="number"
                  min={0}
                  max={2}
                  value={form.maxRetries}
                  onChange={(e) => setForm({ ...form, maxRetries: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Autonomy Level</label>
                <select
                  value={form.autonomy}
                  onChange={(e) => setForm({ ...form, autonomy: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                >
                  <option value="PR_ONLY">PR_ONLY (Default)</option>
                  <option value="DRY_RUN">DRY_RUN (No Push)</option>
                  <option value="AUTO_MERGE_IF_GREEN">AUTO_MERGE_IF_GREEN (Opt-in)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Gemini Model</label>
                <input
                  type="text"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Daily Budget (paise)</label>
                <input
                  type="number"
                  value={form.dailyBudgetPaise}
                  onChange={(e) => setForm({ ...form, dailyBudgetPaise: e.target.value })}
                  className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Forbidden Paths (comma-separated)</label>
              <input
                type="text"
                value={form.forbiddenPaths}
                onChange={(e) => setForm({ ...form, forbiddenPaths: e.target.value })}
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>

            {isOwner && (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
              </button>
            )}
          </fieldset>
        </form>

        {isOwner && (
          <form
            onSubmit={handleAddReviewer}
            className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 flex flex-col sm:flex-row items-end gap-3"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs text-slate-300 mb-1">Invite Reviewer by Email</label>
              <input
                type="email"
                required
                value={reviewerEmail}
                onChange={(e) => setReviewerEmail(e.target.value)}
                placeholder="reviewer@demo.com"
                className="w-full px-3 py-2 rounded bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded bg-[#0D1117] border border-[#30363D] hover:border-[#7C3AED] text-xs font-medium text-white inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" /> Invite Reviewer
            </button>
          </form>
        )}
      </div>
    </Layout>
  );
}
