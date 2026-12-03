import React from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import {
  Bot,
  FolderGit2,
  ListTodo,
  PlaySquare,
  Settings,
  BarChart3,
  ShieldAlert,
  LogOut,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function Layout({ children, project = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#E6EDF3] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#30363D] bg-[#161B22]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 overflow-x-auto">
            <Link to="/app" className="flex items-center gap-2 font-semibold text-white shrink-0">
              <div className="w-8 h-8 rounded-lg bg-[#7C3AED] flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <span>AutoDev</span>
            </Link>

            <nav className="flex items-center gap-1 text-sm">
              <NavLink
                to="/app"
                end
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                    isActive ? 'bg-[#7C3AED]/20 text-white' : 'text-slate-400 hover:text-white'
                  }`
                }
              >
                <FolderGit2 className="w-4 h-4" /> Projects
              </NavLink>

              {id && (
                <>
                  <NavLink
                    to={`/app/projects/${id}/tasks`}
                    className={({ isActive }) =>
                      `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                        isActive ? 'bg-[#7C3AED]/20 text-white' : 'text-slate-400 hover:text-white'
                      }`
                    }
                  >
                    <ListTodo className="w-4 h-4" /> Tasks
                  </NavLink>
                  <NavLink
                    to={`/app/projects/${id}/runs`}
                    className={({ isActive }) =>
                      `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                        isActive ? 'bg-[#7C3AED]/20 text-white' : 'text-slate-400 hover:text-white'
                      }`
                    }
                  >
                    <PlaySquare className="w-4 h-4" /> Runs
                  </NavLink>
                  <NavLink
                    to={`/app/projects/${id}/analytics`}
                    className={({ isActive }) =>
                      `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                        isActive ? 'bg-[#7C3AED]/20 text-white' : 'text-slate-400 hover:text-white'
                      }`
                    }
                  >
                    <BarChart3 className="w-4 h-4" /> Analytics
                  </NavLink>
                  <NavLink
                    to={`/app/projects/${id}/settings`}
                    className={({ isActive }) =>
                      `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                        isActive ? 'bg-[#7C3AED]/20 text-white' : 'text-slate-400 hover:text-white'
                      }`
                    }
                  >
                    <Settings className="w-4 h-4" /> Settings
                  </NavLink>
                </>
              )}

              {user?.role === 'ADMIN' && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-md flex items-center gap-1.5 shrink-0 ${
                      isActive ? 'bg-[#F85149]/20 text-[#F85149]' : 'text-slate-400 hover:text-white'
                    }`
                  }
                >
                  <ShieldAlert className="w-4 h-4" /> Admin
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/app/projects/new"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Connect Repo
            </Link>
            <div className="text-right hidden md:block">
              <div className="text-xs font-medium text-white">{user?.name}</div>
              <div className="text-[11px] text-slate-400">
                {user?.role} {user?.githubLogin ? `• @${user.githubLogin}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-md border border-[#30363D] text-slate-400 hover:text-white hover:bg-[#21262D]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {project?.paused && (
        <div className="bg-[#F85149]/15 border-b border-[#F85149]/40 px-4 py-2 text-center text-xs text-[#FFA198]">
          Kill Switch Active — Project is paused ({project.pausedReason || 'No automated or manual runs will push'}).
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
