import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  ShieldCheck,
  GitPullRequest,
  Terminal,
  Cpu,
  Lock,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LandingPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('owner@demo.com');
  const [password, setPassword] = useState('Owner@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        navigate(u.role === 'ADMIN' ? '/admin' : '/app');
      } else {
        await register(name, email, password);
        navigate('/app');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail, demoPass) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#E6EDF3]">
      <header className="border-b border-[#30363D] bg-[#161B22]/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold text-lg text-white">
            <div className="w-9 h-9 rounded-lg bg-[#7C3AED] flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <span>AutoDev</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#C4B5FD] border border-[#7C3AED]/30">
              PS 08
            </span>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="px-4 py-2 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium inline-flex items-center gap-1.5"
            >
              Open Dashboard <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161B22] border border-[#30363D] text-xs text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-[#3FB950]" />
              Autonomous Daily AI Code Push System
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              Your backlog ships itself — one <span className="text-[#7C3AED]">tested PR</span> at a time.
            </h1>
            <p className="text-slate-400 text-base sm:text-lg max-w-2xl">
              Define tasks in <code className="text-slate-200 bg-[#161B22] px-1.5 py-0.5 rounded">tasks.json</code>.
              AutoDev picks the highest-priority eligible task, builds token-budgeted context, generates a structured
              JSON patch, verifies it in an isolated workspace, and opens a reviewed GitHub Pull Request.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                icon: Cpu,
                title: '8-Step Agent Pipeline',
                desc: 'PICK -> CONTEXT -> GENERATE -> APPLY -> VERIFY -> RETRY (max 2) -> PUSH -> PR.',
              },
              {
                icon: ShieldCheck,
                title: 'Safe by Default',
                desc: 'PR_ONLY default, path-traversal jail, file/line caps, secret scanner, and kill switch.',
              },
              {
                icon: Lock,
                title: 'Isolated Execution',
                desc: 'Clean-env child process with hard timeouts; server secrets never enter the workspace.',
              },
              {
                icon: GitPullRequest,
                title: 'Real GitHub PRs',
                desc: 'Dedicated autodev/<taskId> branches, Co-authored-by attribution, and PR webhook sync.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-[#161B22] border border-[#30363D] rounded-lg p-4 space-y-2"
              >
                <item.icon className="w-5 h-5 text-[#7C3AED]" />
                <h3 className="font-semibold text-white text-sm">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="bg-[#161B22] border border-[#30363D] rounded-lg p-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sample Automated PR Flow
            </div>
            <div className="font-mono text-xs text-slate-300 space-y-1">
              <div className="flex items-center gap-2 text-[#3FB950]">
                <CheckCircle2 className="w-3.5 h-3.5" /> feat(T-002): GET /pandits with filters — PR #15 opened
              </div>
              <div className="text-slate-400">
                +3 files (+72/-4) • Retries: 1 • Cost: ₹4.25 • Checks: npm ci ✓ lint ✓ test ✓
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-6 space-y-5 shadow-xl">
            <div className="flex border-b border-[#30363D]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 pb-3 text-sm font-medium border-b-2 ${
                  mode === 'login'
                    ? 'border-[#7C3AED] text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 pb-3 text-sm font-medium border-b-2 ${
                  mode === 'register'
                    ? 'border-[#7C3AED] text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-md bg-[#F85149]/15 border border-[#F85149]/40 text-xs text-[#FFA198]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Divya Sharma"
                    className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#0D1117] border border-[#30363D] text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium"
              >
                {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In to Console' : 'Create Account'}
              </button>
            </form>

            <div className="pt-3 border-t border-[#30363D] space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Seeded Demo Accounts (click to fill)
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => quickFill('owner@demo.com', 'Owner@123')}
                  className="px-2 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-[#7C3AED] text-slate-300"
                >
                  Owner
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('reviewer@demo.com', 'Reviewer@123')}
                  className="px-2 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-[#7C3AED] text-slate-300"
                >
                  Reviewer
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('admin@demo.com', 'Admin@123')}
                  className="px-2 py-1.5 rounded bg-[#0D1117] border border-[#30363D] hover:border-[#F85149] text-slate-300"
                >
                  Admin
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
