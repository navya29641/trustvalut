import { useEffect, useState } from 'react';
import { X, Search, UserPlus, ShieldAlert, Loader2, CheckCircle2, Trash2, Clock } from 'lucide-react';
import { sharesApi, usersApi, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';

const EXPIRATION_OPTIONS = [
  { label: 'Never expires (until revoked)', value: '' },
  { label: '1 hour', value: '1' },
  { label: '24 hours', value: '24' },
  { label: '7 days', value: '168' },
  { label: '30 days', value: '720' },
];

export default function PermissionModal({ document, onClose, onUpdated }) {
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permission, setPermission] = useState('VIEW');
  const [expiresInHours, setExpiresInHours] = useState('');
  const [shares, setShares] = useState([]);
  const [loadingShares, setLoadingShares] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const toast = useToast();

  const loadShares = async () => {
    setLoadingShares(true);
    try {
      const { data } = await sharesApi.list(document.id);
      setShares(data.shares || []);
    } catch (err) {
      setFeedback({ type: 'error', message: extractErrorMessage(err, 'Failed to load shares') });
    } finally {
      setLoadingShares(false);
    }
  };

  useEffect(() => {
    if (document) {
      loadShares();
    }
  }, [document]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await usersApi.search(trimmed);
        setSearchResults(data.users || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  const handleShare = async (e) => {
    e.preventDefault();
    const targetEmail = selectedUser?.email || query.trim();
    if (!targetEmail) {
      setFeedback({ type: 'error', message: 'Select or enter a registered user email' });
      return;
    }

    setSubmitting(true);
    setFeedback({ type: '', message: '' });

    try {
      await sharesApi.share(document.id, {
        email: targetEmail,
        permission,
        expiresInHours: permission !== 'NO_ACCESS' && expiresInHours ? Number(expiresInHours) : null,
      });
      const msg = `Updated access for ${targetEmail} to ${permission}${
        permission !== 'NO_ACCESS' && expiresInHours ? ` (${expiresInHours}h)` : ''
      }`;
      setFeedback({ type: 'success', message: msg });
      toast.success(msg);
      setQuery('');
      setSelectedUser(null);
      setSearchResults([]);
      setExpiresInHours('');
      await loadShares();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to share document');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (userId, email) => {
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      await sharesApi.revoke(document.id, userId);
      const msg = `Access immediately revoked for ${email}`;
      setFeedback({ type: 'success', message: msg });
      toast.success(msg);
      await loadShares();
      onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to revoke access');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!document) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="glass-panel rounded-2xl w-full max-w-xl border border-violet-500/30 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80">
          <div>
            <h3 className="text-base font-semibold text-white">Manage Document Access</h3>
            <p className="text-xs text-slate-400 truncate max-w-sm mt-0.5">{document.fileName}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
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
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <form onSubmit={handleShare} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Find Registered User by Email
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={selectedUser ? `${selectedUser.name} (${selectedUser.email})` : query}
                  onChange={(e) => {
                    setSelectedUser(null);
                    setQuery(e.target.value);
                  }}
                  placeholder="Type recipient email (min 2 chars)..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                />
                {searching && <Loader2 className="w-4 h-4 animate-spin text-violet-400 absolute right-3.5 top-3" />}
              </div>

              {searchResults.length > 0 && !selectedUser && (
                <div className="mt-1.5 rounded-xl bg-slate-900 border border-slate-700/80 divide-y divide-slate-800 overflow-hidden">
                  {searchResults.map((u) => (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => {
                        setSelectedUser(u);
                        setQuery(u.email);
                        setSearchResults([]);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-violet-600/20 transition flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-medium text-white">{u.name}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </div>
                      <span className="text-[11px] text-violet-300">Select</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Permission Level
                </label>
                <select
                  value={permission}
                  onChange={(e) => setPermission(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500"
                >
                  <option value="VIEW">VIEW — View only (download blocked)</option>
                  <option value="DOWNLOAD">DOWNLOAD — View and download</option>
                  <option value="NO_ACCESS">NO ACCESS — Deny / revoke access</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Access Duration
                </label>
                <select
                  value={expiresInHours}
                  disabled={permission === 'NO_ACCESS'}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-violet-500 disabled:opacity-50"
                >
                  {EXPIRATION_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-medium shadow-glow transition disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                Apply Access
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-slate-800/80">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Recipient Permissions ({shares.length})
            </h4>

            {loadingShares ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
                <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                Loading sharing records...
              </div>
            ) : shares.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                This document is strictly private. No users have been granted access.
              </p>
            ) : (
              <div className="space-y-2">
                {shares.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{s.userName}</div>
                      <div className="text-[11px] text-slate-400 truncate">{s.userEmail}</div>
                      {s.expiresAt && s.status !== 'REVOKED' && (
                        <div className="text-[10px] text-amber-300/90 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {s.status === 'EXPIRED'
                            ? `Expired ${new Date(s.expiresAt).toLocaleString()}`
                            : `Expires ${new Date(s.expiresAt).toLocaleString()}`}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                          s.status === 'REVOKED'
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            : s.status === 'EXPIRED'
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            : s.permission === 'DOWNLOAD'
                            ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {s.status === 'REVOKED'
                          ? 'REVOKED'
                          : s.status === 'EXPIRED'
                          ? 'EXPIRED'
                          : s.permission}
                      </span>

                      {s.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(s.userId, s.userEmail)}
                          disabled={submitting}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
