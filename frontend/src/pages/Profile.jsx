import { useNavigate } from 'react-router-dom';
import { UserCircle2, ShieldCheck, Mail, KeyRound, LogOut } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppLayout title="Profile & Session" subtitle="Verified identity and zero-trust session controls">
      <div className="max-w-2xl space-y-6">
        <div className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xl font-bold text-white shadow-glow uppercase">
              {user?.name?.slice(0, 2) || 'TV'}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">{user?.name}</h2>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Mail className="w-3.5 h-3.5" />
                {user?.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
              <div className="text-slate-400 mb-1 flex items-center gap-1.5">
                <UserCircle2 className="w-3.5 h-3.5" /> Account ID
              </div>
              <div className="font-mono text-slate-200 break-all">{user?.id}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
              <div className="text-slate-400 mb-1 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Role & Authentication
              </div>
              <div className="text-slate-200 font-medium">
                {user?.role} • Server-Side Session + CSRF
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-200 space-y-1">
              <div className="font-semibold">Zero-Trust Session Active</div>
              <p className="text-emerald-300/80">
                Your identity is validated against PostgreSQL on every API call via HTTP-only cookies.
                Permissions are never cached in browser storage.
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition"
            >
              <LogOut className="w-4 h-4" />
              Terminate Session & Logout
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
