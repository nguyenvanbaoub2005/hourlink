import { create } from 'zustand';

export type AdminTheme = 'light' | 'dark';

const STORAGE_KEY = 'hourlink_admin_theme';

function readStoredTheme(): AdminTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyThemeToDom(theme: AdminTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

interface ThemeState {
  theme: AdminTheme;
  initTheme: () => void;
  setTheme: (theme: AdminTheme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: readStoredTheme(),

  initTheme: () => {
    const stored = readStoredTheme();
    applyThemeToDom(stored);
    set({ theme: stored });
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors (incognito / quota)
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next: AdminTheme = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },
}));
