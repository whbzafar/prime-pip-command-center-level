import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_MODE_CHANGED, type AppMode } from '../utils/appMode';
import './ModeTransition.css';

export function ModeTransition() {
  const [transition, setTransition] = useState<{ mode: AppMode; sequence: number } | null>(null);
  useEffect(() => {
    let sequence = 0;
    const show = (event: Event) => {
      const mode = (event as CustomEvent<AppMode>).detail;
      if (mode !== 'basic' && mode !== 'pro') return;
      setTransition({ mode, sequence: ++sequence });
    };
    window.addEventListener(APP_MODE_CHANGED, show);
    return () => window.removeEventListener(APP_MODE_CHANGED, show);
  }, []);

  if (!transition) return null;
  return createPortal(
    <div key={transition.sequence} className={`ppfx-mode-transition ppfx-mode-transition--${transition.mode}`}
      data-testid="mode-transition" aria-hidden="true" onAnimationEnd={event => {
        if (event.target === event.currentTarget) {
          setTransition(current => current?.sequence === transition.sequence ? null : current);
        }
      }}>
      <div className="ppfx-mode-transition__grid" />
      <div className="ppfx-mode-transition__orbit ppfx-mode-transition__orbit--outer" />
      <div className="ppfx-mode-transition__orbit ppfx-mode-transition__orbit--inner" />
      <div className="ppfx-mode-transition__scan" />
      <div className="ppfx-mode-transition__title">{transition.mode === 'basic' ? 'Basic' : 'Pro'}</div>
    </div>,
    document.body,
  );
}
