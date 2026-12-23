import React from 'react';
import { Moon, Sun } from 'lucide-react';

export type AppThemeMode = 'day' | 'night';

interface ThemeToggleProps {
  theme: AppThemeMode;
  onChangeTheme: (theme: AppThemeMode) => void;
}

/**
 * Day Mode / Night Mode (Red Sleep-Enhancement Ambiance) interface toggle.
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onChangeTheme }) => (
  <div
    role="group"
    aria-label="Interface lighting mode"
    className="inline-flex items-center rounded-xl p-0.5 border border-slate-700/80 bg-slate-900/90 theme-toggle-shell"
  >
    <button
      type="button"
      onClick={() => onChangeTheme('day')}
      aria-pressed={theme === 'day'}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
        theme === 'day'
          ? 'bg-amber-400 text-slate-950 shadow-sm'
          : 'text-slate-300 hover:text-white'
      }`}
    >
      <Sun className="w-3.5 h-3.5" />
      <span>Day</span>
    </button>
    <button
      type="button"
      onClick={() => onChangeTheme('night')}
      aria-pressed={theme === 'night'}
      title="Night Mode with red ambient lighting for circadian sleep enhancement"
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
        theme === 'night'
          ? 'bg-red-600 text-white shadow-[0_0_12px_rgba(220,38,38,0.65)]'
          : 'text-slate-300 hover:text-white'
      }`}
    >
      <Moon className="w-3.5 h-3.5" />
      <span>Night · Red</span>
    </button>
  </div>
);
