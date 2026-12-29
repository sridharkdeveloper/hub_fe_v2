import { PageHeader } from './PageHeader';
import React, { useCallback, useEffect, useState } from 'react';
import { ArticleItem, Project, RoleSession } from '../types';
import { EmptyState, StatusChip } from './DesignPrimitives';
import { ConfirmDialogModal } from './DialogModals';

interface ArticlesViewProps {
  articles: ArticleItem[];
  projects: Project[];
  session: RoleSession;
  resetSignal?: number;
  onCreateArticle: (article: Omit<ArticleItem, 'id' | 'publishedAt'>) => void;
  onArchiveArticle: (articleId: string) => void;
  onOpenProject: (projectId: string) => void;
}

const CATEGORIES: ArticleItem['category'][] = [
  'AI Evolution',
  'Release Update',
  'Architecture Note',
  'Retrospective',
];

export function ArticlesView({
  articles,
  projects,
  session,
  resetSignal = 0,
  onCreateArticle,
  onArchiveArticle,
  onOpenProject,
}: ArticlesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ArticleItem['category']>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!resetSignal) return;
    setSearchQuery('');
    setCategoryFilter('All');
    setModalOpen(false);
    setConfirmDiscardOpen(false);
  }, [resetSignal]);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<ArticleItem['category']>('AI Evolution');
  const [projectId, setProjectId] = useState('');
  const [tagsText, setTagsText] = useState('Mute Me, LLM');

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

  const visibleArticles = articles.filter((a) => !a.isArchived);
  const q = searchQuery.trim().toLowerCase();
  const filtered = visibleArticles.filter((art) => {
    const matchesCat = categoryFilter === 'All' || art.category === categoryFilter;
    const matchesQuery =
      !q ||
      art.title.toLowerCase().includes(q) ||
      art.summary.toLowerCase().includes(q) ||
      art.content.toLowerCase().includes(q) ||
      art.authorName.toLowerCase().includes(q);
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

  return (
    <div className="space-y-6">
      <PageHeader
        icon="article"
        title="Articles & AI Evolution Updates"
        subtitle={<>Mute Me digests, model upgrade advisories, architecture briefs, and closure
            retrospectives.</>}
      >
          <div className="relative">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles or authors..."
              aria-label="Search articles"
              className="pl-9 pr-4 py-2 w-full sm:w-64 rounded-lg bg-surface border border-line text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-lg">edit_note</span>
            <span>Publish Update</span>
          </button>
      </PageHeader>

      <div className="segmented-tabs" role="tablist">
        {(['All', ...CATEGORIES] as const).map((cat) => {
          const count =
            cat === 'All'
              ? visibleArticles.length
              : visibleArticles.filter((a) => a.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-nav-active-bg text-nav-active-ink border border-brand/45 font-semibold'
                  : 'bg-surface border border-line text-ink-muted hover:text-ink'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="article"
          title="No articles found"
          description="Publish an update or clear your search filter."
          actionLabel="Publish Update"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((art) => {
            const linkedProject = art.projectId
              ? projects.find((p) => p.id === art.projectId)
              : undefined;
            return (
              <article key={art.id} className="pm-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm font-label">
                    <div className="flex items-center gap-2">
                      <StatusChip tone="brand" label={art.category} />
                      <span className="text-ink-muted">{art.authorTeam}</span>
                    </div>
                    <span className="text-ink-muted tabular-nums">{art.publishedAt}</span>
                  </div>

                  <h2 className="font-headline text-title-md text-ink">{art.title}</h2>
                  <p className="font-label text-body-sm font-medium text-ink">{art.summary}</p>
                  <p className="font-body text-body-sm text-ink-muted">{art.content}</p>
                </div>

                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  <p className="font-body text-[12px] text-ink-muted">
                    By <strong className="text-ink">{art.authorName}</strong>
                    {linkedProject && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => onOpenProject(linkedProject.id)}
                          className="text-brand-ink font-label font-semibold hover:underline"
                        >
                          {linkedProject.name}
                        </button>
                      </>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={() => onArchiveArticle(art.id)}
                    className="px-2.5 py-1 rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink font-label text-label-sm"
                  >
                    Archive
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="addArticleModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={requestClose}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-lg p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="addArticleModalTitle" className="font-headline text-headline-md text-ink">
                Publish AI Evolution Update
              </h2>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close modal"
                className="inline-flex items-center justify-center min-h-[2.75rem] min-w-[2.75rem] p-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block font-label text-label-sm text-ink mb-1">Title</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-ink mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ArticleItem['category'])}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-ink mb-1">
                    Related Project (Optional)
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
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
                <label className="block font-label text-label-sm text-ink mb-1">
                  Executive Summary
                </label>
                <input
                  type="text"
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-ink mb-1">Full Update</label>
                <textarea
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-ink mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={requestClose}
                  className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title="Discard unsaved article?"
        message="You have unsaved changes in this update. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </div>
  );
}
