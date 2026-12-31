import { useState } from 'react';
import { applyTheme, getSavedTheme } from '../lib/theme';
import { MoonIcon, SunIcon } from './Icons';

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(() => getSavedTheme());

  function handleToggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(applyTheme(next));
  }

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      className={`inline-flex h-11 items-center gap-2 rounded-pill border border-border-input bg-canvas px-4 text-[13px] font-medium text-text-secondary transition-[background-color,color,border-color] duration-150 hover:border-border-input-hover hover:bg-canvas-soft hover:text-text-primary ${className}`}
    >
      {isDark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
      <span>{isDark ? 'Terang' : 'Gelap'}</span>
    </button>
  );
}
