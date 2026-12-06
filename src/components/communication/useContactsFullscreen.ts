import { useEffect, useRef, useState } from 'react';

export function useContactsFullscreen() {
  const panel = useRef<HTMLDivElement>(null);
  const ownedFullscreen = useRef<Element | null>(null);
  const [mode, setMode] = useState<'normal' | 'native' | 'viewport'>('normal');

  async function leaveFullscreen() {
    if (ownedFullscreen.current && document.fullscreenElement === ownedFullscreen.current) {
      await document.exitFullscreen().catch(() => undefined);
    }
    ownedFullscreen.current = null;
    setMode('normal');
  }

  async function toggleFullscreen() {
    if (mode !== 'normal') return leaveFullscreen();
    const element = panel.current;
    if (element?.requestFullscreen && document.fullscreenEnabled) {
      try {
        await element.requestFullscreen();
        ownedFullscreen.current = element;
        setMode('native');
        return;
      } catch { /* The viewport layout also supports browsers without element fullscreen. */ }
    }
    setMode('viewport');
  }

  useEffect(() => {
    const sync = () => {
      if (ownedFullscreen.current && document.fullscreenElement !== ownedFullscreen.current) {
        ownedFullscreen.current = null;
        setMode('normal');
      }
    };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (ownedFullscreen.current && document.fullscreenElement === ownedFullscreen.current) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    if (mode !== 'viewport') return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMode('normal'); };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', escape);
    };
  }, [mode]);

  return { panel, isFullscreen: mode !== 'normal', inViewport: mode === 'viewport', toggleFullscreen, leaveFullscreen };
}
