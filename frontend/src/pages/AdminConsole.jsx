import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Users,
  FolderLock,
  Share2,
  ScrollText,
  HardDrive,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { auditApi, extractErrorMessage } from '../services/api';
import { formatBytes } from '../components/DocumentCard';

export default function AdminConsole() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role !== 'ADMIN') {
      setLoading(false);
      return;
    }

    let active = true;
    auditApi
      .adminOverview()
      .then((res) => {
        if (active) setOverview(res.data);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Failed to load admin overview'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.role]);

  return (
    <AppLayout
      title="Admin Security Console"
      subtitle="System-wide telemetry, security denials, and hash-chain verification"
    >
      {user?.role !== 'ADMIN' ? (
        <div className="glass-panel rounded-2xl p-8 border border-rose-500/30 text-center max-w-lg mx-auto my-8 space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-white">Administrator Privileges Required</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Your account role is <span className="font-mono text-slate-200">{user?.role}</span>. Only
            promoted <span className="font-mono text-amber-300">ADMIN</span> accounts can access
            system-wide telemetry. You retain full owner control over your own documents and audit logs.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition"
          >
            Back to Dashboard <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : loading ? (
        <Loading message="Loading system-wide security telemetry..." />
      ) : error ? (
        <ErrorMessage message={error} />
      ) : (
        <div className="space-y-6">
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
              overview?.verification?.valid
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-3">
              {overview?.verification?.valid ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              )}
              <div className="text-xs">
                <div className="font-semibold text-sm">
                  Global Audit Chain:{' '}
                  {overview?.verification?.valid
                    ? `Intact (${overview.verification.verifiedEntries}/${overview.verification.totalEntries} entries)`
                    : 'Tampering Detected'}
                </div>
                {overview?.verification?.headHash && (
                  <div className="font-mono text-[11px] opacity-80 break-all mt-0.5">
                    Head: {overview.verification.headHash}
                  </div>
                )}
              </div>
            </div>

            <Link
              to="/audit-logs"
              className="px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-100 border border-slate-700 text-xs font-medium shrink-0 transition"
            >
              Inspect Full Trail
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Users</span>
                <Users className="w-4 h-4 text-violet-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-2">{overview?.stats.totalUsers}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Documents</span>
                <FolderLock className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-2">{overview?.stats.totalDocuments}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Storage</span>
                <HardDrive className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-2">
                {formatBytes(overview?.stats.totalStorageBytes)}
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Active Shares</span>
                <Share2 className="w-4 h-4 text-sky-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-2">
                {overview?.stats.totalActiveShares}
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Denied / Failed</span>
                <AlertTriangle className="w-4 h-4 text-amber-300" />
              </div>
              <div className="text-2xl font-bold text-white mt-2">
                {overview?.stats.deniedEventsCount}
              </div>
            </div>
          </div>

          <section className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ScrollText className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-white">Recent Denied & Failed Security Events</h2>
              </div>
              <span className="text-xs text-slate-400">
                Total audit records: {overview?.stats.totalAuditEntries}
              </span>
            </div>

            {overview?.recentDeniedEvents?.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No denied or failed security events recorded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-2.5 pr-4 font-medium">Action</th>
                      <th className="py-2.5 pr-4 font-medium">Actor</th>
                      <th className="py-2.5 pr-4 font-medium">Document</th>
                      <th className="py-2.5 pr-4 font-medium">Reason</th>
                      <th className="py-2.5 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {overview.recentDeniedEvents.map((ev) => (
                      <tr key={ev.id} className="text-slate-300">
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-amber-300">
                          {ev.action}
                        </td>
                        <td className="py-2.5 pr-4">{ev.actorEmail || '—'}</td>
                        <td className="py-2.5 pr-4 max-w-[180px] truncate">{ev.documentName || '—'}</td>
                        <td className="py-2.5 pr-4 text-slate-400 max-w-xs truncate">
                          {ev.reason || ev.status}
                        </td>
                        <td className="py-2.5 text-slate-400 whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}
