# AI Hub Admin Dashboard — UI/UX Enhancement Specification

> **Status:** Draft for Review — **No application code has been modified yet.**
> Implementation will begin only after you review and approve this specification.

---

## 1. Objective & Protection Guarantees

Enhance the visual quality, usability, consistency, responsiveness, and interaction feedback of the existing **AI Hub Admin Dashboard** (`src/admin/`) while strictly preserving all functionality and integrations:

1. **No API or data-layer changes:** Endpoints, HTTP methods, request/response payloads, auth/token handling, and `dataService` (`StorageAdapter`) remain completely untouched.
2. **No mock/localStorage substitution:** Actual data flow through `App.tsx` state and `dataService` stays exactly as implemented. (Only optional, non-data UI preference like Card/Table view mode may stay in local React state.)
3. **No business-logic or permission changes:** `src/admin/utils/workflow.ts`, role switching (`Admin`, `Captain`, `Member`), persona selection, SLA math, substage rules, gate approval checks, and archive-never-delete rules stay unchanged.
4. **No removed features or workflows:** Every existing button, badge, filter, KPI card, modal, discard confirmation, undo toast, and route path remains available.
5. **Minimal, surgical changes:** Only **7 frontend files** in `src/admin/` need updates; zero pages are rewritten and zero new npm packages are added.
6. **Preserve architecture:** Existing React 19 + Tailwind CSS v4 + History API routing (`/admin`, `/admin/<section>`) architecture is preserved.

---

## 2. Existing Codebase Baseline (Audited)

| Layer | File(s) | Current Pattern |
| --- | --- | --- |
| Entry & Shell | `src/admin/App.tsx` | Single state root, History API path routing across 9 `NavSection` values, theme lifecycle, global toast, modals, and `app-fit` class applied on `overview`. |
| Navigation | `src/admin/components/AppHeader.tsx`, `src/admin/components/Drawer.tsx` | Horizontal bar with 9 flat tabs (`shortLabel` on `lg`, full `label` on `xl`), account/role popover, theme toggle, mobile drawer. |
| Styling & Tokens | `src/admin/index.css` | Tailwind v4 `@theme` semantic tokens for light/dark themes (`--token-*`), Mulish + Instrument Sans typography, `.pm-card` (`1rem` radius vs `--radius-md: 12px`), `.segmented-tabs` (2-col grid `< 768px`), `.stack-table`, and `.app-fit` / `.ov-*` fixed-height Overview rules. |
| Primitives | `src/admin/components/DesignPrimitives.tsx` | `StatusChip`, `HealthDot`, `Avatar`, `ProgressBar`, `StageStepper`, `EmptyState`, `ThemeToggle`. |
| Data / Services | `src/admin/services/dataService.ts` | `StorageAdapter` abstraction mediating all persisted state and role sessions; **not to be modified**. |
| Key Views | `OverviewView.tsx`, `ProjectsView.tsx`, `ProjectCard.tsx`, `ProjectInspector.tsx` | Overview locks to `100dvh` with 2×2 snapshot cards (content hidden on `< 760px` tall phones); Projects renders cards only with stage chips and search; Inspector has non-sticky header and inline gate controls. |
| Forms & Modals | `ProjectModals.tsx`, `EmployeeDirectoryView.tsx`, `ArticlesView.tsx`, `IdeaPipelineView.tsx`, `DocumentsView.tsx`, `HubSettingsView.tsx`, `DialogModals.tsx` | Unsaved-changes discard confirmations, `Escape`, `beforeunload`, and 44px mobile close buttons are already in place and will be preserved untouched. |

---

## 3. Agreed Decisions (from Grill Me Interview)

| Topic | Decision |
| --- | --- |
| Overall visual direction | **Refined enterprise polish keeping current layout** (adopted recommended option) |
| Desktop/tablet navigation | **Keep top bar and group Settings (`Workflow Settings` + `Hub Settings`) into a menu** |
| Overview responsiveness | **Natural scrolling layout with fuller snapshot cards** (remove fixed `100dvh` clipping & short-phone hiding) |
| Projects workspace | **Add Card/Table view toggle plus SLA health and sort filters** |
| Design system & notifications | **Standardize tokens, 12px card radius, and multi-tone dismissible toasts** |
| Detail panel focus | **Sticky Project Inspector header and clearer stage gate actions** |

---

## 4. Detailed UI/UX Specifications

### 4.1 Design Tokens, Typography & Light/Dark Theme
**Files:** `src/admin/index.css`, `src/admin/components/DesignPrimitives.tsx`, `src/admin/components/AppHeader.tsx`

- **Card & surface radius alignment:**
  - Change `.pm-card` border-radius from `1rem` (`16px`) to `var(--radius-md)` (`12px`) to match the `@theme` comment and token specification, creating tighter alignment with `8px` inner controls (`--radius-sm`).
- **Typography consistency:**
  - Replace hardcoded `text-[11px]`, `text-[11.5px]`, `text-[10.5px]`, and ad-hoc `clamp(...)` sizes in `OverviewView.tsx`, `ProjectCard.tsx`, and `ProjectInspector.tsx` with existing `@theme` tokens (`text-label-sm`, `text-label-md`, `text-body-sm`, `text-title-md`, `text-headline-md`, `text-headline-lg`).
  - Keep `tabular-nums` on all KPI numbers, SLA ratios, working days, badge counts, and progress percentages.
- **Light/dark theme consistency:**
  - Replace the hardcoded `bg-white` on the header logo image container in `AppHeader.tsx` with a theme-aware container (`bg-surface dark:bg-surface-elevated border-line`) while keeping crisp logo contrast (`object-contain p-0.5`).
  - Ensure all semantic border/background pairs (`track`, `risk`, `breached`, `hold`, `done`, `brand`) maintain AA 4.5:1+ contrast in both light and dark modes.
  - Keep `prefers-reduced-motion: reduce` overrides intact for all hover lifts, transitions, and animations.
- **Focus & hover polish:**
  - Ensure interactive cards (`.pm-card-interactive`) only apply lift transform on non-reduced-motion hover and preserve visible `2px` `--token-brand` `:focus-visible` outlines.

---

### 4.2 Navigation & App Header
**Files:** `src/admin/components/AppHeader.tsx`, `src/admin/components/Drawer.tsx`

- **Desktop / Tablet (`lg+`):**
  - Keep the top sticky/static header layout and brand/role/theme/account controls.
  - Split `NAV_ITEMS` visually into:
    - **Primary bar (7 sections):** `Overview`, `Idea Approvals`, `Projects`, `Teams`, `Documents`, `Articles`, `Directory` — gaining breathing room so full labels fit more comfortably across `lg` and `xl`.
    - **Settings dropdown menu button** at the trailing edge of the primary nav bar (`aria-haspopup="menu"`, `aria-expanded`, `tune`/`settings` icon + `Settings` label + chevron) opening a `pm-modal-surface` menu containing:
      - `Workflow Settings` (`/admin/workflow`) with icon & short description (`Stages, SLAs & gate rules`)
      - `Hub Settings` (`/admin/settings`) with icon & short description (`Branding, domains & defaults`)
  - Highlight the `Settings` trigger button with the active style (`bg-nav-active-bg border-brand/40 text-nav-active-ink`) whenever `activeNav` is `'workflow'` or `'settings'`.
  - Close the Settings menu on `Escape`, outside `pointerdown`, or item selection; return focus to the trigger button on `Escape`.
  - Keep `role="menu"` / `role="menuitem"` semantics and exact `onSelectNav` calls so URL paths (`/admin/workflow`, `/admin/settings`) and browser Back/Forward remain 100% unchanged.
- **Mobile / Narrow Tablet (`< lg`):**
  - Keep the slide-out `Drawer` with all 9 sections directly tappable (no nested accordion needed on touch), visually grouping `Workflow Settings` and `Hub Settings` beneath a muted `"Administration"` sub-label with a subtle divider.

---

### 4.3 Overview Dashboard — Natural Scrolling & Fuller Snapshot Cards
**Files:** `src/admin/App.tsx`, `src/admin/index.css`, `src/admin/components/OverviewView.tsx`

- **Natural page scroll:**
  - Remove the `app-fit` class toggle on `activeNav === 'overview'` in `App.tsx` (and retire the rigid `height: 100dvh; overflow: hidden` lock on `.app-fit` / `.ov-root > [role="tabpanel"]` in `index.css`).
  - Overview now uses the same consistent natural page scroll, scrollbar gutter, and `ScrollToTopButton` behavior as the other 8 Admin sections.
  - Keep the Overview section tab bar (`Overview`, `Action Required`, `Workload & Holds`, `All Projects`, `Ideas Queue`) cleanly accessible at the top, using the existing `.segmented-tabs` 2-column grid on mobile (`< 768px`) and inline segmented bar on `md+`.
- **Restore fuller snapshot cards on all viewports:**
  - Remove the `@media (max-width: 767px) and (max-height: 759px)` rule that hides snapshot card bodies (`display: none`).
  - Allow each snapshot card in the 2×2 grid (`grid-cols-1 md:grid-cols-2 gap-3.5 lg:gap-4`) to grow naturally to show its top 3 preview rows (or empty state) with comfortable `min-h-[48px]` touch spacing instead of clipping inside `minmax(0, 1fr)`.
- **KPI cards refinement:**
  - Standardize KPI card padding (`p-4`), typography (`text-label-md` title, `text-headline-lg` / `text-display-lg` metric with `tabular-nums`, `text-label-sm` subtitle), and preserve all 4 drilldown panels (`late`, `awaiting`, `onhold`, `overloaded`) and lifted return-scroll state (`overviewTab`, `overviewCard`, `overviewRadarFilter`, `overviewSearchQuery`, `overviewRestoreScroll`).

---

### 4.4 Projects Workspace — Card/Table Toggle + SLA & Sort Filters
**Files:** `src/admin/components/ProjectsView.tsx`, `src/admin/components/ProjectCard.tsx`

- **New toolbar controls** (placed alongside the existing search/archive/count row without removing any existing control):
  1. **View Mode Toggle** (`role="group"`, `aria-label="Project view mode"`):
     - `Cards` (`grid_view` icon) — default view.
     - `Table` (`table_rows` icon) — compact scannable rows.
     - Stored in local React state inside `ProjectsView` (no backend/API change).
  2. **SLA Health Filter** (`<select aria-label="Filter projects by SLA health">`):
     - Options: `All Health`, `On Track`, `At Risk`, `Late (SLA Breached)`, `Paused (On Hold)`, `Completed`.
     - Composes cleanly with the existing Stage filter (`StageChips`), search query, KPI card filters, and Archive toggle.
  3. **Sort Selector** (`<select aria-label="Sort projects">`):
     - Options: `SLA Urgency` (Late → At Risk → On Track → Paused → Completed, then overdue/elapsed desc), `Stage Order`, `Name (A–Z)`, `Substage Progress`, `Most Liked`.
- **Table View Design** (`viewMode === 'table'`):
  - Wrapped in `.pm-card overflow-hidden` with `overflow-x-auto` fallback on tight tablets and `.stack-table` card-row layout on narrow mobile (`< 768px`) using `data-label` attributes so nothing overflows horizontally.
  - Columns on desktop (`md+`):
    1. **Project** — Name (clickable to inspect) + single-line description preview (`truncate max-w-xs`).
    2. **Stage** — `StatusChip` (`brand` tone) with stage name.
    3. **SLA Health** — `StatusChip` (`Late +Xd`, `At Risk`, `X/Yd SLA`, `Paused`, `Completed`, `Cancelled`).
    4. **Substages** — Compact progress bar + `approved/total` (`tabular-nums`).
    5. **Captain** — `Avatar` (`xs`) + name (or `"No Captain"` muted).
    6. **Gate** — `Pending` / `Awaiting <Approver> Gate` / `Approved`.
    7. **Actions** — `LikeButton` (if `onToggleLike` provided), `Inspect`, and `Edit` icon buttons with descriptive `aria-label`s.
  - Highlight the currently selected project row (`bg-nav-active-bg/50 border-l-2 border-l-brand`) and subtle error-tint left border for `Late` rows.
- **Card View Polish (`ProjectCard.tsx`):**
  - Align typography strictly to `@theme` tokens (`text-title-md`, `text-body-sm`, `text-label-sm`), tighten spacing to consistent `p-4` / `gap-3`, and preserve all existing actions, `LikeButton`, skeleton state, and keyboard Enter/Space selection.
- **Empty filtered state:**
  - When combined Stage + SLA + Search filters return zero projects, display `EmptyState` with a clear description matching the active filters (keeping existing `Create Project` action).

---

### 4.5 Project Inspector — Sticky Header & Clearer Stage Gate Actions
**Files:** `src/admin/components/ProjectInspector.tsx`

- **Sticky Inspector Header:**
  - Extract the top Inspector header block (project name, Stage chip, SLA chip, Archived badge, `Like`, `Edit`, `Archive`/`Restore`, and `Close` button) into a sticky header bar inside the `.pm-card`:
    - `sticky top-[calc(3.75rem+env(safe-area-inset-top))] lg:top-0 z-20 -mx-3.5 lg:-mx-5 px-3.5 lg:px-5 py-3 bg-surface/95 backdrop-blur-sm border-b border-line rounded-t-[var(--radius-md)]`
    - Keeps project identity and `Close` / `Edit` controls visible while scrolling long substage lists, member rosters, or documents.
  - On mobile (`< 1024px`), ensure action buttons wrap cleanly and the `Close` button meets `min-h-[44px] min-w-[44px]` touch target size.
  - Remove `overflow-hidden` from any ancestor that would disable `position: sticky` on the Inspector card.
- **Clearer Stage Gate Decision Panel:**
  - Upgrade the existing `"Stage Gate & Gated Advance + Admin Override"` footer inside the Stage Pipeline card into a clearly structured, state-coded callout:
    - **Blocked / Waiting on Substages** (`project.gateStatus === 'Pending' && !gateCheck.allowed`): neutral surface (`bg-surface border-line`), `lock` icon, explicit reason (`gateCheck.reason`).
    - **Ready for Gate Approval** (`project.gateStatus === 'Pending' && gateCheck.allowed`): highlighted `bg-brand-tint/60 border-brand/45`, `verified_user` icon, primary CTA button **`1. Approve Gate (<Approver>)`** promoted to solid `bg-brand text-brand-on`.
    - **Gate Approved / Ready to Advance** (`project.gateStatus === 'Approved'`): `bg-done-bg/70 border-done-border`, `check_circle` icon with approver & date, and prominent **`2. Advance to <Next Stage> →`** button (solid `bg-brand text-brand-on` when `canAdvanceStage`).
  - Keep `Admin Override` cleanly styled as a secondary bordered action separated visually so admins don't confuse it with normal gated advancement.
  - Preserve **every** condition, permission check, callback (`onApproveStageGate`, `onAdvanceApprovedStage`, `onAdminOverrideStage`), and modal (`OnHoldModal`, `ReasonModal`).

---

### 4.6 Multi-Tone Dismissible Toasts
**Files:** `src/admin/App.tsx`

- **Backward-compatible API extension:**
  ```ts
  type ToastTone = 'success' | 'error' | 'warning' | 'info';

  const showToast = (
    msg: string,
    options?: {
      tone?: ToastTone; // defaults to 'success'
      actionLabel?: string;
      onAction?: () => void;
      durationMs?: number;
    },
  ) => { ... };
  ```
  - All ~30 existing `showToast(...)` calls continue working identically without modification.
  - Semantic overrides can be passed only where appropriate (e.g., `tone: 'warning'` for archived/override/overload notices or `tone: 'info'` for role/persona switches, and `tone: 'error'` if an error message is ever surfaced via toast).
- **Visual & Accessibility upgrades:**
  - Map each tone to existing `@theme` tokens:
    - `success`: `border-done-border`, `check_circle`, `text-done-ink`
    - `error`: `border-breached-border`, `error`, `text-breached-ink`
    - `warning`: `border-risk-border`, `warning`, `text-risk-ink`
    - `info`: `border-track-border`, `info`, `text-track-ink`
  - Use `role="alert"` for `error` / `warning` tones and `role="status"` for `success` / `info` tones.
  - Add an explicit **Dismiss (`×`) button** (`aria-label="Dismiss notification"`, `min-w-[32px] min-h-[32px]` / `44px` on touch).
  - Pause the auto-dismiss timer while the user hovers over or focuses inside the toast (preventing Undo action buttons from vanishing mid-click).

---

## 5. Minimum Set of Files to Modify

| # | File | Scope of Changes |
| --- | --- | --- |
| 1 | `src/admin/index.css` | Align `.pm-card` radius to `12px`, retire fixed-height `.app-fit` lock & short-phone snapshot hiding rule, ensure `.stack-table` supports Projects table mobile layout, minor token cleanup. |
| 2 | `src/admin/App.tsx` | Remove `app-fit` class toggle on Overview; extend `toastState` / `showToast` with optional `tone`, pause-on-hover/focus, `role="alert"` for error/warning, and dismiss button. |
| 3 | `src/admin/components/AppHeader.tsx` | Keep 7 primary nav links + add accessible `Settings` dropdown (`Workflow Settings`, `Hub Settings`); replace hardcoded `bg-white` logo container with theme-aware surface. |
| 4 | `src/admin/components/Drawer.tsx` | Visually group `Workflow Settings` and `Hub Settings` under an `"Administration"` divider/label while keeping all 9 links one tap away. |
| 5 | `src/admin/components/OverviewView.tsx` | Replace hardcoded pixel font sizes with `@theme` tokens; remove inner clipping constraints so snapshot cards display fuller content naturally across viewports. |
| 6 | `src/admin/components/ProjectsView.tsx` | Add `Card / Table` view toggle, SLA Health filter dropdown, Sort selector, and responsive Table view (with `.stack-table` mobile fallback) preserving all existing filters & actions. |
| 7 | `src/admin/components/ProjectCard.tsx` | Minor typography & padding token alignment (`text-title-md`, `text-body-sm`, `text-label-sm`). |
| 8 | `src/admin/components/ProjectInspector.tsx` | Sticky header bar (responsive offset below mobile header) and semantic state-coded Stage Gate decision panel (`1. Approve Gate` → `2. Advance Stage`). |

*(Note: 8 small, targeted files — zero new files required, zero new dependencies, zero backend/API changes.)*

---

## 6. Files Explicitly Protected (Untouched)

- `src/admin/services/dataService.ts` — API / storage adapter untouched
- `src/admin/types.ts` — Data models & interfaces untouched
- `src/admin/utils/workflow.ts` — Business rules, SLA calculations, permissions untouched
- `src/admin/data/seedData.ts` — Seed definitions & role presets untouched
- `src/admin/components/ProjectModals.tsx` — Existing forms, drag-and-drop, and discard guards untouched
- `src/admin/components/EmployeeDirectoryView.tsx`, `FunctionalTeamsView.tsx`, `IdeaPipelineView.tsx`, `DocumentsView.tsx`, `ArticlesView.tsx`, `WorkflowSettingsView.tsx`, `HubSettingsView.tsx` — Untouched (automatically benefit from updated `.pm-card` tokens, Settings menu navigation, and multi-tone toasts)
- `src/user/*` — Employee portal completely untouched

---

## 7. Regression Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Sticky `ProjectInspector` header overlaps mobile sticky `AppHeader` or clips inside `overflow-hidden` ancestor | Medium | High | Use exact mobile offset `top-[calc(3.75rem+env(safe-area-inset-top))] lg:top-0` and `z-20` (below `AppHeader` `z-30` and modals `z-50`). Audit ancestors of `ProjectInspector` in `ProjectsView` for `overflow-hidden`. |
| Removing `.app-fit` affects Overview return-scroll restoration (`overviewRestoreScroll`) | Low | Medium | Confirm `window.scrollTo` / `mainScrollRef` behavior when returning from `ProjectInspector` back to Overview; keep `overviewTab`, `overviewCard`, and `overviewRadarFilter` props untouched. |
| Settings dropdown menu clips off viewport right edge or fails keyboard nav | Low | Medium | Anchor menu with `right-0 top-full mt-2`, support `Escape` to close and return focus, outside `pointerdown` close, and test on `1024px` (`lg`) and `1280px` (`xl`). |
| Combined Stage + SLA + Search + Archive filters show stale count or wrong project subset | Low | Medium | Compute filtered & sorted list in a single derived pipeline from existing `projects` array without mutating source state; display accurate filtered count next to controls. |
| Project Table overflows horizontally on mobile (`320px–430px`) | Medium | Medium | Reuse `.stack-table` CSS pattern with `data-label` stacked cards below `768px`, and `overflow-x-auto` wrapper for narrow tablet widths. |
| `showToast` signature change breaks existing callers or Undo timer | Low | Low | Make `tone` optional with default `'success'`; clear timer cleanly on pause/unmount and resume remaining timeout or reset short timeout on mouseleave. |
| Dark mode contrast drops on logo tile or Stage Gate banner | Low | Medium | Test both themes side by side for logo visibility and all 3 Stage Gate states (Blocked, Ready to Approve, Approved). |

---

## 8. Proposed Verification & Test Plan

### Automated Checks
- `compile_applet` (Vite production build for both entries).
- `npm run typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.admin.json`).
- Verify zero unintended diffs in `src/admin/services/`, `src/admin/types.ts`, `src/admin/utils/workflow.ts`, and `src/user/`.

### Manual Functional & Role Smoke Tests
- **Role matrix:** Test as `Admin`, `Captain`, and `Member` — confirm `Admin Override`, gate approvals, project edits, and archive permissions match pre-change behavior.
- **Settings menu:** Navigate to `/admin/workflow` and `/admin/settings` via desktop Settings dropdown, via mobile Drawer, and via browser Back/Forward; confirm active highlight stays synced and unsaved-changes guards in Hub Settings still work.
- **Overview natural scroll:** Scroll KPIs and all 4 snapshot cards on desktop (`1440×900`), laptop (`1280×720`), tablet (`768×1024`), and short phone (`375×667`). Confirm snapshot rows remain visible, KPI drilldowns open and close cleanly, and `Back` returns to the right tab/card.
- **Projects Card/Table & filters:** Toggle `Cards` ↔ `Table`, combine Stage chip + SLA Health + Sort + Search + Archive, verify counts update accurately, click `Inspect`/`Edit`/`Like` in both modes.
- **Project Inspector:** Open a project with many substages, scroll down, verify sticky header remains pinned cleanly beneath mobile header (`< lg`) and at top (`>= lg`), verify `Close`, `Edit`, `Archive`, `Approve Gate`, `Advance Stage`, and `Admin Override` buttons work.
- **Toasts:** Trigger success, warning, error, and Undo reassignment toasts; verify distinct colors/icons, hover pause, keyboard dismiss (`×`), and `aria-live` announcement.
- **Themes & Motion:** Check light and dark modes across all modified views (especially header logo, Settings menu, Project Table rows, and Stage Gate banners); verify `prefers-reduced-motion: reduce` disables hover transforms and smooth transitions.

---

## 9. Next Step (Approval Required)

Please review this specification. Once you approve it (or tell me any adjustments you'd like), I will implement these exact changes cleanly across the listed files.
