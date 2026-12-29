
Vite reads these variables at startup. Restart the dev server after changing them. Variables prefixed with `VITE_` are visible to the browser and must not contain secrets. No backend is included.

## Data and themes

The employee app uses its existing HTTP clients for authentication and workspace operations by default. Its optional workspace mocks are stored locally. The admin uses seeded mock data and a localStorage adapter, including the Admin, Captain and Member test-role switcher. It does not connect to the employee backend.

Each entry loads its own CSS and Tailwind source files. The two applications retain their separate theme preferences and storage keys. Their shared origin means browser storage is shared at the origin level. The existing keys are distinct. Clearing site data clears both applications' stored data.

## Check, build and preview

```sh
npx tsc --noEmit
npm run typecheck
npm run build
npm run preview
```

Preview defaults to port 3000. Stop the dev server first, or use `npm run preview -- --port 4173` for a separate port. Build output is in `dist/`. Deployments need an HTML fallback for employee routes to `index.html` and for `/admin` and its sub-routes to `admin/index.html`. Serve existing assets normally.

## Common errors

- **Port 3000 is in use** — stop the other process or choose a different port explicitly.
- **Login or data requests fail** — check that the existing backend is running at `VITE_API_BASE_URL` and accepts requests from this origin.
- **Admin refresh returns the employee app or 404** — use the included Vite server or configure the deployment's admin HTML fallback.
- **Unexpected mock data** — admin data persists in localStorage. Clearing site data resets both apps' local preferences and stored mock data.
- **Missing fonts** — the original pages request Google Fonts. Network restrictions may cause fallback fonts.

## Limitations

Admin URL synchronization maps existing navigation sections to paths. Individual modals and selected records remain in application state. The original admin source has type-only import and unused-variable diagnostics when `verbatimModuleSyntax` and unused checks are enabled. The merged admin configuration leaves those flags disabled while retaining strict type checking.

The actual employee backend and credentials are not included. End-to-end login, registration, uploads and backend persistence require the existing service and appropriate test accounts. Browser smoke tests cover the initial employee screen, admin navigation, mock content, role switching and preview refresh. Full visual comparison and all responsive states remain unverified.