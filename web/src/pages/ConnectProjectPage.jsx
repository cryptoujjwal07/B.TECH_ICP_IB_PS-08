import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, CheckCircle2, AlertTriangle, Github, ArrowRight } from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function ConnectProjectPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [pat, setPat] = useState('');
  const [repos, setRepos] = useState([]);
  const [connecting, setConnecting] = useState(false);
  const [selectedFullName, setSelectedFullName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [baseBranch, setBaseBranch] = useState('main');
  const [conventions, setConventions] = useState('Node.js + Express, ESM, Zod, tests with Vitest');
  const [installCmd, setInstallCmd] = useState('npm ci');
  const [lintCmd, setLintCmd] = useState('');
  const [testCmd, setTestCmd] = useState('npm test');
  const [buildCmd, setBuildCmd] = useState('');
  const [autonomy, setAutonomy] = useState('PR_ONLY');
  const [cron, setCron] = useState('0 2 * * *');
  const [maxFiles, setMaxFiles] = useState(8);
  const [maxLines, setMaxLines] = useState(400);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.githubConnected) {
      apiRequest('/github/repos')
        .then((d) => setRepos(d.repos || []))
        .catch(() => {});
    }
  }, [user?.githubConnected]);

  const handleConnectGitHub = async (e) => {
    e.preventDefault();
    setError('');
    setConnecting(true);
    try {
      const data = await apiRequest('/github/connect', {
        method: 'POST',
        body: JSON.stringify({ token: pat }),
      });
      setRepos(data.repos || []);
      setPat('');
      await refreshUser();
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleSelectRepo = (fullName) => {
    setSelectedFullName(fullName);
    const repoObj = repos.find((r) => r.fullName === fullName);
    if (repoObj) {
      setProjectName(repoObj.name);
      setBaseBranch(repoObj.defaultBranch || 'main');
    }
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setError('');
    const repoObj = repos.find((r) => r.fullName === selectedFullName);
    if (!repoObj) {
      setError('Please select a repository first');
      return;
    }

    setSaving(true);
    try {
      const data = await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: projectName,
          conventions,
          repo: {
            owner: repoObj.owner,
            name: repoObj.name,
            baseBranch,
          },
          schedule: { cron, tz: 'Asia/Kolkata', enabled: true },
          commands: { install: installCmd, lint: lintCmd, test: testCmd, build: buildCmd },
          limits: { maxFiles: Number(maxFiles), maxLines: Number(maxLines), timeoutSec: 120, maxRetries: 2 },
          autonomy,
        }),
      });
      navigate(`/app/projects/${data.project._id}/tasks`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const activeRepo = repos.find((r) => r.fullName === selectedFullName);

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Connect GitHub Repository</h1>
          <p className="text-sm text-slate-400">
            Tokens are encrypted with AES-256-GCM on the server and never exposed to logs or the frontend.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
            {error}
          </div>
        )}

        <form onSubmit={handleConnectGitHub} className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
              <Github className="w-4 h-4 text-[#7C3AED]" /> Step 1: GitHub Fine-Grained PAT
            </h2>
            {user?.githubConnected && (
              <span className="text-xs text-[#3FB950] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Connected as @{user.githubLogin}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="password"
                value={pat}
                onChange={(e) => setPat(e.target.value)}
                placeholder={user?.githubConnected ? 'Enter a new PAT to rotate token...' : 'github_pat_... or ghp_...'}
                required={!user?.githubConnected}
                className="w-full pl-9 pr-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <button
              type="submit"
              disabled={connecting || !pat}
              className="px-4 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium shrink-0"
            >
              {connecting ? 'Validating...' : 'Validate & Fetch Repos'}
            </button>
          </div>
        </form>

        <form onSubmit={handleSaveProject} className="bg-[#161B22] border border-[#30363D] rounded-xl p-5 space-y-5">
          <h2 className="font-semibold text-white text-sm">Step 2: Repository & Pipeline Configuration</h2>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Select Repository</label>
            <select
              value={selectedFullName}
              onChange={(e) => handleSelectRepo(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
            >
              <option value="">-- Choose a GitHub repository --</option>
              {repos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} ({r.private ? 'private' : 'public'} • default: {r.defaultBranch})
                </option>
              ))}
            </select>

            {activeRepo && (
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                <span className={activeRepo.permissions.contents ? 'text-[#3FB950]' : 'text-[#F85149]'}>
                  {activeRepo.permissions.contents ? '✓ Contents push access' : '✗ Missing Contents write'}
                </span>
                <span className={activeRepo.permissions.pullRequests ? 'text-[#3FB950]' : 'text-[#D29922]'}>
                  {activeRepo.permissions.pullRequests ? '✓ Pull requests access' : '⚠ Check PR permissions'}
                </span>
                {!activeRepo.permissions.contents && (
                  <span className="text-[#D29922] inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Fine-grained PAT needs Contents + Pull Requests RW
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Project Display Name</label>
              <input
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Base Branch</label>
              <input
                type="text"
                required
                value={baseBranch}
                onChange={(e) => setBaseBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Conventions Prompt Hint</label>
            <input
              type="text"
              value={conventions}
              onChange={(e) => setConventions(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Install Command</label>
              <input
                type="text"
                value={installCmd}
                onChange={(e) => setInstallCmd(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Test Command</label>
              <input
                type="text"
                value={testCmd}
                onChange={(e) => setTestCmd(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Lint Command (optional)</label>
              <input
                type="text"
                value={lintCmd}
                onChange={(e) => setLintCmd(e.target.value)}
                placeholder="npm run lint"
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Build Command (optional)</label>
              <input
                type="text"
                value={buildCmd}
                onChange={(e) => setBuildCmd(e.target.value)}
                placeholder="npm run build"
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Autonomy</label>
              <select
                value={autonomy}
                onChange={(e) => setAutonomy(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
              >
                <option value="PR_ONLY">PR_ONLY</option>
                <option value="DRY_RUN">DRY_RUN</option>
                <option value="AUTO_MERGE_IF_GREEN">AUTO_MERGE_IF_GREEN</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Daily Cron</label>
              <input
                type="text"
                value={cron}
                onChange={(e) => setCron(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Max Files</label>
              <input
                type="number"
                value={maxFiles}
                onChange={(e) => setMaxFiles(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Max Lines</label>
              <input
                type="number"
                value={maxLines}
                onChange={(e) => setMaxLines(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2"
          >
            {saving ? 'Saving Project...' : 'Save & Open Task Board'} <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </Layout>
  );
}
