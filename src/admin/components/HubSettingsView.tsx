import { PageHeader } from './PageHeader';
import React, { useEffect, useRef, useState } from 'react';
import { Dropdown } from '../../shared/components/Dropdown';
import { AI_HUB_LOGO_URL, STAGES } from '../data/seedData';
import { HubSettings, Project, StageDefinition, StageId } from '../types';
import { ALLOWED_EMAIL_DOMAINS, getAllowedDomainError } from '../utils/workflow';

interface HubSettingsViewProps {
  settings: HubSettings;
  projects: Project[];
  stages?: StageDefinition[];
  onSaveSettings: (next: HubSettings) => void;
  onOpenWorkflowSettings: () => void;
}

export function HubSettingsView({
  settings,
  projects,
  stages = STAGES,
  onSaveSettings,
  onOpenWorkflowSettings,
}: HubSettingsViewProps) {
  const [form, setForm] = useState<HubSettings>(settings);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
    setPreviewFailed(false);
  }, [settings]);

  const isDirty =
    form.hubName !== settings.hubName ||
    form.defaultStage !== settings.defaultStage ||
    form.adminName !== settings.adminName ||
    form.adminEmail !== settings.adminEmail ||
    form.adminTitle !== settings.adminTitle ||
    (form.logoUrl ?? '') !== (settings.logoUrl ?? '');

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const activePreviewSrc = form.logoUrl || AI_HUB_LOGO_URL;
  const allowedDomains = form.allowedDomains?.length
    ? form.allowedDomains
    : [...ALLOWED_EMAIL_DOMAINS];

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('Please select an image file (PNG, JPG, SVG, or WebP).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Logo image must be under 2 MB.');
      return;
    }
    setLogoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const updated = { ...form, logoUrl: result };
      setForm(updated);
      setPreviewFailed(false);
      onSaveSettings(updated);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearLogo = () => {
    const updated = { ...form, logoUrl: '' };
    setForm(updated);
    setPreviewFailed(false);
    setLogoError(null);
    onSaveSettings(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = getAllowedDomainError(form.adminEmail, allowedDomains);
    if (err) {
      setEmailError(err);
      return;
    }
    setEmailError(null);
    onSaveSettings({
      ...form,
      hubName: form.hubName.trim() || 'AI Hub',
      adminName: form.adminName.trim() || 'Priya Nair',
      adminEmail: form.adminEmail.trim().toLowerCase(),
      adminTitle: form.adminTitle.trim() || 'Hub Administrator',
    });
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), projects }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ai-hub-projects-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon="settings"
        title="Hub Settings"
        subtitle={<>Configure workspace branding, authorized domain access, administrator profile, and JSON exports.</>}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="pm-card p-6 space-y-5">
          <h2 className="font-headline text-title-md text-ink">
            Hub Identity &amp; Access Policy
          </h2>

          {/* Logo Upload */}
          <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="bg-surface rounded-lg px-2.5 py-1.5 border border-line shadow-sm inline-flex items-center gap-2 shrink-0">
                {activePreviewSrc && !previewFailed ? (
                  <img
                    src={activePreviewSrc}
                    alt={`${form.hubName || 'AI Hub'} Logo Preview`}
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewFailed(true)}
                    className="h-7 w-7 object-contain rounded-sm shrink-0"
                  />
                ) : (
                  <span className="material-symbols-outlined text-brand-ink text-headline-md shrink-0">
                    hub
                  </span>
                )}
                <span className="font-headline font-extrabold text-body-md text-ink whitespace-nowrap">
                  {form.hubName || 'AI Hub'}
                </span>
              </div>

              <div>
                <p className="font-label text-label-md text-ink">Hub Logo</p>
                <p className="font-body text-body-sm text-ink-muted">
                  Updates the brand icon shown in the top bar.
                </p>
                {logoError && (
                  <p className="font-body text-body-sm text-breached-ink mt-1">{logoError}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoFileChange}
                className="hidden"
                aria-label="Upload Hub Logo"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-body-lg">upload</span>
                <span>Upload Logo</span>
              </button>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={handleClearLogo}
                  className="px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink font-label text-label-sm transition-colors"
                >
                  Reset Default
                </button>
              )}
            </div>
          </div>

          {/* Domain Access Enforcement Banner */}
          <div className="rounded-xl border border-brand/35 bg-brand-tint/35 p-4 space-y-1">
            <p className="font-label text-label-md text-brand-tint-ink">
              Authorized Access Domains (Enforced)
            </p>
            <p className="font-body text-body-sm text-ink-muted">
              Only verified accounts from <strong className="text-ink">{allowedDomains.join(' and ')}</strong> may submit ideas, lead projects, or join the directory.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-label-md text-ink mb-1.5">
                Hub Name
              </label>
              <input
                type="text"
                value={form.hubName}
                onChange={(e) => setForm({ ...form, hubName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="defaultStageSelect" className="block font-label text-label-md text-ink mb-1.5">
                Default Stage for New Projects
              </label>
              <Dropdown
                id="defaultStageSelect"
                size="md"
                value={form.defaultStage}
                onChange={(next) => setForm({ ...form, defaultStage: next as StageId })}
                options={stages.map((s, idx) => ({
                  value: s.id,
                  label: `${idx + 1}. ${s.id}`,
                  secondaryText: `${s.slaWorkingDays}d SLA · ${s.defaultOwner}`,
                }))}
              />
            </div>

            <div>
              <label className="block font-label text-label-md text-ink mb-1.5">
                Administrator Name
              </label>
              <input
                type="text"
                value={form.adminName}
                onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-label text-label-md text-ink mb-1.5">
                Administrator Email ({allowedDomains.join(' / ')})
              </label>
              <input
                type="email"
                value={form.adminEmail}
                onChange={(e) => {
                  setForm({ ...form, adminEmail: e.target.value });
                  setEmailError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
              />
              {emailError && (
                <p role="alert" className="text-body-sm text-breached-ink mt-1">
                  {emailError}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block font-label text-label-md text-ink mb-1.5">
                Administrator Role Title
              </label>
              <input
                type="text"
                value={form.adminTitle}
                onChange={(e) => setForm({ ...form, adminTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenWorkflowSettings}
                className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle font-label text-label-md text-ink transition-colors"
              >
                Open Workflow Settings
              </button>
              {isDirty && (
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-ink-muted"
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-brand shrink-0"
                  />
                  <span>Unsaved changes</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setForm(settings);
                    setEmailError(null);
                    setPreviewFailed(false);
                  }}
                  className="px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
                >
                  Reset
                </button>
              )}
              <button
                type="submit"
                disabled={!isDirty}
                className="px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Settings
              </button>
            </div>
          </div>
        </section>
      </form>

      {/* Workspace Data Export (No Restore Seed Data, Archive-Only Policy) */}
      <section className="pm-card p-6 space-y-4">
        <h2 className="font-headline text-title-md text-ink">
          Data Retention &amp; Export
        </h2>
        <p className="font-body text-body-sm text-ink-muted">
          Records are retained under archive-only governance (no hard deletes). Export all {projects.length} projects and audit logs as JSON.
        </p>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
        >
          <span className="material-symbols-outlined text-body-lg">download</span>
          <span>Export Projects JSON</span>
        </button>
      </section>
    </div>
  );
}
