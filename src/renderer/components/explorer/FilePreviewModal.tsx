import { useCallback, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ExplorerEntry,
  FilePreviewTextResult,
} from '../../../shared/explorer';
import { ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { formatExplorerDate, formatFileSize } from './ExplorerViews';

interface FilePreviewModalProps {
  file: ExplorerEntry | null;
  onClose: () => void;
  onOpenInOs: (fileId: string) => Promise<void>;
  onRevealInExplorer: (fileId: string) => Promise<void>;
}

type PreviewCategory =
  | 'image'
  | 'pdf'
  | 'audio'
  | 'video'
  | 'text'
  | 'unsupported';

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.markdown',
  '.txt',
  '.log',
  '.csv',
  '.tsv',
  '.json',
  '.jsonc',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.env',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.js',
  '.mjs',
  '.cjs',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.rs',
  '.go',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.hpp',
  '.cs',
  '.sql',
  '.sh',
  '.ps1',
  '.bat',
]);

function detectPreviewCategory(entry: ExplorerEntry): PreviewCategory {
  const mime = (entry.mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/sql'
  ) {
    return 'text';
  }
  const dotIdx = entry.name.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = entry.name.slice(dotIdx).toLowerCase();
    if (TEXT_EXTENSIONS.has(ext)) return 'text';
  }
  return 'unsupported';
}

export function FilePreviewModal({
  file,
  onClose,
  onOpenInOs,
  onRevealInExplorer,
}: FilePreviewModalProps) {
  const titleId = useId();
  const [textPreview, setTextPreview] = useState<FilePreviewTextResult | null>(
    null
  );
  const [loadingText, setLoadingText] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [zoomActual, setZoomActual] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const category = file ? detectPreviewCategory(file) : 'unsupported';

  const loadTextPreview = useCallback(async (fileId: string) => {
    const api = window.twhDesk;
    if (!api) {
      setTextError('Preload bridge is unavailable.');
      return;
    }
    setLoadingText(true);
    setTextError(null);
    try {
      const result = await api.readFilePreviewText(fileId);
      setTextPreview(result);
    } catch (err) {
      setTextError(
        err instanceof Error ? err.message : 'Unable to read text preview.'
      );
    } finally {
      setLoadingText(false);
    }
  }, []);

  useEffect(() => {
    setTextPreview(null);
    setTextError(null);
    setZoomActual(false);
    setCopied(false);

    if (file && category === 'text') {
      void loadTextPreview(file.id);
    }
  }, [category, file, loadTextPreview]);

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, onClose]);

  if (!file) return null;

  const handleCopyText = async () => {
    if (!textPreview) return;
    try {
      await navigator.clipboard.writeText(textPreview.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-surface/85 backdrop-blur-sm p-4 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="animate-modal-enter w-full max-w-5xl max-h-[90vh] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-outline-variant bg-surface-container-low">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-headline text-title-lg text-on-surface truncate"
            >
              {file.name}
            </h2>
            <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm text-on-surface-variant tabular-nums">
              <span>{file.mimeType ?? 'application/octet-stream'}</span>
              <span>•</span>
              <span>{formatFileSize(file.sizeBytes)}</span>
              <span>•</span>
              <span>Modified {formatExplorerDate(file.modifiedAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {category === 'image' && (
              <button
                type="button"
                onClick={() => setZoomActual((prev) => !prev)}
                className="twh-btn twh-btn-secondary h-8 px-3"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {zoomActual ? 'fit_screen' : 'zoom_in'}
                </span>
                <span>{zoomActual ? 'Fit View' : 'Actual Size'}</span>
              </button>
            )}

            {category === 'text' && textPreview && (
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="twh-btn twh-btn-secondary h-8 px-3"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {copied ? 'check' : 'content_copy'}
                </span>
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                setActionBusy(true);
                void onOpenInOs(file.id).finally(() => setActionBusy(false));
              }}
              className="twh-btn twh-btn-primary h-8 px-3"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                open_in_new
              </span>
              <span>Open in Default App</span>
            </button>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                setActionBusy(true);
                void onRevealInExplorer(file.id).finally(() =>
                  setActionBusy(false)
                );
              }}
              className="twh-btn twh-btn-secondary h-8 px-3"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                folder_open
              </span>
              <span>Reveal in Windows Explorer</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close file preview"
              className="twh-btn-icon h-8 w-8"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 min-h-[340px] overflow-auto p-5 bg-surface">
          {category === 'image' && file.assetUrl && (
            <div className="flex items-center justify-center min-h-[320px] rounded-lg border border-outline-variant bg-surface-container-low p-4 overflow-auto">
              <img
                src={file.assetUrl}
                alt={file.name}
                className={
                  zoomActual
                    ? 'max-w-none'
                    : 'max-h-[68vh] max-w-full object-contain rounded'
                }
              />
            </div>
          )}

          {category === 'pdf' && file.assetUrl && (
            <iframe
              src={file.assetUrl}
              title={file.name}
              className="w-full h-[70vh] rounded-lg border border-outline-variant bg-white"
            />
          )}

          {category === 'audio' && file.assetUrl && (
            <div className="flex flex-col items-center justify-center gap-4 min-h-[280px] rounded-lg border border-outline-variant bg-surface-container p-8">
              <span
                className="material-symbols-outlined text-5xl text-tertiary"
                aria-hidden="true"
              >
                audio_file
              </span>
              <p className="font-headline text-title-lg text-on-surface">
                {file.name}
              </p>
              <audio controls src={file.assetUrl} className="w-full max-w-lg" />
            </div>
          )}

          {category === 'video' && file.assetUrl && (
            <div className="flex items-center justify-center rounded-lg border border-outline-variant bg-black/80 p-2">
              <video
                controls
                src={file.assetUrl}
                className="max-h-[68vh] w-full rounded"
              />
            </div>
          )}

          {category === 'text' && (
            <div className="flex flex-col gap-3">
              {loadingText ? (
                <LoadingSkeleton rows={6} label="Reading file preview..." />
              ) : textError ? (
                <ErrorBanner
                  message={textError}
                  onRetry={() => void loadTextPreview(file.id)}
                />
              ) : textPreview ? (
                <>
                  {textPreview.truncated && (
                    <div className="rounded-md border border-warning/40 bg-warning/15 px-3 py-2 font-body text-body-sm text-warning flex items-center justify-between gap-2">
                      <span>
                        Preview truncated to first 512 KB of{' '}
                        {formatFileSize(textPreview.sizeBytes)}.
                      </span>
                      <button
                        type="button"
                        onClick={() => void onOpenInOs(file.id)}
                        className="underline font-semibold"
                      >
                        Open full file in Default App
                      </button>
                    </div>
                  )}
                  <pre className="rounded-lg border border-outline-variant bg-surface-container p-4 font-mono text-[12.5px] leading-relaxed text-on-surface overflow-x-auto whitespace-pre-wrap break-words">
                    {textPreview.content || '(Empty file)'}
                  </pre>
                </>
              ) : null}
            </div>
          )}

          {category === 'unsupported' && (
            <div className="flex flex-col items-center justify-center text-center gap-4 min-h-[300px] rounded-lg border border-outline-variant bg-surface-container p-8">
              <span
                className="material-symbols-outlined text-5xl text-on-surface-variant"
                aria-hidden="true"
              >
                draft
              </span>
              <div className="flex flex-col gap-1 max-w-md">
                <h3 className="font-headline text-title-lg text-on-surface">
                  Built-in preview unavailable for this format
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Open this file with its default Windows application or reveal it
                  directly in Windows Explorer.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onOpenInOs(file.id)}
                  className="twh-btn twh-btn-primary"
                >
                  Open in Default App
                </button>
                <button
                  type="button"
                  onClick={() => void onRevealInExplorer(file.id)}
                  className="twh-btn twh-btn-secondary"
                >
                  Reveal in Windows Explorer
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
