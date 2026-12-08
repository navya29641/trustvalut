import { Menu, LockKeyhole } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ title, subtitle, onMenuClick }) {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 glass-panel border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl bg-slate-800/70 text-slate-300 hover:text-white border border-slate-700/70"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-semibold text-white tracking-tight">{title}</h1>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium">
            <LockKeyhole className="w-3.5 h-3.5" />
            <span>Session Verified</span>
          </div>
          {user && (
            <div className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-slate-900/70 border border-slate-700/60">
              <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white uppercase">
                {user.name?.slice(0, 2) || 'TV'}
              </div>
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-slate-100 leading-tight">{user.name}</div>
                <div className="text-[11px] text-slate-400 leading-tight">{user.email}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
