import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '../ui/Button';

export interface PreviewTarget {
  name: string;
  type: string;
  sizeBytes: number;
  loadBlob: (signal: AbortSignal) => Promise<Blob>;
  onDownload?: () => void | Promise<void>;
}

interface AttachmentPreviewModalProps {
  target: PreviewTarget | null;
  onClose: () => void;
}

type PreviewKind = 'image' | 'pdf' | 'text' | 'csv' | 'unsupported';

const MAX_CSV_ROWS = 200;
const MAX_TEXT_BYTES = 512 * 1024;

function getPreviewKind(name: string, mimeType: string): PreviewKind {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  const type = mimeType.toLowerCase();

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

function getPreviewIcon(kind: PreviewKind, name: string): { icon: string; color: string; label: string } {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';

  if (kind === 'image') return { icon: 'image', color: 'var(--tone-blue)', label: 'Image' };
  if (kind === 'pdf') return { icon: 'picture_as_pdf', color: 'var(--tone-red)', label: 'PDF' };
  if (kind === 'csv') return { icon: 'table_chart', color: 'var(--tone-green)', label: 'CSV' };
  if (kind === 'text') return { icon: 'article', color: 'var(--tone-violet)', label: 'Text' };
  if (ext === '.docx' || ext === '.doc') {
    return { icon: 'description', color: 'var(--tone-cyan)', label: 'Document' };
  }
  if (ext === '.xlsx' || ext === '.xls') {
    return { icon: 'table_chart', color: 'var(--tone-green)', label: 'Spreadsheet' };
  }
  return { icon: 'insert_drive_file', color: 'var(--tone-grey)', label: 'File' };
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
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

export function AttachmentPreviewModal({ target, onClose }: AttachmentPreviewModalProps) {
  const titleId = useId();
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
    () => (target ? getPreviewIcon(kind, target.name) : null),
    [kind, target],
  );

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
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-[rgba(15,23,42,0.6)] backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[56rem] max-h-[90dvh] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.42)] flex flex-col overflow-hidden"
      >
        <header className="shrink-0 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="w-9 h-9 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                color: meta.color,
              }}
            >
              <span className="material-symbols-outlined text-[1.125rem]">{meta.icon}</span>
            </span>
            <div className="flex flex-col min-w-0">
              <h3
                id={titleId}
                className="font-headline text-[0.9375rem] sm:text-[1rem] font-bold text-[var(--text)] truncate"
                title={target.name}
              >
                {target.name}
              </h3>
              <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
                {meta.label} · {formatFileSize(target.sizeBytes)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {target.onDownload && (
              <Button
                type="button"
                variant="outline"
                disabled={downloading}
                onClick={handleDownload}
                className="!h-9 !min-h-[2.25rem] px-3 rounded-[0.625rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] text-[0.8125rem]"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                  download
                </span>
                <span className="hidden sm:inline">
                  {downloading ? 'Downloading...' : 'Download'}
                </span>
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="w-9 h-9 inline-flex items-center justify-center rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                close
              </span>
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-5 bg-[var(--page-bg)]">
          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="min-h-[16rem] flex flex-col items-center justify-center gap-2.5 text-[0.875rem] text-[var(--text-muted)]"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1.75rem] animate-spin"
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
              className="min-h-[14rem] rounded-[0.875rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] p-6 flex flex-col items-center justify-center gap-2 text-center"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1.75rem] text-[var(--danger-text)]"
              >
                error
              </span>
              <p className="text-[0.9375rem] font-semibold text-[var(--danger-text)]">
                Could not load preview
              </p>
              <p className="text-[0.8125rem] text-[var(--text-muted)] max-w-md break-words">
                {error}
              </p>
            </div>
          )}

          {!loading && !error && kind === 'image' && objectUrl && (
            <div className="flex items-center justify-center min-h-[16rem]">
              <img
                src={objectUrl}
                alt={target.name}
                className="max-w-full max-h-[70dvh] object-contain rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]"
              />
            </div>
          )}

          {!loading && !error && kind === 'pdf' && objectUrl && (
            <iframe
              src={objectUrl}
              title={`Preview of ${target.name}`}
              className="w-full h-[70dvh] min-h-[22rem] rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)]"
            />
          )}

          {!loading && !error && kind === 'text' && textContent !== null && (
            <div className="flex flex-col gap-2">
              {textTruncated && (
                <p className="text-[0.75rem] text-[var(--text-muted)]">
                  Showing the first 512 KB of this file. Download it to view the full contents.
                </p>
              )}
              <pre className="rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] p-4 text-[0.8125rem] leading-relaxed font-mono text-[var(--text)] whitespace-pre-wrap break-words overflow-x-auto">
                {textContent || 'This file is empty.'}
              </pre>
            </div>
          )}

          {!loading && !error && kind === 'csv' && csvData && (
            <div className="flex flex-col gap-2">
              {(csvData.truncated || textTruncated) && (
                <p className="text-[0.75rem] text-[var(--text-muted)]">
                  Showing the first {csvData.rows.length} rows. Download the file to view everything.
                </p>
              )}
              {csvData.rows.length === 0 ? (
                <div className="rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[0.875rem] text-[var(--text-muted)]">
                  This CSV file is empty.
                </div>
              ) : (
                <div className="rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] overflow-auto max-h-[68dvh]">
                  <table className="w-full border-collapse text-[0.8125rem]">
                    <thead>
                      <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border)]">
                        {csvData.rows[0].map((header, idx) => (
                          <th
                            key={`h-${idx}`}
                            className="text-left font-semibold text-[var(--text)] px-3 py-2 border-r last:border-r-0 border-[var(--border)] whitespace-nowrap"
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
                          className="border-b last:border-b-0 border-[var(--border)] hover:bg-[var(--surface-subtle)]/60"
                        >
                          {csvData.rows[0].map((_, cIdx) => (
                            <td
                              key={`c-${rIdx}-${cIdx}`}
                              className="px-3 py-2 border-r last:border-r-0 border-[var(--border)] text-[var(--text)] whitespace-nowrap"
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

          {!loading && !error && kind === 'unsupported' && (
            <div className="min-h-[16rem] rounded-[0.875rem] border border-[var(--border)] bg-[var(--surface)] p-8 flex flex-col items-center justify-center gap-3 text-center">
              <span
                aria-hidden="true"
                className="w-14 h-14 rounded-[0.875rem] inline-flex items-center justify-center"
                style={{
                  backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                  color: meta.color,
                }}
              >
                <span className="material-symbols-outlined text-[1.75rem]">{meta.icon}</span>
              </span>
              <div className="flex flex-col gap-1 max-w-sm">
                <p className="text-[0.9375rem] font-bold text-[var(--text)]">
                  Preview not available for {meta.label} files
                </p>
                <p className="text-[0.8125rem] text-[var(--text-muted)] leading-relaxed">
                  Your browser cannot display this file format inline.
                  {target.onDownload ? ' Download the file to open it.' : ''}
                </p>
              </div>
              {target.onDownload && (
                <Button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownload}
                  className="mt-1 !h-10 !min-h-[2.5rem] px-4 rounded-[0.625rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                    download
                  </span>
                  <span>{downloading ? 'Downloading...' : 'Download file'}</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
