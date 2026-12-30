import { useCallback, useEffect, useState } from 'react';
import {
  applyThemeToDocument,
  getInitialTheme,
  saveThemePreference,
  subscribeStorageTheme,
  subscribeSystemTheme,
  type ThemeMode,
} from '../../shared/theme/theme';

export type { ThemeMode };

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    saveThemePreference(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const unsubscribeSystem = subscribeSystemTheme((next) => {
      setThemeState(next);
    });
    const unsubscribeStorage = subscribeStorageTheme((next) => {
      setThemeState(next);
    });
    return () => {
      unsubscribeSystem();
      unsubscribeStorage();
    };
  }, []);

  return { theme, setTheme, toggleTheme };
}
