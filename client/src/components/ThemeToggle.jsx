import { useEffect, useState } from 'react';

const storageKey = 'etb-theme';

function savedTheme() {
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

const systemThemeQuery = '(prefers-color-scheme: dark)';

export function ThemeToggle() {
  const [preference, setPreference] = useState(savedTheme);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia?.(systemThemeQuery).matches ?? false,
  );
  const theme = preference ?? (systemDark ? 'dark' : 'light');
  const next = theme === 'dark' ? 'light' : 'dark';

  useEffect(() => {
    const media = window.matchMedia?.(systemThemeQuery);
    const update = (event) => setSystemDark(event.matches);
    media?.addEventListener('change', update);
    return () => media?.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggle() {
    setPreference(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // The theme still works for this visit.
    }
  }

  const label = `Switch to ${next} mode`;
  return (
    <button
      aria-label={label}
      className="theme-toggle"
      onClick={toggle}
      title={label}
      type="button"
    >
      {theme === 'dark' ? (
        <svg aria-hidden="true" fill="none" height="17" viewBox="0 0 20 20" width="17">
          <circle cx="10" cy="10" r="3.6" stroke="currentColor" strokeWidth="1.7" />
          <path
            d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M15.3 4.7L14 6M6 14l-1.3 1.3"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
          />
        </svg>
      ) : (
        <svg aria-hidden="true" fill="none" height="17" viewBox="0 0 20 20" width="17">
          <path
            d="M16.2 12.6A6.8 6.8 0 0 1 7.4 3.8a6.8 6.8 0 1 0 8.8 8.8Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
        </svg>
      )}
    </button>
  );
}
