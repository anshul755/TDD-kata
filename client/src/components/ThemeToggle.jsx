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
      <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
    </button>
  );
}
