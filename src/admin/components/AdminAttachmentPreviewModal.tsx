import { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface AdminPreviewTarget {
  name: string;
  type: string;
  sizeBytes?: number;
  uploadedAt?: string;
  loadBlob?: (signal: AbortSignal) => Promise<Blob>;
  directUrl?: string;
  onDownload?: () => void | Promise<void>;
}

interface AdminAttachmentPreviewModalProps {
  target: AdminPreviewTarget | null;
  onClose: () => void;
}

type PreviewKind = 'image' | 'pdf' | 'text' | 'csv' | 'unsupported';

const MAX_CSV_ROWS = 200;
const MAX_TEXT_BYTES = 512 * 1024;

export function getAdminAttachmentFileMeta(
  fileName: string,
  mimeType: string,
): {
  icon: string;
  color: string;
  label: string;
} {
  const dot = fileName.lastIndexOf('.');
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
  const type = (mimeType || '').toLowerCase();

  if (ext === '.pdf' || type.includes('pdf')) {
    return { icon: 'picture_as_pdf', color: 'var(--tone-red)', label: 'PDF' };
  }
  if (
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    ext === '.webp' ||
    ext === '.gif' ||
    type.startsWith('image/')
  ) {
    return { icon: 'image', color: 'var(--tone-blue)', label: 'Image' };
  }
  if (
    ext === '.csv' ||
    ext === '.xlsx' ||
    ext === '.xls' ||
    type.includes('spreadsheet') ||
    type.includes('csv') ||
    type.includes('excel')
  ) {
    return { icon: 'table_chart', color: 'var(--tone-green)', label: 'Sheet' };
  }
  if (ext === '.docx' || ext === '.doc' || type.includes('word') || type.includes('document')) {
    return { icon: 'description', color: 'var(--tone-cyan)', label: 'Doc' };
  }
  if (ext === '.txt' || (type.startsWith('text/') && !type.includes('html'))) {
    return { icon: 'article', color: 'var(--tone-violet)', label: 'Text' };
  }
  return { icon: 'insert_drive_file', color: 'var(--tone-grey)', label: 'File' };
}

function getPreviewKind(name: string, mimeType: string): PreviewKind {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  const type = (mimeType || '').toLowerCase();

  if (
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    ext === '.webp' ||
    ext === '.gif' ||
    type.startsWith('image/')
  ) {
    return 'image';
  }
  if (ext === '.pdf' || type.includes('pdf')) {
    return 'pdf';
  }
  if (ext === '.csv' || type === 'text/csv' || type.includes('csv')) {
    return 'csv';
  }
  if (ext === '.txt' || type === 'text/plain' || (type.startsWith('text/') && !type.includes('html'))) {
    return 'text';
  }
  return 'unsupported';
}

export function formatAdminAttachmentSize(bytes?: number | null): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}

export function formatAdminAttachmentDate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(trimmed)
    ? trimmed.slice(0, 10)
    : trimmed;
}

function parseCsvRows(raw: string): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let truncated = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
      if (rows.length >= MAX_CSV_ROWS) {
        truncated = i + 1 < raw.length;
        break;
      }
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (rows.length >= MAX_CSV_ROWS) {
        truncated = i + 1 < raw.length;
        break;
      }
    } else {
      cell += ch;
    }
  }

  if (!truncated && (cell.length > 0 || row.length > 0)) {
    row.push(cell);
    rows.push(row);
  }

  return { rows: rows.filter((r) => r.some((c) => c.trim().length > 0)), truncated };
}

export function AdminAttachmentPreviewModal({
  target,
  onClose,
}: AdminAttachmentPreviewModalProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textTruncated, setTextTruncated] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const kind = useMemo(
    () => (target ? getPreviewKind(target.name, target.type) : 'unsupported'),
    [target],
  );
  const meta = useMemo(
    () => (target ? getAdminAttachmentFileMeta(target.name, target.type) : null),
    [target],
  );

  useEffect(() => {
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  useEffect(() => {
    if (!target) return;

    const controller = new AbortController();
    let createdUrl: string | null = null;

    setLoading(false);
    setError('');
    setObjectUrl(null);
    setTextContent(null);
    setTextTruncated(false);

    if (kind === 'unsupported') {
      return () => controller.abort();
    }

    if (!target.loadBlob && target.directUrl) {
      setObjectUrl(target.directUrl);
      return () => controller.abort();
    }

    if (!target.loadBlob) {
      return () => controller.abort();
    }

    setLoading(true);
    target
      .loadBlob(controller.signal)
      .then(async (rawBlob) => {
        if (controller.signal.aborted) return;

        if (kind === 'text' || kind === 'csv') {
          const slice = rawBlob.size > MAX_TEXT_BYTES ? rawBlob.slice(0, MAX_TEXT_BYTES) : rawBlob;
          const text = await slice.text();
          if (controller.signal.aborted) return;
          setTextContent(text);
          setTextTruncated(rawBlob.size > MAX_TEXT_BYTES);
          return;
        }

        const mime =
          kind === 'pdf'
            ? 'application/pdf'
            : rawBlob.type || target.type || 'application/octet-stream';
        const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
        createdUrl = URL.createObjectURL(typedBlob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to preview this file.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [target, kind]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [target, onClose]);

  const csvData = useMemo(() => {
    if (kind !== 'csv' || textContent === null) return null;
    return parseCsvRows(textContent);
  }, [kind, textContent]);

  if (!target || !meta) return null;

  const sizeLabel = formatAdminAttachmentSize(target.sizeBytes);
  const dateLabel = formatAdminAttachmentDate(target.uploadedAt);
  const metaParts = [meta.label, sizeLabel, dateLabel].filter(Boolean);
  const canPreviewUrl = Boolean(objectUrl) && (kind === 'image' || kind === 'pdf');
  const showUnavailable =
    !loading &&
    !error &&
    (kind === 'unsupported' || (!target.loadBlob && !target.directUrl));

  const handleDownload = async () => {
    if (!target.onDownload || downloading) return;
    setDownloading(true);
    try {
      await target.onDownload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download the file.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-surface"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <header className="shrink-0 px-4 py-3 sm:px-5 border-b border-line bg-surface flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0"
            style={{
              backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
              border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
              color: meta.color,
            }}
          >
            <span className="material-symbols-outlined text-[18px]">{meta.icon}</span>
          </span>
          <div className="flex flex-col min-w-0">
            <h3
              id={titleId}
              className="font-headline text-title-md text-ink truncate"
              title={target.name}
            >
              {target.name}
            </h3>
            {metaParts.length > 0 && (
              <span className="font-body text-label-sm text-ink-muted tabular-nums">
                {metaParts.join(' · ')}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {target.onDownload && (
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors disabled:opacity-50"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                download
              </span>
              <span className="hidden sm:inline">
                {downloading ? 'Downloading...' : 'Download'}
              </span>
            </button>
          )}
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              close
            </span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-5 bg-surface-subtle flex flex-col">
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="flex-1 min-h-[16rem] flex flex-col items-center justify-center gap-2.5 font-body text-body-sm text-ink-muted"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[28px] animate-spin"
              style={{ color: meta.color }}
            >
              progress_activity
            </span>
            <span>Loading preview...</span>
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="flex-1 min-h-[14rem] rounded-xl bg-breached-bg border border-breached-border p-6 flex flex-col items-center justify-center gap-2 text-center"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[28px] text-breached-ink"
            >
              error
            </span>
            <p className="font-label text-label-lg font-semibold text-breached-ink">
              Could not load preview
            </p>
            <p className="font-body text-body-sm text-ink-muted max-w-md break-words">
              {error}
            </p>
          </div>
        )}

        {!loading && !error && kind === 'image' && canPreviewUrl && objectUrl && (
          <div className="flex-1 flex items-center justify-center min-h-0">
            <img
              src={objectUrl}
              alt={target.name}
              className="max-w-full max-h-full object-contain rounded-lg border border-line bg-surface"
            />
          </div>
        )}

        {!loading && !error && kind === 'pdf' && canPreviewUrl && objectUrl && (
          <iframe
            src={objectUrl}
            title={`Preview of ${target.name}`}
            className="flex-1 w-full h-full min-h-[60dvh] rounded-lg border border-line bg-surface"
          />
        )}

        {!loading && !error && kind === 'text' && textContent !== null && (
          <div className="flex flex-col gap-2 max-w-5xl w-full mx-auto">
            {textTruncated && (
              <p className="font-body text-label-sm text-ink-muted">
                Showing the first 512 KB of this file. Download it to view the full contents.
              </p>
            )}
            <pre className="rounded-xl border border-line bg-surface p-4 text-[13px] leading-relaxed font-mono text-ink whitespace-pre-wrap break-words overflow-x-auto">
              {textContent || 'This file is empty.'}
            </pre>
          </div>
        )}

        {!loading && !error && kind === 'csv' && csvData && (
          <div className="flex flex-col gap-2 flex-1 min-h-0">
            {(csvData.truncated || textTruncated) && (
              <p className="font-body text-label-sm text-ink-muted">
                Showing the first {csvData.rows.length} rows. Download the file to view everything.
              </p>
            )}
            {csvData.rows.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface p-6 text-center font-body text-body-sm text-ink-muted">
                This CSV file is empty.
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-surface overflow-auto flex-1 min-h-0">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-line">
                      {csvData.rows[0].map((header, idx) => (
                        <th
                          key={`h-${idx}`}
                          className="text-left font-label font-semibold text-ink px-3 py-2 border-r last:border-r-0 border-line whitespace-nowrap"
                        >
                          {header || `Column ${idx + 1}`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {csvData.rows.slice(1).map((row, rIdx) => (
                      <tr
                        key={`r-${rIdx}`}
                        className="border-b last:border-b-0 border-line hover:bg-surface-subtle/60"
                      >
                        {csvData.rows[0].map((_, cIdx) => (
                          <td
                            key={`c-${rIdx}-${cIdx}`}
                            className="px-3 py-2 border-r last:border-r-0 border-line text-ink whitespace-nowrap"
                          >
                            {row[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {showUnavailable && (
          <div className="flex-1 min-h-[16rem] rounded-xl border border-line bg-surface p-8 flex flex-col items-center justify-center gap-3 text-center">
            <span
              aria-hidden="true"
              className="w-14 h-14 rounded-xl inline-flex items-center justify-center"
              style={{
                backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                color: meta.color,
              }}
            >
              <span className="material-symbols-outlined text-[28px]">{meta.icon}</span>
            </span>
            <div className="flex flex-col gap-1 max-w-sm">
              <p className="font-headline text-title-md text-ink">
                Preview not available
              </p>
              <p className="font-body text-body-sm text-ink-muted leading-relaxed">
                Your browser cannot preview this file format inline.
                {target.onDownload ? ' Download the file to open it.' : ''}
              </p>
            </div>
            {target.onDownload && (
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                className="mt-1 inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors disabled:opacity-50"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">
                  download
                </span>
                <span>{downloading ? 'Downloading...' : 'Download'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
