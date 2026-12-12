import { useEffect, useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  Download,
  Share2,
  Trash2,
  Lock,
  Users,
  FolderOpen,
  Search,
  LayoutGrid,
  List,
  ShieldCheck,
} from 'lucide-react';
import AppLayout from '../components/AppLayout';
import DocumentCard, { formatBytes } from '../components/DocumentCard';
import DocumentViewerModal from '../components/DocumentViewerModal';
import PermissionModal from '../components/PermissionModal';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../context/ToastContext';
import { documentsApi, extractErrorMessage } from '../services/api';

export default function MyDocuments() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [viewingDoc, setViewingDoc] = useState(null);
  const [sharingDoc, setSharingDoc] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('table');
  const [verifiedMap, setVerifiedMap] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef(null);
  const toast = useToast();

  const loadDocuments = async () => {
    setLoading(true);
    try {
      const { data } = await documentsApi.owned();
      setDocuments(data.documents || []);
    } catch (err) {
      setFeedback({ type: 'error', message: extractErrorMessage(err, 'Failed to load documents') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesQuery =
        !q ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.fileExtension?.toLowerCase().includes(q);
      const isShared = (doc.activeShareCount || 0) > 0;
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'SHARED' && isShared) ||
        (statusFilter === 'PRIVATE' && !isShared);
      return matchesQuery && matchesStatus;
    });
  }, [documents, searchQuery, statusFilter]);

  const handleFileSelected = async (file) => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setFeedback({ type: '', message: '' });

    try {
      await documentsApi.upload(file, (evt) => {
        if (evt.total) {
          setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });
      const msg = `"${file.name}" uploaded to private storage and marked private by default.`;
      setFeedback({ type: 'success', message: msg });
      toast.success(msg);
      await loadDocuments();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Upload failed');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (doc) => {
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
      setFeedback({ type: 'error', message: extractErrorMessage(err, 'Download failed') });
    }
  };

  const handleVerifyIntegrity = async (doc) => {
    setFeedback({ type: '', message: '' });
    try {
      const { data } = await documentsApi.verifyIntegrity(doc.id);
      const v = data.verification;
      setVerifiedMap((prev) => ({ ...prev, [doc.id]: v }));
      const msg = v.valid
        ? `SHA-256 verified for "${doc.fileName}" (${v.computedChecksum.slice(0, 12)}…)`
        : `Integrity mismatch detected for "${doc.fileName}"!`;
      setFeedback({ type: v.valid ? 'success' : 'error', message: msg });
      if (v.valid) toast.success(msg);
      else toast.error(msg);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Integrity check failed');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    }
  };

  const handleDeleteRequest = (doc) => {
    setDeleteTarget(doc);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback({ type: '', message: '' });
    try {
      await documentsApi.delete(deleteTarget.id);
      const msg = `"${deleteTarget.fileName}" deleted.`;
      setFeedback({ type: 'success', message: msg });
      toast.success(msg);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Delete failed');
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="My Documents"
      subtitle="Private-by-default encrypted storage controlled solely by you"
    >
      <div className="space-y-6">
        {feedback.message && (
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-medium border ${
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

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (!uploading && e.dataTransfer.files?.[0]) {
              handleFileSelected(e.dataTransfer.files[0]);
            }
          }}
          className={`glass-panel rounded-2xl p-6 border border-dashed transition ${
            dragActive ? 'border-violet-400 bg-violet-500/10' : 'border-violet-500/35'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300 shrink-0">
                {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <UploadCloud className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Upload Confidential Document</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Drag & drop or choose a file • Max 10 MB • PDF, PNG, JPG, WEBP, TXT, CSV, JSON, DOCX, XLSX
                </p>
                {uploading && (
                  <p className="text-xs text-violet-300 mt-1">Uploading & validating... {uploadProgress}%</p>
                )}
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.json,.docx,.xlsx"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-glow transition disabled:opacity-50"
              >
                {uploading ? 'Uploading...' : 'Select File to Upload'}
              </button>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by name or type..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {['ALL', 'PRIVATE', 'SHARED'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                  statusFilter === status
                    ? 'bg-violet-600/25 text-white border-violet-500/40'
                    : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {status === 'ALL' ? 'All' : status === 'PRIVATE' ? 'Private' : 'Shared'}
              </button>
            ))}

            <div className="flex items-center rounded-xl bg-slate-900/80 border border-slate-800 p-0.5 ml-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'table' ? 'bg-violet-600/30 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
                aria-label="Table view"
                title="Table view"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'grid' ? 'bg-violet-600/30 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
                aria-label="Grid view"
                title="Grid view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <section className="glass-panel rounded-2xl overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-violet-400" />
              <span className="text-sm">Loading your documents...</span>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <FolderOpen className="w-10 h-10 text-slate-600 mb-3" />
              <h3 className="text-sm font-medium text-slate-300">
                {documents.length === 0 ? 'No documents in your vault' : 'No matching documents'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                {documents.length === 0
                  ? 'Upload a file above. Every upload is stored privately with SHA-256 verification and no public URLs.'
                  : 'Try adjusting your search query or status filter.'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDocuments.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  isOwner={true}
                  verifiedResult={verifiedMap[doc.id] || null}
                  onView={setViewingDoc}
                  onDownload={handleDownload}
                  onShare={setSharingDoc}
                  onVerify={handleVerifyIntegrity}
                  onDelete={handleDeleteRequest}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/50">
                    <th className="py-3.5 px-4 font-medium">File Name</th>
                    <th className="py-3.5 px-4 font-medium">Type</th>
                    <th className="py-3.5 px-4 font-medium">Size</th>
                    <th className="py-3.5 px-4 font-medium">Upload Date</th>
                    <th className="py-3.5 px-4 font-medium">Sharing Status</th>
                    <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredDocuments.map((doc) => {
                    const verified = verifiedMap[doc.id];
                    return (
                      <tr key={doc.id} className="hover:bg-slate-800/30 transition">
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-medium text-white truncate">{doc.fileName}</div>
                          {verified && (
                            <div
                              className={`text-[10px] inline-flex items-center gap-1 mt-0.5 ${
                                verified.valid ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              {verified.valid ? 'SHA-256 Verified' : 'Checksum Mismatch'}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-300 uppercase">
                          {doc.fileExtension}
                        </td>
                        <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                          {formatBytes(doc.sizeBytes)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                          {new Date(doc.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${
                              doc.activeShareCount > 0
                                ? 'bg-violet-500/15 text-violet-200 border-violet-500/30'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {doc.activeShareCount > 0 ? (
                              <Users className="w-3 h-3" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                            {doc.activeShareCount > 0
                              ? `Shared (${doc.activeShareCount})`
                              : 'Private'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setViewingDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                              title="View"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">View</span>
                            </button>
                            <button
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                              title="Download"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Download</span>
                            </button>
                            <button
                              onClick={() => setSharingDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-500/30 transition"
                              title="Share"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Share</span>
                            </button>
                            <button
                              onClick={() => handleVerifyIntegrity(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition"
                              title="Verify SHA-256 integrity"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Verify</span>
                            </button>
                            <button
                              onClick={() => handleDeleteRequest(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 transition"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {viewingDoc && (
        <DocumentViewerModal
          document={viewingDoc}
          canDownload={true}
          onClose={() => setViewingDoc(null)}
        />
      )}

      {sharingDoc && (
        <PermissionModal
          document={sharingDoc}
          onClose={() => setSharingDoc(null)}
          onUpdated={loadDocuments}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Permanently Delete Document"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.fileName}"? Existing sharing permissions will be removed, while tamper-evident audit logs remain preserved.`
            : ''
        }
        confirmLabel="Delete Permanently"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
