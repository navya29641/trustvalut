import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderLock,
  Share2,
  ScrollText,
  UserCircle2,
  ShieldAlert,
  LogOut,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const baseNavItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'My Documents', icon: FolderLock },
  { to: '/shared-with-me', label: 'Shared With Me', icon: Share2 },
  { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText },
  { to: '/profile', label: 'Profile', icon: UserCircle2 },
];

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const navItems =
    user?.role === 'ADMIN'
      ? [...baseNavItems, { to: '/admin', label: 'Admin Console', icon: ShieldAlert }]
      : baseNavItems;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const content = (
    <div className="flex flex-col h-full w-64 glass-panel border-r border-slate-800/80 px-4 py-6">
      <div className="flex items-center justify-between px-2 mb-8">
        <Link to="/" onClick={onClose} className="flex items-center gap-3 group">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-glow">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold tracking-wider text-white text-sm group-hover:text-violet-200 transition">
              TRUSTVAULT
            </div>
            <div className="text-[11px] text-violet-300/80 font-medium">Zero-Trust Vault</div>
          </div>
        </Link>
        <button
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-r from-violet-600/30 to-indigo-600/20 text-white border border-violet-500/40 shadow-glow'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="pt-4 border-t border-slate-800/80 space-y-2">
        {user && (
          <div className="px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Account Role</span>
            <span
              className={`font-semibold uppercase tracking-wider ${
                user.role === 'ADMIN' ? 'text-amber-300' : 'text-violet-300'
              }`}
            >
              {user.role === 'ADMIN' ? 'ADMIN' : 'OWNER'}
            </span>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/25 transition-all duration-200"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{content}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <div className="relative z-10">{content}</div>
        </div>
      )}
    </>
  );
}
