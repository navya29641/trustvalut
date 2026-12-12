import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserCircle2,
  ShieldCheck,
  Mail,
  KeyRound,
  LogOut,
  Monitor,
  Loader2,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '../components/AppLayout';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { authApi, extractErrorMessage } from '../services/api';

function summarizeUserAgent(ua) {
  if (!ua) return 'Unknown Browser / Client';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
    ? 'Chrome'
    : ua.includes('Firefox/')
    ? 'Firefox'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'Client';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
    ? 'macOS'
    : ua.includes('Linux')
    ? 'Linux'
    : ua.includes('Android')
    ? 'Android'
    : ua.includes('iPhone')
    ? 'iOS'
    : 'Device';
  return `${browser} on ${os}`;
}

export default function Profile() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const { data } = await authApi.sessions();
      setSessions(data.sessions || []);
    } catch (err) {
      setFeedback({ type: 'error', message: extractErrorMessage(err, 'Failed to load sessions') });
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleRevokeOne = async (sessionId) => {
    setBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      await authApi.revokeSession(sessionId);
      setFeedback({ type: 'success', message: 'Device session revoked.' });
      toast.success('Device session revoked.');
      await loadSessions();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to revoke session');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      const { data } = await authApi.revokeOtherSessions();
      const msg =
        data.revokedCount > 0
          ? `Signed out ${data.revokedCount} other session(s).`
          : 'No other active sessions found.';
      setFeedback({ type: 'success', message: msg });
      toast.success(msg);
      await loadSessions();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to revoke sessions');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <AppLayout title="Profile & Session" subtitle="Verified identity and zero-trust session controls">
      <div className="max-w-3xl space-y-6">
        <div className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xl font-bold text-white shadow-glow uppercase shrink-0">
                {user?.name?.slice(0, 2) || 'TV'}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-white truncate">{user?.name}</h2>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  {user?.email}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Terminate Current Session
            </button>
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
        </div>

        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300">
                <Monitor className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Active Devices & Sessions</h3>
                <p className="text-xs text-slate-400">
                  Revoke any unrecognized browser session immediately
                </p>
              </div>
            </div>

            {otherSessionsCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRevokeOthers}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition disabled:opacity-50"
              >
                Sign Out All Other Devices ({otherSessionsCount})
              </button>
            )}
          </div>

          {feedback.message && (
            <div
              className={`flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-medium border ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {loadingSessions ? (
            <div className="flex items-center gap-2 text-xs text-slate-400 py-6">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
              Loading active sessions...
            </div>
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900/70 border border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-white">
                        {summarizeUserAgent(s.userAgent)}
                      </span>
                      {s.isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Current Session
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      IP: {s.ipAddress || 'unknown'} • Last active{' '}
                      {new Date(s.lastSeenAt).toLocaleString()}
                    </div>
                  </div>

                  {!s.isCurrent && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRevokeOne(s.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-medium transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
