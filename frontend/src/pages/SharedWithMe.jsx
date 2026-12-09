import { useEffect, useMemo, useState } from 'react';
import { Eye, Download, Loader2, AlertCircle, Share2, Search, Clock } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import DocumentViewerModal from '../components/DocumentViewerModal';
import { formatBytes } from '../components/DocumentCard';
import { documentsApi, extractErrorMessage } from '../services/api';

export default function SharedWithMe() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingDoc, setViewingDoc] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data } = await documentsApi.sharedWithMe();
        if (active) setDocuments(data.documents || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to load shared documents'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.fileName.toLowerCase().includes(q) ||
        d.ownerName?.toLowerCase().includes(q) ||
        d.ownerEmail?.toLowerCase().includes(q)
    );
  }, [documents, searchQuery]);

  const handleDownload = async (doc) => {
    setError('');
    try {
      const res = await documentsApi.downloadBlob(doc.id);
      const url = URL.createObjectURL(new Blob([res.data], { type: doc.mimeType }));
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err, 'Download denied by server'));
    }
  };

  return (
    <AppLayout
      title="Shared With Me"
      subtitle="Access enforced server-side on every view and download request"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by document name or owner email..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="text-xs text-slate-400 hidden sm:block">
            {filteredDocuments.length} record{filteredDocuments.length === 1 ? '' : 's'}
          </div>
        </div>

        <section className="glass-panel rounded-2xl overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-violet-400" />
              <span className="text-sm">Loading shared documents...</span>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <Share2 className="w-10 h-10 text-slate-600 mb-3" />
              <h3 className="text-sm font-medium text-slate-300">
                {documents.length === 0 ? 'No documents shared with you' : 'No matching shared documents'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                When an owner grants you VIEW or DOWNLOAD access, it will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/50">
                    <th className="py-3.5 px-4 font-medium">Document Name</th>
                    <th className="py-3.5 px-4 font-medium">Owner</th>
                    <th className="py-3.5 px-4 font-medium">Permission</th>
                    <th className="py-3.5 px-4 font-medium">Date Shared</th>
                    <th className="py-3.5 px-4 font-medium">Access Status</th>
                    <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredDocuments.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-white max-w-xs truncate">{doc.fileName}</div>
                        <div className="text-[11px] text-slate-500">
                          .{doc.fileExtension?.toUpperCase()} • {formatBytes(doc.sizeBytes)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-slate-200">{doc.ownerName}</div>
                        <div className="text-[11px] text-slate-500">{doc.ownerEmail}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                            doc.permission === 'DOWNLOAD'
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                              : doc.permission === 'VIEW'
                              ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                              : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {doc.permission}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                        <div>{new Date(doc.sharedAt).toLocaleString()}</div>
                        {doc.expiresAt && doc.accessStatus !== 'REVOKED' && (
                          <div className="text-[10px] text-amber-300/90 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" />
                            {doc.accessStatus === 'EXPIRED'
                              ? `Expired ${new Date(doc.expiresAt).toLocaleString()}`
                              : `Expires ${new Date(doc.expiresAt).toLocaleString()}`}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            doc.accessStatus === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : doc.accessStatus === 'EXPIRED'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {doc.accessStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          {doc.canView ? (
                            <button
                              onClick={() => setViewingDoc(doc)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {doc.accessStatus === 'EXPIRED' ? 'Access expired' : 'Access revoked'}
                            </span>
                          )}

                          {doc.canDownload && (
                            <button
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-500/30 transition"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {viewingDoc && (
        <DocumentViewerModal
          document={viewingDoc}
          canDownload={viewingDoc.canDownload}
          onClose={() => setViewingDoc(null)}
        />
      )}
    </AppLayout>
  );
}
