import { useEffect, useRef, useState } from 'react';
import {
  createIdeaChangeRequest,
  type CreateIdeaChangeRequestResult,
} from '../services/adminIdeasService';
import type { IdeaItem } from '../types';
import { ConfirmDialogModal } from './DialogModals';

const REQUEST_CHANGES_MIN_HEIGHT_PX = 200;
const REQUEST_CHANGES_MAX_HEIGHT_PX = 380;

interface RequestChangesModalProps {
  isOpen: boolean;
  idea: IdeaItem | null;
  fallbackSenderName?: string;
  onClose: () => void;
  onSuccess: (created: CreateIdeaChangeRequestResult, message: string) => void;
}

export function RequestChangesModal({
  isOpen,
  idea,
  fallbackSenderName = 'Admin',
  onClose,
  onSuccess,
}: RequestChangesModalProps) {
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const submittingRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const activeIdeaId = idea?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setMessage('');
    setError(null);
    setSubmitting(false);
    setConfirmDiscardOpen(false);
    submittingRef.current = false;
  }, [isOpen, activeIdeaId]);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, activeIdeaId]);

  useEffect(() => {
    if (!isOpen) return;
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.max(
      REQUEST_CHANGES_MIN_HEIGHT_PX,
      Math.min(el.scrollHeight, REQUEST_CHANGES_MAX_HEIGHT_PX),
    );
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > REQUEST_CHANGES_MAX_HEIGHT_PX ? 'auto' : 'hidden';
  }, [isOpen, message]);

  useEffect(() => {
    if (!isOpen || confirmDiscardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        e.preventDefault();
        if (message.trim().length > 0) {
          setConfirmDiscardOpen(true);
        } else {
          setError(null);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, confirmDiscardOpen, message, onClose]);

  const attemptClose = () => {
    if (submittingRef.current) return;
    if (message.trim().length > 0) {
      setConfirmDiscardOpen(true);
      return;
    }
    setError(null);
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!idea || submittingRef.current || submitting) return;
    const trimmed = message.trim();
    if (!trimmed) {
      setError('Please enter the changes requested.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createIdeaChangeRequest(idea.id, trimmed, {
        fallbackSenderName,
      });
      setConfirmDiscardOpen(false);
      setMessage('');
      onSuccess(created, trimmed);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create change request.',
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!isOpen || !idea) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="requestChangesDialogTitle"
        className="fixed inset-0 z-[60] bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
        onClick={attemptClose}
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          onClick={(e) => e.stopPropagation()}
          className="pm-modal-surface w-full max-w-[640px] max-h-[90vh] flex flex-col rounded-xl p-6 space-y-4 overflow-y-auto"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                id="requestChangesDialogTitle"
                className="font-headline text-title-md text-ink"
              >
                Request Changes
              </h3>
              <p
                className="font-label text-label-sm font-semibold text-ink truncate mt-1"
                title={idea.title}
              >
                {idea.title}
              </p>
              <p className="font-body text-body-sm text-ink-muted mt-1">
                The submitter will be notified and can edit the idea and reply in this thread.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={attemptClose}
              aria-label="Close request changes dialog"
              className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="requestChangesMessageInput"
              className="block font-label text-label-sm font-semibold text-ink"
            >
              Message to submitter
            </label>
            <textarea
              ref={inputRef}
              id="requestChangesMessageInput"
              rows={8}
              value={message}
              disabled={submitting}
              onChange={(e) => {
                setMessage(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (message.trim() && !submittingRef.current) {
                    void handleSubmit();
                  }
                }
              }}
              placeholder="Describe the changes or clarifications needed..."
              className="w-full min-h-[200px] px-3.5 py-2.5 rounded-lg border border-line bg-surface-subtle text-body-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 resize-none disabled:opacity-60"
            />
            <p className="font-body text-[12px] text-ink-subtle">
              Press Ctrl+Enter (Cmd+Enter on Mac) to send. Enter adds a new line.
            </p>
            {error && (
              <p role="alert" className="font-body text-[12px] text-breached-ink">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={attemptClose}
              className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!message.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-risk-border bg-risk-bg text-risk-ink hover:opacity-90 font-label text-label-md font-semibold transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
                />
              )}
              <span>{submitting ? 'Sending...' : 'Send Change Request'}</span>
            </button>
          </div>
        </form>
      </div>

      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        zIndexClass="z-[70]"
        title="Discard change request?"
        message="Your message hasn't been sent yet. If you close this dialog, your typed text will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          setMessage('');
          setError(null);
          onClose();
        }}
      />
    </>
  );
}
