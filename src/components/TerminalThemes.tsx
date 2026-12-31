import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Palette, Check, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { getStoredUser } from '../utils/authClient';
import { DEFAULT_THEME, LOOK_BEFORE, ORIGINAL_LOOK, TERMINAL_THEMES, applyTerminalTheme, chosenTheme, mix, settleLook } from '../utils/terminalThemes';
import { applyInterfaceTemplate } from '../data/interfaceTemplates';
import './TerminalThemes.css';
import './PrimeAurora.css';

const INVITED = 'ppfx_look_invited_aurora';
const brightness = () => { const n = Number(localStorage.getItem('primepipfx_brightness') || 104); return n >= 60 && n <= 160 ? n : 104; };

/**
 * Themes button + picker. One click applies a full theme to the whole interface (see
 * src/utils/terminalThemes.ts); without a choice everybody gets the standard look "Prime Professional".
 */
export function TerminalThemes() {
  const userId = getStoredUser()?.id;
  const key = 'prime:theme:' + (userId || 'guest');
  const [id, setId] = useState(() => { settleLook(userId); return chosenTheme(userId); });
  const [show, open] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  // Whoever has a look of their own keeps it, and is asked once whether they want to see the new standard look.
  const [invite, setInvite] = useState<'ask' | 'trying' | null>(null);
  const mine = useRef(id);
  useEffect(() => {
    try { if (id === DEFAULT_THEME || localStorage.getItem(INVITED)) return; } catch { return; }
    const t = setTimeout(() => setInvite('ask'), 2500); return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const answered = () => { setInvite(null); try { localStorage.setItem(INVITED, '1'); } catch {} };

  useLayoutEffect(() => {
    applyTerminalTheme(id, undefined, brightness());
  }, [id]);
  // Brightness and the older templates write the same colours. After such a change the theme is put back on top; a template that somebody picks replaces the default.
  useEffect(() => {
    const on = () => { const next = chosenTheme(userId); setId(next); applyTerminalTheme(next, undefined, brightness()); };
    window.addEventListener('primepipfx_brightness_changed', on);
    return () => window.removeEventListener('primepipfx_brightness_changed', on);
  }, [userId]);
  // Leave no theme behind if this control unmounts (for example on sign-out).
  useEffect(() => () => { applyTerminalTheme(''); }, []);
  useEffect(() => {
    if (show && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [show]);

  const pick = (next: string) => {
    setId(next);
    try {
      localStorage.setItem(key, next || ORIGINAL_LOOK);
      // The older look is the one this person had before the standard look came.
      const before = next ? null : localStorage.getItem(LOOK_BEFORE);
      if (before) { localStorage.removeItem(LOOK_BEFORE); applyInterfaceTemplate(before, brightness()); }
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
      {invite && !show && createPortal(
        <div className="pp-invite" role="region" aria-label="New look" data-testid="look-invite">
          <i aria-hidden />
          <div><b>{invite === 'ask' ? 'The terminal has a fresh new look' : 'How do you like it?'}</b><span>{invite === 'ask' ? 'Your own theme stays unless you change it.' : 'You can switch at any time with the palette button.'}</span></div>
          {invite === 'ask'
            ? <><button type="button" onClick={() => { mine.current = id; pick(DEFAULT_THEME); setInvite('trying'); }}>Try the new look</button><button type="button" data-quiet="" onClick={answered}>Keep mine</button></>
            : <><button type="button" onClick={answered}>Keep the new look</button><button type="button" data-quiet="" onClick={() => { pick(mine.current); answered(); }}>Back to mine</button></>}
        </div>, document.body)}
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
              <p className="mb-3 mt-1 text-xs text-slate-400">Preview a look across your workspace. Your choice is saved on this device.</p>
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
                      style={style} data-finish={t.finish}
                      aria-pressed={id === t.id}
                      data-testid={'theme-' + t.id}
                      onClick={() => pick(t.id)}
                      className="pp-theme-card" data-look={t.id}
                    >
                      {t.id !== 'event-horizon' && <span className="pp-theme-preview" aria-hidden>
                        <svg viewBox="0 0 200 66" width="100%" role="presentation">
                          <rect width="200" height="66" rx="6" fill={t.surface} />
                          {[17,33,49].map(y=><path key={y} d={'M8 '+y+'h184'} stroke={t.overlay} strokeWidth=".6"/>)}
                          <path d="M8 49L24 38 34 43 52 28 66 34 81 16 95 22 112 13 112 57H8Z" fill={t.accent} opacity=".13"/>
                          <path d="M8 49L24 38 34 43 52 28 66 34 81 16 95 22 112 13" fill="none" stroke={t.accent} strokeWidth="2.2" strokeLinejoin="round"/>
                          <circle cx="112" cy="13" r="3" fill={t.accent}/>
                          <rect x="126" y="7" width="68" height="52" rx="5" fill={t.base}/>
                          {[t.text,t.green,t.red,t.accent].map((color,i)=><rect key={i} x="134" y={15+i*11} width={[35,50,27,43][i]} height={4} rx="2" fill={color}/>)}
                        </svg>
                        <span className="dots">
                          {[t.red, t.orange, t.yellow, t.green, t.blue, t.purple].map((c,i) => <i key={i} style={{ background: c }} />)}
                        </span>
                      </span>}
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
                <div className="flex gap-4"><button onClick={() => pick(DEFAULT_THEME)} disabled={id === DEFAULT_THEME} data-testid="theme-default">Use the standard look</button><button onClick={() => pick('')} disabled={!id} data-testid="theme-restore">Use the older look</button></div>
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
