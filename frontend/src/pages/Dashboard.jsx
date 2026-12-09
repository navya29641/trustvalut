import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderLock,
  Share2,
  Inbox,
  Activity,
  FileUp,
  ArrowRight,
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

  const stats = data?.stats || { totalOwned: 0, totalSharedByMe: 0, totalSharedWithMe: 0 };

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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                <span className="text-xs font-medium text-slate-400">Shared By Me</span>
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-300">
                  <Share2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mt-3">{stats.totalSharedByMe}</div>
              <p className="text-xs text-slate-500 mt-3">Owned documents with active shares</p>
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
                  {data.recentSharingActivity.map((item) => (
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
                          item.revokedAt || item.permission === 'NO_ACCESS'
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            : item.permission === 'DOWNLOAD'
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {item.revokedAt || item.permission === 'NO_ACCESS' ? 'REVOKED' : item.permission}
                      </span>
                    </div>
                  ))}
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
                        <td className="py-2.5 text-slate-400">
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
