export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'ai-hub-theme';
export const LEGACY_ADMIN_THEME_KEY = 'ai_hub_theme_preference';

export function normalizeThemeMode(raw: unknown): ThemeMode | null {
  return raw === 'dark' || raw === 'light' ? raw : null;
}

export function getSavedTheme(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const primary = normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (primary) return primary;

    const legacy = normalizeThemeMode(window.localStorage.getItem(LEGACY_ADMIN_THEME_KEY));
    if (legacy) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, legacy);
      } catch {
        // Ignore storage write errors during migration
      }
      return legacy;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getInitialTheme(): ThemeMode {
  const saved = getSavedTheme();
  if (saved) return saved;
  if (typeof document !== 'undefined') {
    const fromAttr = normalizeThemeMode(document.documentElement.getAttribute('data-theme'));
    if (fromAttr) return fromAttr;
    if (document.documentElement.classList.contains('dark')) return 'dark';
  }
  return getSystemTheme();
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.colorScheme = theme;
}

export function saveThemePreference(theme: ThemeMode): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(LEGACY_ADMIN_THEME_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }
  applyThemeToDocument(theme);
}

export function subscribeSystemTheme(onChange: (theme: ThemeMode) => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = (event: MediaQueryListEvent) => {
    if (getSavedTheme() === null) {
      const next: ThemeMode = event.matches ? 'dark' : 'light';
      applyThemeToDocument(next);
      onChange(next);
    }
  };
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

export function subscribeStorageTheme(onChange: (theme: ThemeMode) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== LEGACY_ADMIN_THEME_KEY) {
      return;
    }
    const next = normalizeThemeMode(event.newValue);
    if (!next) return;
    applyThemeToDocument(next);
    onChange(next);
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
