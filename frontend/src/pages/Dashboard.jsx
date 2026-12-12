import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderLock,
  Share2,
  Inbox,
  Activity,
  FileUp,
  ArrowRight,
  HardDrive,
  ShieldCheck,
  UploadCloud,
  PieChart,
} from 'lucide-react';
import AppLayout from '../components/AppLayout';
import Loading from '../components/Loading';
import ErrorMessage from '../components/ErrorMessage';
import { documentsApi, extractErrorMessage } from '../services/api';
import { formatBytes } from '../components/DocumentCard';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await documentsApi.dashboard();
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to load dashboard telemetry'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const stats = data?.stats || {
    totalOwned: 0,
    totalStorageBytes: 0,
    totalSharedByMe: 0,
    totalSharedWithMe: 0,
  };

  return (
    <AppLayout
      title="Security Dashboard"
      subtitle="Live vault metrics, sharing telemetry, and cryptographic activity"
    >
      {loading ? (
        <Loading message="Loading real-time vault metrics..." />
      ) : error ? (
        <ErrorMessage message={error} />
      ) : (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-5 border border-violet-500/25 flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden">
            <div className="absolute -right-12 -top-12 w-48 h-48 bg-violet-600/15 rounded-full blur-2xl pointer-events-none" />
            <div className="flex items-start sm:items-center gap-3.5 relative">
              <div className="h-11 w-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  Zero-Trust Enforcement Active
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every document is private by default, row-locked on access, and linked to an append-only SHA-256 audit chain.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 relative shrink-0">
              <Link
                to="/documents"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-glow transition"
              >
                <UploadCloud className="w-4 h-4" />
                Upload Document
              </Link>
              <Link
                to="/audit-logs"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-200 text-xs font-medium transition"
              >
                <ShieldCheck className="w-4 h-4 text-violet-300" />
                Verify Chain
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Documents Owned</span>
                <div className="p-2 rounded-xl bg-violet-500/15 text-violet-300">
                  <FolderLock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mt-3">{stats.totalOwned}</div>
              <Link
                to="/documents"
                className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 mt-3"
              >
                Manage vault <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Vault Storage Used</span>
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-300">
                  <HardDrive className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mt-3">
                {formatBytes(stats.totalStorageBytes)}
              </div>
              <div className="text-xs text-slate-400 mt-3">Private encrypted blob storage</div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Shared By Me</span>
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-300">
                  <Share2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mt-3">{stats.totalSharedByMe}</div>
              <div className="text-xs text-slate-400 mt-3">Active recipient permissions</div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Shared With Me</span>
                <div className="p-2 rounded-xl bg-sky-500/15 text-sky-300">
                  <Inbox className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mt-3">{stats.totalSharedWithMe}</div>
              <Link
                to="/shared-with-me"
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 mt-3"
              >
                View shared files <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          <section className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-white">Vault Posture & Activity Breakdown</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(() => {
                const total = Math.max(stats.totalOwned, 1);
                const sharedOwned = Math.min(stats.totalSharedByMe, stats.totalOwned);
                const privateOwned = Math.max(stats.totalOwned - sharedOwned, 0);
                const privatePct = stats.totalOwned === 0 ? 0 : Math.round((privateOwned / total) * 100);
                const sharedPct = stats.totalOwned === 0 ? 0 : 100 - privatePct;

                const events = data.recentActivity || [];
                const okCount = events.filter((e) => e.status === 'SUCCESS').length;
                const deniedCount = events.filter((e) => e.status === 'DENIED').length;
                const failCount = events.filter((e) => e.status === 'FAILED').length;
                const evTotal = Math.max(events.length, 1);

                return (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">Document Privacy Split</span>
                        <span className="text-slate-400">
                          {privateOwned} private • {sharedOwned} shared
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden flex">
                        <div
                          style={{ width: `${privatePct}%` }}
                          className="bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                          title={`Private: ${privateOwned}`}
                        />
                        <div
                          style={{ width: `${sharedPct}%` }}
                          className="bg-gradient-to-r from-violet-500 to-indigo-500 transition-all"
                          title={`Shared: ${sharedOwned}`}
                        />
                      </div>
                      <div className="flex items-center gap-4 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                          Strictly Private ({privatePct}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-violet-400" />
                          Actively Shared ({sharedPct}%)
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">Recent Event Outcomes</span>
                        <span className="text-slate-400">{events.length} recent events</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden flex">
                        <div
                          style={{ width: `${Math.round((okCount / evTotal) * 100)}%` }}
                          className="bg-emerald-500 transition-all"
                        />
                        <div
                          style={{ width: `${Math.round((deniedCount / evTotal) * 100)}%` }}
                          className="bg-amber-400 transition-all"
                        />
                        <div
                          style={{ width: `${Math.round((failCount / evTotal) * 100)}%` }}
                          className="bg-rose-500 transition-all"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          Authorized ({okCount})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          Blocked / Denied ({deniedCount})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-rose-500" />
                          Failed ({failCount})
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-violet-400" />
                  <h2 className="text-sm font-semibold text-white">Recent Uploads</h2>
                </div>
                <Link to="/documents" className="text-xs text-violet-400 hover:text-violet-300">
                  Upload / View all
                </Link>
              </div>
              {data.recentUploads.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No documents uploaded yet. Upload your first encrypted file in My Documents.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.recentUploads.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{doc.fileName}</div>
                        <div className="text-[11px] text-slate-400">
                          .{doc.fileExtension?.toUpperCase()} • {formatBytes(doc.sizeBytes)}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-semibold text-white">Recent Sharing Activity</h2>
                </div>
              </div>
              {data.recentSharingActivity.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No sharing activity yet. All uploaded documents default to private.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.recentSharingActivity.map((item) => {
                    const isRevoked = Boolean(item.revokedAt || item.permission === 'NO_ACCESS');
                    const isExpired = Boolean(
                      !isRevoked && item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now()
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{item.fileName}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            Recipient: {item.recipientEmail}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
                            isRevoked
                              ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                              : isExpired
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                              : item.permission === 'DOWNLOAD'
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                              : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                          }`}
                        >
                          {isRevoked ? 'REVOKED' : isExpired ? 'EXPIRED' : item.permission}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-white">Recent Security Activity</h2>
              </div>
              <Link to="/audit-logs" className="text-xs text-violet-400 hover:text-violet-300">
                Open Audit Logs
              </Link>
            </div>
            {data.recentActivity.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No recent security events.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-2 pr-4 font-medium">Action</th>
                      <th className="py-2 pr-4 font-medium">Actor</th>
                      <th className="py-2 pr-4 font-medium">Document</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.recentActivity.map((ev) => (
                      <tr key={ev.id} className="text-slate-300">
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-violet-300">
                          {ev.action}
                        </td>
                        <td className="py-2.5 pr-4">{ev.actorEmail || '—'}</td>
                        <td className="py-2.5 pr-4">{ev.documentName || '—'}</td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              ev.status === 'SUCCESS'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : ev.status === 'DENIED'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {ev.status}
                          </span>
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
