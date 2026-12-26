import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'chroma:theme';
const THEME_COLORS: Record<Theme, string> = {
  light: '#f3efe7',
  dark: '#0c0c0f',
};

function readInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  const applyTheme = useCallback((next: Theme, origin?: { x: number; y: number }) => {
    const commit = () => {
      const root = document.documentElement;
      root.dataset.theme = next;
      root.style.colorScheme = next;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', THEME_COLORS[next]);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Private mode or storage disabled — the theme still applies for this visit.
      }
      setTheme(next);
    };

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canReveal =
      Boolean(origin) &&
      !prefersReducedMotion &&
      typeof document.startViewTransition === 'function';

    if (canReveal && origin) {
      const radius = Math.hypot(
        Math.max(origin.x, window.innerWidth - origin.x),
        Math.max(origin.y, window.innerHeight - origin.y),
      );
      const root = document.documentElement;
      root.style.setProperty('--vt-x', `${origin.x}px`);
      root.style.setProperty('--vt-y', `${origin.y}px`);
      root.style.setProperty('--vt-r', `${radius}px`);
      document.startViewTransition(() => {
        flushSync(commit);
      });
    } else {
      commit();
    }
  }, []);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      applyTheme(theme === 'dark' ? 'light' : 'dark', origin);
    },
    [applyTheme, theme],
  );

  return { theme, toggleTheme, setTheme: applyTheme };
}
