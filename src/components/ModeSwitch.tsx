import React from 'react';
import { AppMode, setAppMode, useAppMode } from '../utils/appMode';

/** Clearly visible Basic / Pro switch. Shown next to the logo on every screen size. */
export const ModeSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const mode = useAppMode();
  const opt = (m: AppMode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === m}
      data-testid={`mode-${m}`}
      onClick={() => setAppMode(m)}
    >{label}</button>
  );
  return (
    <div role="radiogroup" aria-label="Switch between Basic and Pro mode" title="Basic shows the 15 core tools. Pro shows everything." className={`pp-mode ${className}`}>
      {opt('basic', 'Basic')}{opt('pro', 'Pro')}
    </div>
  );
};
