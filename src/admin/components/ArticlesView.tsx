import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArticleItem, Project, RoleSession } from '../types';
import { getInitials } from '../utils/workflow';
import { ConfirmDialogModal } from './DialogModals';
import { PageHeader } from './PageHeader';

interface ArticlesViewProps {
  articles: ArticleItem[];
  projects: Project[];
  session: RoleSession;
  resetSignal?: number;
  onCreateArticle: (article: Omit<ArticleItem, 'id' | 'publishedAt'>) => void;
  onArchiveArticle: (articleId: string) => void;
  onOpenProject: (projectId: string) => void;
}

type ArticleTab = 'all' | 'mine';

const CATEGORIES: readonly ArticleItem['category'][] = [
  'AI Evolution',
  'Release Update',
  'Architecture Note',
  'Retrospective',
];

const TITLE_MAX_LENGTH = 120;
const EXCERPT_MAX_LENGTH = 160;

const AUTHOR_AVATAR_TONES = [
  'var(--tone-teal)',
  'var(--tone-violet)',
  'var(--tone-blue)',
  'var(--tone-cyan)',
  'var(--tone-amber)',
  'var(--tone-green)',
] as const;

function getCategoryAccentColor(category: ArticleItem['category']): string {
  switch (category) {
    case 'AI Evolution':
      return 'var(--tone-violet)';
    case 'Release Update':
      return 'var(--tone-teal)';
    case 'Architecture Note':
      return 'var(--tone-cyan)';
    case 'Retrospective':
    default:
      return 'var(--tone-amber)';
  }
}

function getCategoryBadgeStyle(category: ArticleItem['category']): CSSProperties {
  const tone = getCategoryAccentColor(category);
  return {
    backgroundColor: `color-mix(in srgb, ${tone} 15%, transparent)`,
    borderColor: `color-mix(in srgb, ${tone} 34%, transparent)`,
    color: tone,
  };
}

function getAuthorAvatarTone(name: string): string {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AUTHOR_AVATAR_TONES[hash % AUTHOR_AVATAR_TONES.length];
}

function estimateReadMinutes(content: string, summary: string): number {
  const words = `${summary} ${content}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function AuthorAvatar({ name }: { name: string }) {
  const tone = getAuthorAvatarTone(name);
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-full border text-[0.6875rem] font-bold inline-flex items-center justify-center shrink-0 select-none"
      style={{
        backgroundColor: `color-mix(in srgb, ${tone} 16%, transparent)`,
        borderColor: `color-mix(in srgb, ${tone} 36%, transparent)`,
        color: tone,
      }}
    >
      {getInitials(name)}
    </span>
  );
}

interface FilterTabItem {
  key: ArticleTab;
  label: string;
  icon: string;
  count: number;
  accentColor: string;
}

function ArticleFilterTabs({
  tabs,
  activeKey,
  onChange,
}: {
  tabs: readonly FilterTabItem[];
  activeKey: ArticleTab;
  onChange: (key: ArticleTab) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeTab = tabs.find((t) => t.key === activeKey);
  const activeAccent = activeTab?.accentColor ?? 'var(--tone-teal)';

  const measureThumb = useCallback(() => {
    const activeEl = tabRefs.current[activeKey];
    if (!activeEl) {
      setThumb((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    setThumb({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    measureThumb();
  }, [measureThumb, tabs]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const handleResize = () => measureThumb();
    window.addEventListener('resize', handleResize);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureThumb());
      observer.observe(track);
      Object.values(tabRefs.current).forEach((el) => {
        if (el) observer?.observe(el);
      });
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [measureThumb, tabs]);

  const thumbStyle = {
    transform: `translateX(${thumb.left}px)`,
    width: `${thumb.width}px`,
    opacity: thumb.ready ? 1 : 0,
    '--thumb-accent': activeAccent,
  } as CSSProperties;

  return (
    <div className="w-full min-w-0">
      {/* Mobile (< md): 2-column grid matching User Dashboard */}
      <div
        role="tablist"
        aria-label="Filter articles view"
        className="grid md:hidden grid-cols-2 gap-1.5 p-1.5 rounded-[0.875rem] bg-surface-subtle border border-line w-full min-w-0"
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const tileStyle = isActive
            ? ({ '--thumb-accent': tab.accentColor, color: tab.accentColor } as CSSProperties)
            : undefined;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              style={tileStyle}
              className={`min-h-[2.75rem] w-full px-2 py-1.5 rounded-[0.625rem] inline-flex items-center justify-between gap-1.5 text-left cursor-pointer transition-colors duration-150 min-w-0 ${
                isActive
                  ? 'segmented-thumb font-semibold'
                  : 'bg-surface/55 border border-transparent text-ink-muted font-medium hover:bg-surface/80 hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-[0.4375rem] inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                    color: tab.accentColor,
                  }}
                >
                  <span className="material-symbols-outlined text-[0.9375rem]">{tab.icon}</span>
                </span>
                <span className="text-[0.75rem] leading-[1.2] break-words min-w-0">{tab.label}</span>
              </span>
              <span
                className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums shrink-0 ${
                  isActive ? '' : 'bg-surface/80 text-ink-muted border-line'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                        color: tab.accentColor,
                        borderColor: `color-mix(in srgb, ${tab.accentColor} 36%, transparent)`,
                      }
                    : undefined
                }
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tablet & Desktop (md+): sliding segmented thumb */}
      <div
        ref={trackRef}
        role="tablist"
        aria-label="Filter articles view"
        className="relative hidden md:inline-flex items-center h-[2.75rem] max-w-full p-[4px] rounded-[0.875rem] bg-surface-subtle border border-line overflow-x-auto flex-nowrap no-scrollbar"
      >
        <span
          aria-hidden="true"
          className="segmented-thumb pointer-events-none absolute top-[4px] bottom-[4px] left-0 rounded-[0.625rem] transition-[transform,width,border-color,box-shadow,opacity] duration-200 ease-out motion-reduce:transition-none"
          style={thumbStyle}
        />
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              style={isActive ? { color: tab.accentColor } : undefined}
              className={`relative z-10 inline-flex items-center gap-2 h-full pl-1.5 pr-3 rounded-[0.625rem] text-[0.8125rem] leading-none whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                isActive ? 'font-semibold' : 'text-ink-muted font-medium hover:text-ink'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                  color: tab.accentColor,
                }}
              >
                <span className="material-symbols-outlined text-[1rem]">{tab.icon}</span>
              </span>
              <span>{tab.label}</span>
              <span
                className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums ${
                  isActive ? '' : 'bg-surface/75 text-ink-muted border-line'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                        color: tab.accentColor,
                        borderColor: `color-mix(in srgb, ${tab.accentColor} 36%, transparent)`,
                      }
                    : undefined
                }
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ArticlesView({
  articles,
  projects,
  session,
  resetSignal = 0,
  onCreateArticle,
  onArchiveArticle,
  onOpenProject,
}: ArticlesViewProps) {
  const modalTitleId = useId();
  const modalSubtitleId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [viewTab, setViewTab] = useState<ArticleTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ArticleItem['category']>('All');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArticleItem | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<ArticleItem['category']>('AI Evolution');
  const [projectId, setProjectId] = useState('');
  const [tagsText, setTagsText] = useState('Mute Me, LLM');

  useEffect(() => {
    if (!resetSignal) return;
    setViewTab('all');
    setSearchQuery('');
    setCategoryFilter('All');
    setSelectedArticleId(null);
    setCopiedArticleId(null);
    setArchiveTarget(null);
    setModalOpen(false);
    setConfirmDiscardOpen(false);
  }, [resetSignal]);

  const visibleArticles = articles.filter((a) => !a.isArchived);
  const sessionEmailLower = session.userEmail.trim().toLowerCase();
  const myArticles = visibleArticles.filter(
    (a) => a.authorEmail.trim().toLowerCase() === sessionEmailLower,
  );

  // Clear reader selection if article was archived or removed
  useEffect(() => {
    if (selectedArticleId && !visibleArticles.some((a) => a.id === selectedArticleId)) {
      setSelectedArticleId(null);
    }
  }, [selectedArticleId, visibleArticles]);

  const isDirty = Boolean(
    title.trim() ||
      summary.trim() ||
      content.trim() ||
      projectId ||
      category !== 'AI Evolution' ||
      tagsText !== 'Mute Me, LLM',
  );

  const resetForm = useCallback(() => {
    setTitle('');
    setSummary('');
    setContent('');
    setCategory('AI Evolution');
    setProjectId('');
    setTagsText('Mute Me, LLM');
    if (bodyTextareaRef.current) {
      bodyTextareaRef.current.style.height = '';
    }
  }, []);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
    } else {
      setModalOpen(false);
    }
  }, [isDirty]);

  const handleConfirmDiscard = () => {
    resetForm();
    setConfirmDiscardOpen(false);
    setModalOpen(false);
  };

  useEffect(() => {
    if (!modalOpen || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [modalOpen, isDirty]);

  useEffect(() => {
    if (!modalOpen || confirmDiscardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, confirmDiscardOpen, requestClose]);

  useEffect(() => {
    if (!modalOpen) return;
    const el = bodyTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [content, modalOpen]);

  const tabArticles = viewTab === 'mine' ? myArticles : visibleArticles;
  const q = searchQuery.trim().toLowerCase();
  const filtered = tabArticles.filter((art) => {
    const matchesCat = categoryFilter === 'All' || art.category === categoryFilter;
    const matchesQuery =
      !q ||
      art.title.toLowerCase().includes(q) ||
      art.summary.toLowerCase().includes(q) ||
      art.content.toLowerCase().includes(q) ||
      art.authorName.toLowerCase().includes(q) ||
      art.authorTeam.toLowerCase().includes(q) ||
      art.tags.some((tag) => tag.toLowerCase().includes(q));
    return matchesCat && matchesQuery;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim() || !content.trim()) return;
    onCreateArticle({
      title: title.trim(),
      summary: summary.trim(),
      content: content.trim(),
      category,
      projectId: projectId || undefined,
      authorName: session.userName,
      authorEmail: session.userEmail,
      authorTeam: session.functionalTeam,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    resetForm();
    setConfirmDiscardOpen(false);
    setModalOpen(false);
  };

  const handleShareArticle = async (art: ArticleItem) => {
    const shareText = `${art.title}\n\n${art.summary}\n\nShared from AI Hub`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
    setCopiedArticleId(art.id);
  };

  const handleConfirmArchive = () => {
    if (!archiveTarget) return;
    const targetId = archiveTarget.id;
    setArchiveTarget(null);
    if (selectedArticleId === targetId) {
      setSelectedArticleId(null);
    }
    onArchiveArticle(targetId);
  };

  const selectedArticle = selectedArticleId
    ? visibleArticles.find((a) => a.id === selectedArticleId) ?? null
    : null;

  const renderComposerModal = () =>
    modalOpen ? (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={modalTitleId}
        aria-describedby={modalSubtitleId}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-backdrop backdrop-blur-[2px]"
        onClick={(event) => {
          if (event.target === event.currentTarget) requestClose();
        }}
      >
        <div
          className="relative flex flex-col w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90dvh] sm:max-w-[720px] rounded-t-[1rem] sm:rounded-[1rem] pm-modal-surface overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Header */}
          <div className="shrink-0 flex items-start justify-between gap-4 px-5 py-4 sm:px-6 border-b border-line bg-surface">
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2
                id={modalTitleId}
                className="font-display text-[1.25rem] sm:text-[1.375rem] leading-[1.25] font-bold text-ink"
              >
                Publish AI Evolution Update
              </h2>
              <p
                id={modalSubtitleId}
                className="font-body text-[0.875rem] text-ink-muted truncate"
              >
                Share evolution briefs, release notes, or architecture insights with the hub
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close modal"
              className="min-w-[2.75rem] min-h-[2.75rem] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[0.625rem] text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[1.375rem]">close</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:gap-5 no-scrollbar">
              {/* Slim Info Banner */}
              <div className="rounded-[0.625rem] bg-surface-subtle border border-line px-3.5 py-2.5 flex items-center gap-2 text-[0.8125rem] sm:text-[0.875rem] text-ink-muted">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[1rem] text-brand-ink shrink-0"
                >
                  info
                </span>
                <span>
                  Published directly to the team feed. Articles remain separate from ideas and projects.
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="font-label text-label-md text-ink">Title *</label>
                  <span className="font-body text-[0.75rem] text-ink-muted tabular-nums">
                    {title.length}/{TITLE_MAX_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={TITLE_MAX_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Hybrid Reranking Cuts RAG Hallucinations"
                  className="w-full h-11 px-3.5 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-label text-label-md text-ink mb-1.5">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ArticleItem['category'])}
                    className="w-full h-11 px-3 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-md text-ink mb-1.5">
                    Related Project (Optional)
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full h-11 px-3 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                  >
                    <option value="">General AI Hub Update</option>
                    {projects
                      .filter((p) => !p.isArchived)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="font-label text-label-md text-ink">Content *</label>
                  <span className="font-body text-[0.75rem] text-ink-muted tabular-nums">
                    {content.length} chars
                  </span>
                </div>
                <textarea
                  ref={bodyTextareaRef}
                  rows={6}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write your full article, benchmarks, or architectural takeaways..."
                  className="w-full min-h-[10rem] px-3.5 py-2.5 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none resize-none overflow-hidden"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="font-label text-label-md text-ink">
                    Executive Summary *
                  </label>
                  <span className="font-body text-[0.75rem] text-ink-muted tabular-nums">
                    {summary.length}/{EXCERPT_MAX_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={EXCERPT_MAX_LENGTH}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Concise summary displayed on the article card"
                  className="w-full h-11 px-3.5 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-ink mb-1.5">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="RAG, Benchmarks, Architecture"
                  className="w-full h-11 px-3.5 rounded-[0.625rem] border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-6 sm:py-4 border-t border-line bg-surface">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[2.75rem] px-5 py-2 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors"
              >
                Publish Update
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

  const renderDialogs = () => (
    <>
      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title="Discard unsaved article?"
        message="You have unsaved changes in this update. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />

      <ConfirmDialogModal
        isOpen={Boolean(archiveTarget)}
        title="Archive this article?"
        message={
          archiveTarget
            ? `"${archiveTarget.title}" will be archived and removed from the active feed.`
            : ''
        }
        confirmLabel="Archive"
        cancelLabel="Cancel"
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </>
  );

  // Dedicated Article Reader / Detail View (matching User Dashboard UX)
  if (selectedArticle) {
    const linkedProject = selectedArticle.projectId
      ? projects.find((p) => p.id === selectedArticle.projectId)
      : undefined;
    const categoryAccent = getCategoryAccentColor(selectedArticle.category);
    const readMinutes = estimateReadMinutes(selectedArticle.content, selectedArticle.summary);
    const isCopied = copiedArticleId === selectedArticle.id;

    return (
      <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-3 md:gap-6 min-w-0 pb-20 md:pb-0">
        {/* Mobile Action Row (< md) */}
        <div className="flex md:hidden items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setSelectedArticleId(null);
              setCopiedArticleId(null);
            }}
            className="min-h-[2.75rem] px-3 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-subtle shrink-0"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-ink-muted">
              arrow_back
            </span>
            <span>Articles</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Archive article"
              title="Archive article"
              onClick={() => setArchiveTarget(selectedArticle)}
              className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink shadow-[var(--token-shadow-card)] hover:brightness-95 shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                archive
              </span>
            </button>
            <button
              type="button"
              aria-label="Publish update"
              title="Publish update"
              onClick={() => setModalOpen(true)}
              className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] hover:bg-surface-subtle shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.25rem]">
                add
              </span>
            </button>
          </div>
        </div>

        {/* Tablet & Desktop Action Row (md+) */}
        <div className="hidden md:flex items-center justify-between gap-3 flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => {
              setSelectedArticleId(null);
              setCopiedArticleId(null);
            }}
            className="min-h-[2.5rem] px-3.5 py-2 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 font-label text-label-md font-semibold hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-[1rem] text-ink-muted" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Articles</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setArchiveTarget(selectedArticle)}
              className="min-h-[2.5rem] px-3.5 py-2 rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink inline-flex items-center gap-1.5 font-label text-label-md font-semibold hover:brightness-95 transition-all"
            >
              <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                archive
              </span>
              <span>Archive</span>
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="min-h-[2.5rem] px-3.5 py-2 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 font-label text-label-md font-semibold hover:bg-surface-subtle transition-colors"
            >
              <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                add
              </span>
              <span>Publish Update</span>
            </button>
          </div>
        </div>

        <article className="rounded-[0.75rem] sm:rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] overflow-hidden flex flex-col min-w-0">
          <div
            aria-hidden="true"
            className="h-[3px] w-full shrink-0"
            style={{ backgroundColor: categoryAccent }}
          />

          <div className="p-4 md:p-6 lg:p-8 flex flex-col gap-4 md:gap-5 min-w-0">
            <div className="flex flex-col gap-2 md:gap-2.5 min-w-0">
              {/* Mobile chips (< md) */}
              <div className="flex md:hidden items-center gap-1.5 flex-wrap min-w-0">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                  style={getCategoryBadgeStyle(selectedArticle.category)}
                >
                  {selectedArticle.category}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold bg-surface-subtle border border-line text-ink-muted">
                  {selectedArticle.authorTeam}
                </span>
              </div>

              {/* Desktop inline metadata (md+) */}
              <div className="hidden md:flex items-center gap-2 text-[0.8125rem] text-ink-muted flex-wrap min-w-0">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                  style={getCategoryBadgeStyle(selectedArticle.category)}
                >
                  {selectedArticle.category}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold bg-surface-subtle border border-line text-ink-muted">
                  {selectedArticle.authorTeam}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  By <span className="font-medium text-ink">{selectedArticle.authorName}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{selectedArticle.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{readMinutes} min read</span>
              </div>

              <h1 className="font-display text-[1.25rem] md:text-[clamp(1.375rem,2vw+0.7rem,1.875rem)] leading-[1.22] md:leading-[1.2] font-extrabold text-ink break-words">
                {selectedArticle.title}
              </h1>

              {/* Mobile author / date / read time (< md) */}
              <div className="flex md:hidden items-center gap-x-2.5 gap-y-1 flex-wrap text-[0.8125rem] text-ink-muted min-w-0">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <AuthorAvatar name={selectedArticle.authorName} />
                  <span className="font-medium text-ink truncate">
                    {selectedArticle.authorName}
                  </span>
                </span>
                <span className="tabular-nums">{selectedArticle.publishedAt}</span>
                <span className="tabular-nums">{readMinutes} min read</span>
              </div>

              {selectedArticle.summary && (
                <p className="font-body text-[0.9375rem] md:text-body-lg text-ink-muted leading-[1.55] break-words">
                  {selectedArticle.summary}
                </p>
              )}
            </div>

            {selectedArticle.content && (
              <div className="font-body text-[0.9375rem] md:text-body-lg text-ink leading-[1.65] md:leading-[1.75] whitespace-pre-line break-words max-w-3xl">
                {selectedArticle.content}
              </div>
            )}

            {selectedArticle.tags.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-1 text-[0.8125rem] text-ink-muted">
                {selectedArticle.tags.map((tag, i) => (
                  <React.Fragment key={tag}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <span className="font-label font-medium">#{tag}</span>
                  </React.Fragment>
                ))}
              </div>
            )}

            {linkedProject && (
              <div className="rounded-[0.75rem] bg-surface-subtle border border-line p-3 md:p-4 flex items-center justify-between gap-3 flex-wrap min-w-0">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[0.8125rem] font-semibold text-ink-muted">
                    Related Project
                  </span>
                  <span className="text-[0.9375rem] font-semibold text-ink truncate max-w-full">
                    {linkedProject.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProject(linkedProject.id)}
                  className="min-h-[2.75rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] bg-surface border border-line text-[0.875rem] font-semibold text-brand-ink hover:border-brand transition-colors shrink-0"
                >
                  <span>Open project</span>
                  <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            )}

            <p className="text-[0.8125rem] text-ink-muted">
              Articles are separate from ideas and never become a project.
            </p>

            <div className="flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-line flex-wrap">
              <button
                type="button"
                onClick={() => handleShareArticle(selectedArticle)}
                className="min-h-[2.75rem] md:min-h-[2.5rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                  {isCopied ? 'check' : 'share'}
                </span>
                <span>{isCopied ? 'Copied to share' : 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={() => setArchiveTarget(selectedArticle)}
                className="min-h-[2.75rem] md:min-h-[2.5rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink font-label text-label-md font-medium transition-colors"
              >
                <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                  archive
                </span>
                <span>Archive</span>
              </button>
            </div>
          </div>
        </article>

        {renderComposerModal()}
        {renderDialogs()}
      </div>
    );
  }

  const tabs: FilterTabItem[] = [
    {
      key: 'all',
      label: 'Published',
      icon: 'public',
      count: visibleArticles.length,
      accentColor: 'var(--tone-teal)',
    },
    {
      key: 'mine',
      label: 'My updates',
      icon: 'edit_note',
      count: myArticles.length,
      accentColor: 'var(--tone-violet)',
    },
  ];

  const hasActiveFilters = Boolean(searchQuery.trim()) || categoryFilter !== 'All';

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-4 sm:gap-6 min-w-0 pb-20 md:pb-0">
      <PageHeader
        icon="article"
        title="Articles"
        subtitle="Read team AI evolution digests, release updates, architecture briefs, and closure retrospectives. Articles stay separate from ideas and never become projects."
      >
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap shadow-[var(--token-shadow-card)]"
        >
          <span className="material-symbols-outlined text-[1.125rem]" aria-hidden="true">
            edit_square
          </span>
          <span>Publish Update</span>
        </button>
      </PageHeader>

      {/* Toolbar: Segmented Tabs, Full-Width SearchBox, Category Chips */}
      <section className="flex flex-col gap-3 sm:gap-4 min-w-0">
        <ArticleFilterTabs
          tabs={tabs}
          activeKey={viewTab}
          onChange={(nextTab) => {
            setViewTab(nextTab);
            setSelectedArticleId(null);
          }}
        />

        {/* Full-width SearchBox matching User Dashboard */}
        <div className="group relative flex items-center w-full h-11 min-h-[2.75rem] rounded-[0.75rem] bg-surface border border-line shadow-[var(--token-shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-line-strong focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/25">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.125rem] text-ink-muted group-focus-within:text-brand-ink transition-colors duration-150 absolute left-3.5 pointer-events-none"
          >
            search
          </span>

          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search articles, authors, or tags..."
            aria-label="Search articles, authors, or tags"
            className="search-box-input w-full h-full bg-transparent pl-10 pr-2 font-body text-[1rem] sm:text-[0.9375rem] text-ink placeholder:text-ink-subtle focus:outline-none"
          />

          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="mr-1.5 w-8 h-8 rounded-[0.5rem] inline-flex items-center justify-center text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                close
              </span>
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div
          role="group"
          aria-label="Filter by category"
          className="flex items-center gap-2 flex-wrap"
        >
          <button
            type="button"
            aria-pressed={categoryFilter === 'All'}
            onClick={() => setCategoryFilter('All')}
            className={`min-h-[2.5rem] sm:min-h-[2.125rem] px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors ${
              categoryFilter === 'All'
                ? 'bg-brand-tint border-brand/45 text-brand-tint-ink'
                : 'bg-surface border-line text-ink-muted hover:text-ink hover:bg-surface-hover'
            }`}
          >
            All topics
          </button>

          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            const tone = getCategoryAccentColor(cat);
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategoryFilter(active ? 'All' : cat)}
                style={
                  active
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tone} 16%, transparent)`,
                        borderColor: `color-mix(in srgb, ${tone} 42%, transparent)`,
                        color: tone,
                      }
                    : undefined
                }
                className={`min-h-[2.5rem] sm:min-h-[2.125rem] px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors ${
                  active
                    ? ''
                    : 'bg-surface border-line text-ink-muted hover:text-ink hover:bg-surface-hover'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Articles CardGrid (1 col mobile, 2 cols tablet, 3 cols desktop) */}
      {filtered.length === 0 ? (
        <div className="rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] p-8 sm:p-12 text-center flex flex-col items-center gap-3">
          <span
            aria-hidden="true"
            className="w-14 h-14 rounded-[1rem] border inline-flex items-center justify-center mb-1"
            style={{
              backgroundColor: `color-mix(in srgb, ${
                viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)'
              } 16%, transparent)`,
              borderColor: `color-mix(in srgb, ${
                viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)'
              } 34%, transparent)`,
              color: viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)',
            }}
          >
            <span className="material-symbols-outlined text-[1.75rem]">
              {viewTab === 'mine' ? 'edit_note' : 'public'}
            </span>
          </span>

          <h2 className="font-headline text-[1.125rem] leading-[1.3] font-bold text-ink">
            {viewTab === 'mine'
              ? 'No updates authored by you match this view'
              : 'No articles match this view'}
          </h2>

          <p className="font-body text-[0.9375rem] leading-[1.5] text-ink-muted max-w-md text-pretty">
            {hasActiveFilters
              ? 'Clear your search or topic filter, or publish a new update for the team.'
              : 'Share AI evolution briefs, architecture notes, or release updates with your team.'}
          </p>

          <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('All');
                }}
                className="min-h-[2.75rem] px-5 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[1.125rem]" aria-hidden="true">
                  refresh
                </span>
                <span>Reset filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="min-h-[2.75rem] px-5 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[1.125rem]" aria-hidden="true">
                  edit_square
                </span>
                <span>Publish Update</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))] gap-3.5 sm:gap-6 min-w-0">
            {filtered.map((art, idx) => {
              const linkedProject = art.projectId
                ? projects.find((p) => p.id === art.projectId)
                : undefined;
              const categoryAccent = getCategoryAccentColor(art.category);
              const staggerMs = Math.min(idx, 8) * 35;
              const cardStyle = {
                animationDelay: `${staggerMs}ms`,
                '--card-accent': categoryAccent,
              } as CSSProperties;

              return (
                <div
                  key={art.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedArticleId(art.id);
                    setCopiedArticleId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedArticleId(art.id);
                      setCopiedArticleId(null);
                    }
                  }}
                  style={cardStyle}
                  className="content-card card-fade-in group relative cursor-pointer rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] overflow-hidden flex flex-col text-left min-w-0 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                >
                  {/* Thin 3px top accent bar colored by category */}
                  <div
                    aria-hidden="true"
                    className="h-[3px] w-full shrink-0"
                    style={{ backgroundColor: categoryAccent }}
                  />

                  <div className="p-4 sm:p-5 flex flex-col flex-1 gap-4 min-w-0">
                    <div className="flex flex-col gap-2 min-w-0 w-full">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                          style={getCategoryBadgeStyle(art.category)}
                        >
                          {art.category}
                        </span>
                        <span className="text-[0.75rem] text-ink-muted truncate">
                          {art.authorTeam}
                        </span>
                        <span className="text-[0.75rem] text-ink-muted tabular-nums ml-auto">
                          {art.publishedAt}
                        </span>
                      </div>

                      <h2 className="font-headline text-[1.0625rem] leading-[1.35] font-bold text-ink line-clamp-2 break-words">
                        {art.title}
                      </h2>

                      <p className="font-body text-[0.875rem] leading-[1.55] text-ink-muted line-clamp-3 break-words">
                        {art.summary}
                      </p>

                      {linkedProject && (
                        <div className="pt-1 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProject(linkedProject.id);
                            }}
                            className="inline-flex items-center gap-1.5 text-[0.75rem] font-label font-semibold text-brand-ink hover:underline max-w-full min-w-0"
                          >
                            <span
                              className="material-symbols-outlined text-[0.9375rem] shrink-0"
                              aria-hidden="true"
                            >
                              rocket_launch
                            </span>
                            <span className="truncate">{linkedProject.name}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Pinned footer for equal-height alignment */}
                    <div className="mt-auto pt-3 border-t border-line flex items-center justify-between gap-2 text-[0.8125rem] text-ink-muted min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <AuthorAvatar name={art.authorName} />
                        <span className="truncate font-medium text-ink">{art.authorName}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setArchiveTarget(art);
                          }}
                          aria-label={`Archive ${art.title}`}
                          title="Archive article"
                          className="inline-flex items-center justify-center min-h-[2rem] h-8 w-8 rounded-[0.5rem] text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                            archive
                          </span>
                        </button>

                        <span className="inline-flex items-center gap-0.5 pl-1 font-semibold text-brand-ink">
                          <span>Read</span>
                          <span
                            aria-hidden="true"
                            className="material-symbols-outlined text-[0.95rem] transition-transform duration-150 group-hover:translate-x-1"
                          >
                            arrow_forward
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col items-center justify-center pt-2 pb-4">
            <p className="text-[0.8125rem] text-ink-muted">
              You have reached the end of the list.
            </p>
          </div>
        </>
      )}

      {renderComposerModal()}
      {renderDialogs()}
    </div>
  );
}
