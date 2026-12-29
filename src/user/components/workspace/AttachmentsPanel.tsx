import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ACCEPTED,
  MAX_FILES,
  deleteFile,
  downloadFile,
  fetchAttachmentBlob,
  listFiles,
  renameFile,
  replaceFile,
  uploadFile,
  validateFile,
  type AttachmentFile,
} from '../../services/attachmentService';
import { Button } from '../ui/Button';
import { Input } from '../ui/FormControls';
import { useToast } from '../ui/Toast';
import { AttachmentPreviewModal, type PreviewTarget } from './AttachmentPreviewModal';

interface Props {
  ideaId: string;
  canEdit: boolean;
  canDelete?: boolean;
  basePath?: string;
  allowRenameReplace?: boolean;
  compactMobile?: boolean;
}

function getFileTypeMeta(fileName: string, mimeType: string): {
  icon: string;
  color: string;
  label: string;
} {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  const type = mimeType.toLowerCase();

  if (ext === '.pdf' || type.includes('pdf')) {
    return { icon: 'picture_as_pdf', color: 'var(--tone-red)', label: 'PDF' };
  }
  if (
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    type.startsWith('image/')
  ) {
    return { icon: 'image', color: 'var(--tone-blue)', label: 'Image' };
  }
  if (
    ext === '.csv' ||
    ext === '.xlsx' ||
    type.includes('spreadsheet') ||
    type.includes('csv') ||
    type.includes('excel')
  ) {
    return { icon: 'table_chart', color: 'var(--tone-green)', label: 'Sheet' };
  }
  if (ext === '.docx' || type.includes('word') || type.includes('document')) {
    return { icon: 'description', color: 'var(--tone-cyan)', label: 'Doc' };
  }
  if (ext === '.txt' || type.startsWith('text/')) {
    return { icon: 'article', color: 'var(--tone-violet)', label: 'Text' };
  }
  return { icon: 'insert_drive_file', color: 'var(--tone-grey)', label: 'File' };
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}

const iconBtnClass =
  'w-8 h-8 inline-flex items-center justify-center rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 shrink-0';

export function AttachmentsPanel({
  ideaId,
  canEdit,
  canDelete,
  basePath,
  allowRenameReplace = true,
  compactMobile = false,
}: Props) {
  const { showToast } = useToast();
  const canDeleteFiles = canDelete ?? canEdit;
  const [files, setFiles] = useState<AttachmentFile[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AttachmentFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [renameTarget, setRenameTarget] = useState<AttachmentFile | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [openMenuFileId, setOpenMenuFileId] = useState<number | null>(null);
  const openMenuRef = useRef<HTMLDivElement | null>(null);

  const run = useCallback(
    async (action?: () => Promise<unknown>, successMessage?: string) => {
      setBusy(true);
      setError('');
      try {
        if (action) {
          await action();
          if (successMessage) {
            showToast(successMessage);
          }
        }
        setFiles(await listFiles(ideaId, basePath));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      } finally {
        setBusy(false);
      }
    },
    [ideaId, basePath, showToast],
  );

  useEffect(() => {
    setFiles([]);
    setDeleteTarget(null);
    setDeleteError('');
    setIsDeleting(false);
    setRenameTarget(null);
    setPreviewTarget(null);
    setOpenMenuFileId(null);
    run();
  }, [run]);

  useEffect(() => {
    if (openMenuFileId === null) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (openMenuRef.current && !openMenuRef.current.contains(event.target as Node)) {
        setOpenMenuFileId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuFileId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuFileId]);

  useEffect(() => {
    if (!deleteTarget && !renameTarget) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !isDeleting) {
        setDeleteTarget(null);
        setDeleteError('');
        setRenameTarget(null);
        setRenameError('');
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget, renameTarget, busy, isDeleting]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busy || isDeleting) return;
    const target = deleteTarget;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteFile(ideaId, target.id, basePath);
      setDeleteTarget(null);
      setFiles((prev) => prev.filter((item) => item.id !== target.id));
      showToast(`Deleted "${target.name}"`);
      try {
        setFiles(await listFiles(ideaId, basePath));
      } catch {
        // Keep the optimistic removal if background refresh fails
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to delete the file. Please try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmitRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget || busy) return;
    const nextName = renameValue.trim();
    if (!nextName) {
      setRenameError('Enter a file name.');
      return;
    }
    const target = renameTarget;
    setRenameTarget(null);
    setRenameError('');
    await run(() => renameFile(ideaId, target.id, nextName, basePath), `Renamed to "${nextName}"`);
  };

  const pick = (
    e: ChangeEvent<HTMLInputElement>,
    send: (file: File) => Promise<unknown>,
    successLabel: (file: File) => string,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = validateFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    run(() => send(file), successLabel(file));
  };

  return (
    <section
      className={`rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] flex flex-col min-w-0 ${
        compactMobile ? 'p-3.5 md:p-5 gap-3 md:gap-4' : 'p-4 sm:p-5 gap-4'
      }`}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap min-w-0">
        <div className={`flex items-center min-w-0 ${compactMobile ? 'gap-2 md:gap-3' : 'gap-3'}`}>
          <span
            aria-hidden="true"
            className={`rounded-[0.625rem] inline-flex items-center justify-center shrink-0 ${
              compactMobile ? 'w-7 h-7 md:w-9 md:h-9' : 'w-9 h-9'
            }`}
            style={{
              backgroundColor: 'color-mix(in srgb, var(--tone-violet) 16%, transparent)',
              border: '1px solid color-mix(in srgb, var(--tone-violet) 32%, transparent)',
              color: 'var(--tone-violet)',
            }}
          >
            <span
              className={`material-symbols-outlined ${
                compactMobile ? 'text-[1rem] md:text-[1.1875rem]' : 'text-[1.1875rem]'
              }`}
            >
              attach_file
            </span>
          </span>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2
              className={`font-headline font-bold text-[var(--text)] ${
                compactMobile ? 'text-[0.9375rem] md:text-[1rem]' : 'text-[1rem]'
              }`}
            >
              Attachments
            </h2>
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.75rem] font-semibold tabular-nums border"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--tone-violet) 12%, transparent)',
                borderColor: 'color-mix(in srgb, var(--tone-violet) 28%, transparent)',
                color: 'var(--tone-violet)',
              }}
            >
              {files.length} / {MAX_FILES}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[0.75rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap text-[0.8125rem] text-[var(--danger-text)]"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 break-words">
            <span aria-hidden="true" className="material-symbols-outlined text-[1rem] shrink-0">
              error
            </span>
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => run()}
            className="text-[0.75rem] font-semibold underline underline-offset-2 cursor-pointer shrink-0 hover:opacity-80"
          >
            Retry
          </button>
        </div>
      )}

      {busy && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 py-2 text-[0.875rem] text-[var(--text-muted)]"
        >
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.0625rem] animate-spin"
            style={{ color: 'var(--tone-violet)' }}
          >
            progress_activity
          </span>
          <span>Loading attachments...</span>
        </div>
      )}

      {!busy && !error && files.length === 0 && (
        <div className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-4 py-6 flex flex-col items-center justify-center gap-1.5 text-center">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-[0.75rem] inline-flex items-center justify-center mb-0.5"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--tone-violet) 14%, transparent)',
              color: 'var(--tone-violet)',
            }}
          >
            <span className="material-symbols-outlined text-[1.25rem]">folder_open</span>
          </span>
          <p className="text-[0.875rem] font-semibold text-[var(--text)]">No files attached yet</p>
          <p className="text-[0.8125rem] text-[var(--text-muted)]">
            {canEdit
              ? 'Upload supporting docs, diagrams, or spreadsheets below.'
              : 'Supporting files added by the author will appear here.'}
          </p>
        </div>
      )}

      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((f) => {
            const meta = getFileTypeMeta(f.name, f.type);
            const isMenuOpen = openMenuFileId === f.id;
            return (
              <li
                key={f.id}
                className={`flex items-center justify-between rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors min-w-0 ${
                  compactMobile ? 'gap-2 md:gap-3 px-2.5 py-2 md:px-3 md:py-2.5' : 'gap-3 px-3 py-2.5'
                }`}
              >
                <div className={`flex items-center min-w-0 flex-1 ${compactMobile ? 'gap-2.5 md:gap-3' : 'gap-3'}`}>
                  <span
                    aria-hidden="true"
                    className={`rounded-[0.5rem] inline-flex items-center justify-center shrink-0 ${
                      compactMobile ? 'w-8 h-8 md:w-9 md:h-9' : 'w-9 h-9'
                    }`}
                    style={{
                      backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                      border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                      color: meta.color,
                    }}
                  >
                    <span className="material-symbols-outlined text-[1.125rem]">{meta.icon}</span>
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`text-[0.875rem] font-semibold text-[var(--text)] ${
                        compactMobile
                          ? 'line-clamp-2 break-words [overflow-wrap:anywhere] leading-snug md:line-clamp-none md:truncate md:leading-normal'
                          : 'truncate'
                      }`}
                      title={f.name}
                    >
                      {f.name}
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
                      {meta.label} · {formatFileSize(f.sizeBytes)}
                    </span>
                  </div>
                </div>

                {/* Mobile compact actions (< 768px): View + More menu */}
                {compactMobile && (
                  <div className="flex md:hidden items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      title="Preview file"
                      aria-label={`Preview ${f.name}`}
                      onClick={() =>
                        setPreviewTarget({
                          name: f.name,
                          type: f.type,
                          sizeBytes: f.sizeBytes,
                          loadBlob: (signal) => fetchAttachmentBlob(ideaId, f.id, signal, basePath),
                          onDownload: () => downloadFile(ideaId, f, basePath),
                        })
                      }
                      className="w-11 h-11 inline-flex items-center justify-center rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--tone-cyan)] hover:border-[var(--tone-cyan)] transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 shrink-0"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                        visibility
                      </span>
                    </button>

                    <div
                      ref={isMenuOpen ? openMenuRef : undefined}
                      className="relative shrink-0"
                    >
                      <button
                        type="button"
                        disabled={busy || isDeleting}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        aria-label={`More actions for ${f.name}`}
                        onClick={() => setOpenMenuFileId(isMenuOpen ? null : f.id)}
                        className="w-11 h-11 inline-flex items-center justify-center rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 shrink-0"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                          more_vert
                        </span>
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          aria-label={`Actions for ${f.name}`}
                          className="absolute right-0 top-[calc(100%+0.375rem)] z-40 min-w-[10.5rem] rounded-[0.75rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_14px_32px_-8px_rgba(15,23,42,0.35)] p-1.5 flex flex-col gap-0.5"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            disabled={busy}
                            onClick={() => {
                              setOpenMenuFileId(null);
                              run(() => downloadFile(ideaId, f, basePath));
                            }}
                            className="w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] text-left cursor-pointer disabled:opacity-50"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--tone-teal)]">
                              download
                            </span>
                            <span>Download</span>
                          </button>

                          {canEdit && allowRenameReplace && (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                disabled={busy || isDeleting}
                                onClick={() => {
                                  setOpenMenuFileId(null);
                                  setRenameTarget(f);
                                  setRenameValue(f.name);
                                  setRenameError('');
                                }}
                                className="w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] text-left cursor-pointer disabled:opacity-50"
                              >
                                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--tone-blue)]">
                                  edit
                                </span>
                                <span>Rename</span>
                              </button>

                              <label
                                role="menuitem"
                                className={`w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] text-left cursor-pointer ${
                                  busy || isDeleting ? 'opacity-50 pointer-events-none' : ''
                                }`}
                              >
                                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--tone-violet)]">
                                  swap_horiz
                                </span>
                                <span>Replace</span>
                                <input
                                  type="file"
                                  hidden
                                  accept={ACCEPTED}
                                  disabled={busy || isDeleting}
                                  onChange={(e) => {
                                    setOpenMenuFileId(null);
                                    pick(
                                      e,
                                      (file) => replaceFile(ideaId, f.id, file, basePath),
                                      (file) => `Replaced with "${file.name}"`,
                                    );
                                  }}
                                />
                              </label>
                            </>
                          )}

                          {canDeleteFiles && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy || isDeleting}
                              onClick={() => {
                                setOpenMenuFileId(null);
                                setDeleteError('');
                                setDeleteTarget(f);
                              }}
                              className="w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--danger-text)] hover:bg-[var(--danger-bg)] text-left cursor-pointer disabled:opacity-50"
                            >
                              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                                delete
                              </span>
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Desktop / Tablet actions (768px+ when compactMobile, always when not compactMobile) */}
                <div className={`${compactMobile ? 'hidden md:flex' : 'flex'} items-center gap-1.5 shrink-0`}>
                  <button
                    type="button"
                    disabled={busy}
                    title="Preview file"
                    aria-label={`Preview ${f.name}`}
                    onClick={() =>
                      setPreviewTarget({
                        name: f.name,
                        type: f.type,
                        sizeBytes: f.sizeBytes,
                        loadBlob: (signal) => fetchAttachmentBlob(ideaId, f.id, signal, basePath),
                        onDownload: () => downloadFile(ideaId, f, basePath),
                      })
                    }
                    className={`${iconBtnClass} hover:bg-[color-mix(in_srgb,var(--tone-cyan)_14%,transparent)] hover:border-[var(--tone-cyan)] hover:text-[var(--tone-cyan)]`}
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                      visibility
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    title="Download file"
                    aria-label={`Download ${f.name}`}
                    onClick={() => run(() => downloadFile(ideaId, f, basePath))}
                    className={`${iconBtnClass} hover:bg-[color-mix(in_srgb,var(--tone-teal)_14%,transparent)] hover:border-[var(--tone-teal)] hover:text-[var(--tone-teal)]`}
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                      download
                    </span>
                  </button>

                  {canEdit && allowRenameReplace && (
                    <>
                      <button
                        type="button"
                        disabled={busy || isDeleting}
                        title="Rename file"
                        aria-label={`Rename ${f.name}`}
                        onClick={() => {
                          setRenameTarget(f);
                          setRenameValue(f.name);
                          setRenameError('');
                        }}
                        className={`${iconBtnClass} hover:bg-[color-mix(in_srgb,var(--tone-blue)_14%,transparent)] hover:border-[var(--tone-blue)] hover:text-[var(--tone-blue)]`}
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                          edit
                        </span>
                      </button>

                      <label
                        title="Replace file"
                        aria-label={`Replace ${f.name}`}
                        className={`${iconBtnClass} hover:bg-[color-mix(in_srgb,var(--tone-violet)_14%,transparent)] hover:border-[var(--tone-violet)] hover:text-[var(--tone-violet)] ${
                          busy || isDeleting ? 'opacity-50 pointer-events-none' : ''
                        }`}
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                          swap_horiz
                        </span>
                        <input
                          type="file"
                          hidden
                          accept={ACCEPTED}
                          disabled={busy || isDeleting}
                          onChange={(e) =>
                            pick(
                              e,
                              (file) => replaceFile(ideaId, f.id, file, basePath),
                              (file) => `Replaced with "${file.name}"`,
                            )
                          }
                        />
                      </label>
                    </>
                  )}

                  {canDeleteFiles && (
                    <button
                      type="button"
                      disabled={busy || isDeleting}
                      title="Delete file"
                      aria-label={`Delete ${f.name}`}
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget(f);
                      }}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-[0.5rem] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] hover:brightness-95 transition-[filter,transform] active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger-text)]/40 shrink-0"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                        delete
                      </span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && files.length < MAX_FILES && (
        <label
          className={`w-full rounded-[0.75rem] border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:border-[var(--tone-violet)] hover:bg-[color-mix(in_srgb,var(--tone-violet)_8%,var(--surface-subtle))] flex items-center justify-center gap-2 text-[0.875rem] font-semibold text-[var(--text)] transition-colors cursor-pointer ${
            compactMobile
              ? 'border md:border-2 min-h-[2.75rem] px-3 py-2 md:px-4 md:py-3.5'
              : 'border-2 px-4 py-3.5'
          } ${busy ? 'opacity-55 pointer-events-none' : ''}`}
        >
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.1875rem]"
            style={{ color: 'var(--tone-violet)' }}
          >
            upload_file
          </span>
          <span>Add file</span>
          <span
            className={`${
              compactMobile ? 'hidden md:inline' : 'hidden sm:inline'
            } text-[0.75rem] font-normal text-[var(--text-muted)]`}
          >
            (up to 10 MB · {MAX_FILES - files.length} slot{MAX_FILES - files.length === 1 ? '' : 's'} left)
          </span>
          <input
            type="file"
            hidden
            accept={ACCEPTED}
            disabled={busy}
            onChange={(e) =>
              pick(
                e,
                (file) => uploadFile(ideaId, file, basePath),
                (file) => `Uploaded "${file.name}"`,
              )
            }
          />
        </label>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeleting) {
              setDeleteTarget(null);
              setDeleteError('');
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-attachment-dialog-title"
            className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-[0.625rem] inline-flex items-center justify-center shrink-0 border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]"
                >
                  <span className="material-symbols-outlined text-[1.125rem]">delete</span>
                </span>
                <h3
                  id="delete-attachment-dialog-title"
                  className="font-display text-[1.125rem] font-bold text-[var(--text)]"
                >
                  Delete attachment?
                </h3>
              </div>
              <p className="font-body text-[0.875rem] text-[var(--text-muted)] break-words">
                This will permanently delete{' '}
                <strong className="font-semibold text-[var(--text)]">
                  &ldquo;{deleteTarget.name}&rdquo;
                </strong>
                . This action cannot be undone.
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[0.8125rem] text-[var(--danger-text)] flex items-start gap-1.5 break-words"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1rem] shrink-0 mt-0.5">
                  error
                </span>
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError('');
                }}
                className="!h-10 !min-h-[2.5rem] rounded-[0.625rem]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="!h-10 !min-h-[2.5rem] rounded-[0.625rem] bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)] inline-flex items-center justify-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[1rem] animate-spin"
                    >
                      progress_activity
                    </span>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete</span>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setRenameTarget(null);
              setRenameError('');
            }
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-attachment-dialog-title"
            onSubmit={handleSubmitRename}
            className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-3">
              <h3
                id="rename-attachment-dialog-title"
                className="font-display text-[1.125rem] font-bold text-[var(--text)]"
              >
                Rename file
              </h3>
              <Input
                label="File name"
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => {
                  setRenameValue(e.target.value);
                  if (renameError) setRenameError('');
                }}
                error={renameError || undefined}
                disabled={busy}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setRenameTarget(null);
                  setRenameError('');
                }}
                className="!h-10 !min-h-[2.5rem] rounded-[0.625rem]"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy} className="!h-10 !min-h-[2.5rem] rounded-[0.625rem]">
                Save
              </Button>
            </div>
          </form>
        </div>
      )}

      <AttachmentPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </section>
  );
}
