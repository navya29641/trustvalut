import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function NotFound() {
  const { user } = useAuth();
  const target = user ? '/dashboard' : '/login';

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-panel rounded-3xl p-8 border border-violet-500/25 text-center shadow-2xl">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-7 h-7 text-rose-400" />
        </div>
        <div className="text-xs font-semibold uppercase tracking-widest text-violet-400 mb-1">
          404 — Route Not Found
        </div>
        <h1 className="text-2xl font-bold text-white">Page Not Found</h1>
        <p className="text-sm text-slate-400 mt-2">
          The TrustVault resource you requested does not exist or cannot be accessed directly.
        </p>
        <Link
          to={target}
          className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{user ? 'Back to Dashboard' : 'Back to Sign In'}</span>
        </Link>
      </div>
    </div>
  );
}
