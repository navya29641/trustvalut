import { Eye, Download, Share2, Trash2, FileText, Lock, Users, ShieldCheck } from 'lucide-react';

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export default function DocumentCard({
  document,
  isOwner = true,
  verifiedResult = null,
  onView,
  onDownload,
  onShare,
  onVerify,
  onDelete,
}) {
  const activeShares = document.activeShareCount || 0;

  return (
    <div className="glass-card rounded-2xl p-4 hover:border-violet-500/40 transition-all duration-200 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{document.fileName}</h3>
            <p className="text-xs text-slate-400">
              .{document.fileExtension?.toUpperCase()} • {formatBytes(document.sizeBytes)}
            </p>
          </div>
        </div>

        {isOwner ? (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
              activeShares > 0
                ? 'bg-violet-500/15 text-violet-200 border-violet-500/30'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {activeShares > 0 ? <Users className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {activeShares > 0 ? `Shared (${activeShares})` : 'Private'}
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
            {document.permission}
          </span>
        )}
      </div>

      <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
        <span>Uploaded {new Date(document.createdAt).toLocaleDateString()}</span>
        {verifiedResult ? (
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              verifiedResult.valid ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {verifiedResult.valid ? 'SHA-256 Verified' : 'Checksum Mismatch'}
          </span>
        ) : (
          document.sha256Checksum && (
            <span className="font-mono text-slate-500">
              SHA256: {document.sha256Checksum.slice(0, 10)}…
            </span>
          )
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
        {onView && (
          <button
            onClick={() => onView(document)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
          >
            <Eye className="w-3.5 h-3.5" />
            View
          </button>
        )}
        {onDownload && (
          <button
            onClick={() => onDownload(document)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
        )}
        {isOwner && onShare && (
          <button
            onClick={() => onShare(document)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-500/30 text-xs font-medium transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
        )}
        {isOwner && onVerify && (
          <button
            onClick={() => onVerify(document)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Verify
          </button>
        )}
        {isOwner && onDelete && (
          <button
            onClick={() => onDelete(document)}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-xs font-medium transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        )}
      </div>
    </div>
  );
}
