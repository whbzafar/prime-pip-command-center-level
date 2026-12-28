import { describe, expect, it } from 'vitest';
import { TERMINAL_THEMES, buildThemeVars, contrast, applyTerminalTheme, mix } from './terminalThemes';

const HEX = /^#[0-9a-f]{6}$/i;

describe('terminal themes', () => {
  it('ships eleven themes with unique ids and valid colours', () => {
    expect(TERMINAL_THEMES).toHaveLength(11);
    expect(new Set(TERMINAL_THEMES.map((t) => t.id)).size).toBe(11);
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
});
