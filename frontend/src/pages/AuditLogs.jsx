import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Filter,
  CheckCircle2,
  XCircle,
  ScrollText,
  Download,
} from 'lucide-react';
import AppLayout from '../components/AppLayout';
import { useToast } from '../context/ToastContext';
import { auditApi, documentsApi, extractErrorMessage } from '../services/api';

const ACTION_OPTIONS = [
  '',
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'REGISTER',
  'UPLOAD',
  'SHARE',
  'REVOKE',
  'VIEW',
  'DOWNLOAD',
  'DELETE_DOCUMENT',
  'ACCESS_DENIED',
];

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [ownedDocs, setOwnedDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState(null);
  const [error, setError] = useState('');
  const toast = useToast();

  const [filters, setFilters] = useState({
    action: '',
    documentId: '',
    from: '',
    to: '',
  });

  const loadLogs = async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (activeFilters.action) params.action = activeFilters.action;
      if (activeFilters.documentId) params.documentId = activeFilters.documentId;
      if (activeFilters.from) params.from = activeFilters.from;
      if (activeFilters.to) params.to = activeFilters.to;

      const { data } = await auditApi.list(params);
      setLogs(data.logs || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch audit logs'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    documentsApi
      .owned()
      .then((res) => setOwnedDocs(res.data.documents || []))
      .catch(() => {});
  }, []);

  const handleVerifyChain = async () => {
    setVerifying(true);
    setError('');
    try {
      const { data } = await auditApi.verify();
      setVerification(data.verification);
      if (data.verification?.valid) {
        toast.success(`Hash chain verified (${data.verification.verifiedEntries} entries intact).`);
      } else {
        toast.error('Audit hash chain tampering detected!');
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to verify hash chain');
      setError(msg);
      toast.error(msg);
    } finally {
      setVerifying(false);
    }
  };

  const handleApplyFilters = (e) => {
    e.preventDefault();
    loadLogs(filters);
  };

  const handleResetFilters = () => {
    const empty = { action: '', documentId: '', from: '', to: '' };
    setFilters(empty);
    loadLogs(empty);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      filters,
      chainVerification: verification,
      totalRecords: logs.length,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trustvault-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.info(`Exported ${logs.length} audit log record(s) to JSON.`);
  };

  return (
    <AppLayout
      title="Audit Logs"
      subtitle="Append-only SHA-256 hash-chained audit trail scoped to documents you own"
    >
      <div className="space-y-6">
        <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Cryptographic Chain Verification</h2>
              <p className="text-xs text-slate-400">
                Recomputes every SHA-256 link from genesis to head to detect tampering or deletion
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              disabled={logs.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
            <button
              onClick={handleVerifyChain}
              disabled={verifying}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-glow transition disabled:opacity-50"
            >
              {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              {verifying ? 'Verifying Chain...' : 'Verify Hash Chain'}
            </button>
          </div>
        </div>

        {verification && (
          <div
            className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
              verification.valid
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            {verification.valid ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-semibold text-sm">
                {verification.valid
                  ? `Hash Chain Verified (${verification.verifiedEntries}/${verification.totalEntries} records intact)`
                  : `Tampering Detected at Sequence #${verification.brokenAtSeq}`}
              </div>
              {verification.valid ? (
                <div className="font-mono text-[11px] text-emerald-300/80 break-all">
                  Head Hash: {verification.headHash}
                </div>
              ) : (
                <div className="text-rose-300">{verification.reason}</div>
              )}
            </div>
          </div>
        )}

        <form
          onSubmit={handleApplyFilters}
          className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">Action</label>
            <select
              value={filters.action}
              onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500"
            >
              <option value="">All Actions</option>
              {ACTION_OPTIONS.filter(Boolean).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">Owned Document</label>
            <select
              value={filters.documentId}
              onChange={(e) => setFilters((f) => ({ ...f, documentId: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500"
            >
              <option value="">All Owned Documents</option>
              {ownedDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fileName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition"
            >
              <Filter className="w-3.5 h-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
            >
              Reset
            </button>
          </div>
        </form>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        <section className="glass-panel rounded-2xl overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-violet-400" />
              <span className="text-sm">Loading audit records...</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <ScrollText className="w-10 h-10 text-slate-600 mb-3" />
              <h3 className="text-sm font-medium text-slate-300">No matching audit entries</h3>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing filters or performing document actions.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/50">
                    <th className="py-3.5 px-4 font-medium">Actor</th>
                    <th className="py-3.5 px-4 font-medium">Action</th>
                    <th className="py-3.5 px-4 font-medium">Document</th>
                    <th className="py-3.5 px-4 font-medium">Timestamp</th>
                    <th className="py-3.5 px-4 font-medium">Event Status</th>
                    <th className="py-3.5 px-4 font-medium">Hash Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4">
                        <div className="text-slate-200">{log.actorName || 'Anonymous / Unknown'}</div>
                        <div className="text-[11px] text-slate-500">{log.actorEmail || '—'}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-violet-300">{log.action}</td>
                      <td className="py-3 px-4 text-slate-300 max-w-[200px] truncate">
                        {log.documentName || (log.documentId ? log.documentId.slice(0, 8) + '…' : '—')}
                      </td>
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : log.status === 'DENIED'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {log.hashValid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300 text-[11px] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Valid ({log.currentHash.slice(0, 8)}…)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-300 text-[11px] font-medium">
                            <XCircle className="w-3.5 h-3.5" />
                            Tampered
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
