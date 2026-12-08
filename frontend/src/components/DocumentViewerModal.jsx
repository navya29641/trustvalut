import { useEffect, useState } from 'react';
import { X, FileText, Loader2, AlertTriangle, Download } from 'lucide-react';
import { documentsApi, extractErrorMessage } from '../services/api';

export default function DocumentViewerModal({ document, canDownload = false, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState(null);
  const [textPreview, setTextPreview] = useState(null);

  useEffect(() => {
    if (!document) return;
    let active = true;
    let createdUrl = null;

    async function load() {
      setLoading(true);
      setError('');
      setBlobUrl(null);
      setTextPreview(null);

      try {
        const res = await documentsApi.viewBlob(document.id);
        if (!active) return;

        const mime = document.mimeType || res.headers['content-type'] || 'application/octet-stream';
        const blob = new Blob([res.data], { type: mime });

        if (mime.startsWith('text/') || mime === 'application/json') {
          const txt = await blob.text();
          if (active) setTextPreview(txt);
        } else {
          createdUrl = URL.createObjectURL(blob);
          if (active) setBlobUrl(createdUrl);
        }
      } catch (err) {
        if (active) {
          setError(extractErrorMessage(err, 'Unable to load document preview'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [document]);

  const handleDownload = async () => {
    try {
      const res = await documentsApi.downloadBlob(document.id);
      const url = URL.createObjectURL(new Blob([res.data], { type: document.mimeType }));
      const a = window.document.createElement('a');
      a.href = url;
      a.download = document.fileName;
      window.document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err, 'Download denied'));
    }
  };

  if (!document) return null;

  const isImage = document.mimeType?.startsWith('image/');
  const isPdf = document.mimeType === 'application/pdf';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="glass-panel rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-violet-500/30 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{document.fileName}</h3>
              <p className="text-xs text-slate-400">
                Streamed securely via authenticated backend • {document.mimeType}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDownload && (
              <button
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="Close viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 bg-[#050814] min-h-[380px] flex items-center justify-center">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-violet-400" />
              <span className="text-sm">Authorizing & streaming encrypted document...</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center gap-2 text-center max-w-md p-6 rounded-xl bg-rose-500/10 border border-rose-500/25">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
              <p className="text-sm font-medium text-rose-200">{error}</p>
            </div>
          )}

          {!loading && !error && textPreview !== null && (
            <pre className="w-full h-full max-h-[68vh] overflow-auto p-4 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-200 font-mono text-xs whitespace-pre-wrap break-words">
              {textPreview}
            </pre>
          )}

          {!loading && !error && blobUrl && isImage && (
            <img
              src={blobUrl}
              alt={document.fileName}
              className="max-h-[70vh] max-w-full rounded-xl object-contain border border-slate-800"
            />
          )}

          {!loading && !error && blobUrl && isPdf && (
            <iframe
              src={blobUrl}
              title={document.fileName}
              className="w-full h-[70vh] rounded-xl border border-slate-800 bg-white"
            />
          )}

          {!loading && !error && blobUrl && !isImage && !isPdf && (
            <div className="text-center space-y-3 max-w-sm">
              <p className="text-sm text-slate-300">
                Inline browser preview is not supported for <code>.{document.fileExtension}</code> files.
              </p>
              {canDownload ? (
                <button
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium"
                >
                  <Download className="w-4 h-4" />
                  Download File
                </button>
              ) : (
                <p className="text-xs text-amber-300">
                  Your current permission is view-only; download is disabled.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
