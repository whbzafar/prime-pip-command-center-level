import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { getStoredUser } from '../utils/authClient';
import { TERMINAL_THEMES, applyTerminalTheme, mix } from '../utils/terminalThemes';
import './TerminalThemes.css';

/**
 * Themes button + picker. One click applies a full theme to the whole interface (see
 * src/utils/terminalThemes.ts); "Restore original" returns to the built-in look.
 */
export function TerminalThemes() {
  const key = 'prime:theme:' + (getStoredUser()?.id || 'guest');
  const [id, setId] = useState(() => {
    try {
      const saved = localStorage.getItem(key) || '';
      return TERMINAL_THEMES.some((t) => t.id === saved) ? saved : '';
    } catch {
      return '';
    }
  });
  const [show, open] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    applyTerminalTheme(id);
  }, [id]);
  // Leave no theme behind if this control unmounts (for example on sign-out).
  useEffect(() => () => { applyTerminalTheme(''); }, []);
  useEffect(() => {
    if (show) dialog.current?.showModal();
  }, [show]);

  const pick = (next: string) => {
    setId(next);
    try {
      if (next) localStorage.setItem(key, next);
      else localStorage.removeItem(key);
    } catch {}
  };

  return (
    <>
      <button
        type="button"
        title="Themes"
        aria-label="Themes"
        onClick={() => open(true)}
        className="rounded-xl border border-white/20 bg-slate-950 p-2 text-white"
      >
        <Palette size={16} />
      </button>
      {show &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label="Choose a theme"
            className="pp-pal"
            onClose={() => open(false)}
            onClick={(e) => {
              if (e.target === dialog.current) dialog.current.close();
            }}
          >
            <div className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Terminal themes</h2>
                <button onClick={() => dialog.current?.close()} aria-label="Close themes">
                  <X />
                </button>
              </div>
              <p className="mb-3 mt-1 text-xs text-slate-400">One click re-skins the whole terminal: panels, charts frames, tables, buttons, text and borders.</p>
              <div className="pp-theme-grid" data-testid="theme-grid">
                {TERMINAL_THEMES.map((t) => {
                  const crust = t.crust ?? mix(t.base, '#000000', 0.24);
                  const style = {
                    '--tc-crust': crust, '--tc-base': t.base, '--tc-surface': t.surface, '--tc-text': t.text,
                    '--tc-accent': t.accent, '--tc-line': t.overlay,
                  } as React.CSSProperties;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      style={style}
                      aria-pressed={id === t.id}
                      data-testid={'theme-' + t.id}
                      onClick={() => pick(t.id)}
                      className="pp-theme-card"
                    >
                      <span className="pp-theme-preview" aria-hidden>
                        <span className="bar block" style={{ background: t.accent, width: '55%' }} />
                        <span className="bar block" style={{ background: t.muted, width: '80%', marginTop: 5, opacity: .7 }} />
                        <span className="row"><span className="card" /><span className="card" /></span>
                        <span className="dots">
                          {[t.red, t.orange, t.yellow, t.green, t.blue, t.purple].map((c) => <i key={c + t.id} style={{ background: c }} />)}
                        </span>
                      </span>
                      <span className="pp-theme-name">
                        <span>{t.name}</span>
                        {id === t.id && <Check size={14} style={{ color: t.accent }} />}
                      </span>
                      <span className="pp-theme-tag">{t.tagline}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-5 flex justify-between">
                <button onClick={() => pick('')} disabled={!id} data-testid="theme-restore">Restore original</button>
                <button
                  className="rounded-lg bg-white px-4 py-2 font-bold text-black"
                  onClick={() => dialog.current?.close()}
                >
                  Done
                </button>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
