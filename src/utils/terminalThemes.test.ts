import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, TERMINAL_THEMES, buildThemeVars, chosenTheme, contrast, applyTerminalTheme, mix, settleLook, withBrightness } from './terminalThemes';

const HEX = /^#[0-9a-f]{6}$/i;

describe('terminal themes', () => {
  it('ships twelve themes with unique ids and valid colours', () => {
    expect(TERMINAL_THEMES).toHaveLength(12);
    expect(new Set(TERMINAL_THEMES.map((t) => t.id)).size).toBe(12);
    for (const t of TERMINAL_THEMES) {
      for (const [k, v] of Object.entries(t)) if (typeof v === 'string' && v.startsWith('#')) expect(v, `${t.id}.${k}`).toMatch(HEX);
    }
  });

  it('keeps body text readable and gain/loss colours distinct on every theme', () => {
    for (const t of TERMINAL_THEMES) {
      expect(contrast(t.text, t.base), `${t.id} text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.base), `${t.id} accent`).toBeGreaterThanOrEqual(3);
      expect(contrast(t.green, t.base), `${t.id} green`).toBeGreaterThanOrEqual(3);
      expect(contrast(t.red, t.base), `${t.id} red`).toBeGreaterThanOrEqual(3);
      expect(t.green.toLowerCase()).not.toBe(t.red.toLowerCase());
    }
  });

  it('defines every Tailwind palette variable the app uses, as valid hex', () => {
    for (const t of TERMINAL_THEMES) {
      const v = buildThemeVars(t);
      for (const fam of ['slate', 'cyan', 'sky', 'blue', 'teal', 'emerald', 'rose', 'amber', 'indigo', 'violet', 'purple', 'fuchsia', 'orange', 'red', 'green']) {
        for (const s of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) expect(v[`--color-${fam}-${s}`], `${t.id} ${fam}-${s}`).toMatch(HEX);
      }
      expect(v['--color-slate-900']).toBe(t.base);
      expect(v['--color-slate-800']).toBe(t.surface);
      expect(v['--color-slate-200']).toBe(t.text);
    }
  });

  it('applies and clears a theme on the root element', () => {
    const props = new Map<string, string>();
    const attrs = new Map<string, string>();
    const root = {
      style: {
        setProperty: (k: string, v: string) => { props.set(k, v); },
        removeProperty: (k: string) => { props.delete(k); },
        getPropertyValue: (k: string) => props.get(k) ?? '',
      },
      setAttribute: (k: string, v: string) => { attrs.set(k, v); },
      removeAttribute: (k: string) => { attrs.delete(k); },
      getAttribute: (k: string) => attrs.get(k) ?? null,
    };
    for (const theme of TERMINAL_THEMES) {
      applyTerminalTheme(theme.id, root);
      expect(root.getAttribute('data-pp-finish')).toBe(theme.finish);
      expect(Object.fromEntries([...props].filter(([k]) => k !== 'color-scheme'))).toEqual(buildThemeVars(theme));
    }
    const applied = applyTerminalTheme('dracula', root);
    expect(applied?.id).toBe('dracula');
    expect(root.getAttribute('data-pp-theme')).toBe('dracula');
    expect(root.style.getPropertyValue('--color-slate-900')).toBe('#282a36');
    expect(applyTerminalTheme('', root)).toBeNull();
    expect(root.getAttribute('data-pp-theme')).toBeNull();
    expect(root.getAttribute('data-pp-finish')).toBeNull();
    expect(props.size).toBe(0);
    expect(root.style.getPropertyValue('--color-slate-900')).toBe('');
  });

  it('mixes colours linearly', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('gives the standard look to everybody without a choice, and respects every choice', () => {
    const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null });
    expect(chosenTheme('u1', store({}))).toBe(DEFAULT_THEME);
    expect(chosenTheme('u1', store({ primepipfx_theme: 'aurora' }))).toBe(DEFAULT_THEME);
    expect(chosenTheme('u1', store({ 'prime:theme:u1': 'nord' }))).toBe('nord');
    expect(chosenTheme('u2', store({ 'prime:theme:u1': 'nord' }))).toBe(DEFAULT_THEME);
    expect(chosenTheme('u1', store({ 'prime:theme:u1': 'original' }))).toBe('');
    expect(chosenTheme('u1', store({ primepipfx_theme: 'daylight' }))).toBe('');
  });

  it('moves the looks the terminal had set by itself to the standard look once, and nothing that somebody picked', () => {
    const device = (o: Record<string, string>) => ({ o, getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; } });
    for (const old of ['liquid-glass-ui-kit', 'liquid-glass-neon', 'midnight', 'linear-obsidian']) {
      const d = device({ primepipfx_theme: old, primepipfx_restore_theme: 'linear-obsidian' }); settleLook('u1', d);
      expect(chosenTheme('u1', d)).toBe(DEFAULT_THEME);
      expect(d.o.ppfx_look_before).toBe(old);
      expect(d.o.primepipfx_restore_theme).toBe('aurora');
      d.setItem('primepipfx_theme', old); settleLook('u1', d); // picked on purpose afterwards
      expect(chosenTheme('u1', d)).toBe('');
    }
    const picked = device({ primepipfx_theme: 'daylight' }); settleLook('u1', picked);
    expect(picked.o.primepipfx_theme).toBe('daylight');
    const themed = device({ primepipfx_theme: 'midnight', 'prime:theme:u1': 'nord' }); settleLook('u1', themed);
    expect(themed.o).toEqual({ primepipfx_theme: 'midnight', 'prime:theme:u1': 'nord' });
    const older = device({ primepipfx_theme: 'midnight', 'prime:theme:u1': 'original' }); settleLook('u1', older);
    expect(chosenTheme('u1', older)).toBe('');
  });

  it('keeps small text readable on every surface of the standard look, at any brightness', () => {
    const t = TERMINAL_THEMES.find((x) => x.id === DEFAULT_THEME)!;
    for (const b of [60, 104, 160]) { const x = withBrightness(t, b); const v = buildThemeVars(x);
      for (const bg of [x.crust!, x.base, x.surface]) { for (const c of [x.text, v['--color-slate-300'], v['--color-slate-400'], v['--color-slate-500'], x.accent, x.green, x.red, x.yellow]) expect(contrast(c, bg), `${c} on ${bg} at ${b}`).toBeGreaterThanOrEqual(bg === x.surface ? 4 : 4.5); } }
  });
});
