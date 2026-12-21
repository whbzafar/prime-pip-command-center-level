/**
 * Terminal themes: ten well-known colour schemes that re-skin the whole interface at once.
 *
 * The app is built with Tailwind v4, where every colour utility (bg-slate-900, text-cyan-400,
 * border-rose-500/30 ...) reads a CSS variable (--color-slate-900 ...). A theme therefore only has to
 * redefine those variables on <html>: every panel, chip, chart frame, border and text colour follows
 * in one go, including the opacity variants, without touching any component.
 *
 * Palettes come from each scheme's official specification (Catppuccin, Tokyo Night, Dracula, Nord,
 * One Dark, Gruvbox, Rose Pine, GitHub Primer, Solarized, Monokai Pro). Shades that a scheme does not
 * define (for example a "crust" darker than its background) are derived by mixing, never invented hues.
 */
export interface TerminalTheme {
  id: string;
  name: string;
  tagline: string;
  /** Deepest background, page background (slate-950). Derived from `base` when omitted. */
  crust?: string;
  /** Main surface (slate-900). */
  base: string;
  /** Raised surface / card border (slate-800). */
  surface: string;
  /** Lines, hover fills (slate-700). */
  overlay: string;
  /** Dim text, placeholders (slate-500). */
  muted: string;
  /** Body text (slate-200). */
  text: string;
  /** Signature colour of the scheme: replaces the app's cyan highlight. */
  accent: string;
  red: string; orange: string; yellow: string; green: string; teal: string;
  cyan?: string; sky: string; blue: string; indigo?: string; purple: string; pink?: string;
}

export const TERMINAL_THEMES: TerminalTheme[] = [
  {
    id: 'catppuccin-mocha', name: 'Catppuccin Mocha', tagline: 'Soothing pastel on warm dark',
    crust: '#11111b', base: '#1e1e2e', surface: '#313244', overlay: '#45475a', muted: '#6c7086', text: '#cdd6f4',
    accent: '#cba6f7', red: '#f38ba8', orange: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', teal: '#94e2d5',
    cyan: '#89dceb', sky: '#74c7ec', blue: '#89b4fa', indigo: '#b4befe', purple: '#cba6f7', pink: '#f5c2e7',
  },
  {
    id: 'tokyo-night', name: 'Tokyo Night', tagline: 'Neon city, calm deep blue',
    crust: '#16161e', base: '#1a1b26', surface: '#24283b', overlay: '#3b4261', muted: '#565f89', text: '#c0caf5',
    accent: '#7aa2f7', red: '#f7768e', orange: '#ff9e64', yellow: '#e0af68', green: '#9ece6a', teal: '#73daca',
    cyan: '#7dcfff', sky: '#2ac3de', blue: '#7aa2f7', indigo: '#9d7cd8', purple: '#bb9af7',
  },
  {
    id: 'dracula', name: 'Dracula', tagline: 'High-contrast purple classic',
    crust: '#191a21', base: '#282a36', surface: '#343746', overlay: '#44475a', muted: '#6272a4', text: '#f8f8f2',
    accent: '#bd93f9', red: '#ff5555', orange: '#ffb86c', yellow: '#f1fa8c', green: '#50fa7b', teal: '#8be9fd',
    cyan: '#8be9fd', sky: '#8be9fd', blue: '#bd93f9', indigo: '#d6acff', purple: '#bd93f9', pink: '#ff79c6',
  },
  {
    id: 'nord', name: 'Nord', tagline: 'Arctic, north-bluish calm',
    base: '#2e3440', surface: '#3b4252', overlay: '#434c5e', muted: '#616e88', text: '#d8dee9',
    accent: '#88c0d0', red: '#bf616a', orange: '#d08770', yellow: '#ebcb8b', green: '#a3be8c', teal: '#8fbcbb',
    cyan: '#88c0d0', sky: '#81a1c1', blue: '#5e81ac', purple: '#b48ead',
  },
  {
    id: 'one-dark', name: 'One Dark', tagline: 'Atom classic, balanced and clear',
    crust: '#21252b', base: '#282c34', surface: '#2c313c', overlay: '#3e4451', muted: '#5c6370', text: '#abb2bf',
    accent: '#61afef', red: '#e06c75', orange: '#d19a66', yellow: '#e5c07b', green: '#98c379', teal: '#56b6c2',
    cyan: '#56b6c2', sky: '#61afef', blue: '#61afef', purple: '#c678dd',
  },
  {
    id: 'gruvbox-dark', name: 'Gruvbox Dark', tagline: 'Retro groove, warm and earthy',
    crust: '#1d2021', base: '#282828', surface: '#3c3836', overlay: '#504945', muted: '#928374', text: '#ebdbb2',
    accent: '#fabd2f', red: '#fb4934', orange: '#fe8019', yellow: '#fabd2f', green: '#b8bb26', teal: '#8ec07c',
    cyan: '#8ec07c', sky: '#83a598', blue: '#83a598', purple: '#d3869b',
  },
  {
    id: 'rose-pine', name: 'Rosé Pine', tagline: 'All natural pine, soho vibes',
    base: '#191724', surface: '#26233a', overlay: '#403d52', muted: '#6e6a86', text: '#e0def4',
    accent: '#c4a7e7', red: '#eb6f92', orange: '#ea9a97', yellow: '#f6c177', green: '#9ccfd8', teal: '#9ccfd8',
    cyan: '#9ccfd8', sky: '#9ccfd8', blue: '#3e8fb0', indigo: '#c4a7e7', purple: '#c4a7e7', pink: '#ebbcba',
  },
  {
    id: 'github-dark', name: 'GitHub Dark', tagline: 'Primer dark, crisp and neutral',
    crust: '#010409', base: '#0d1117', surface: '#161b22', overlay: '#30363d', muted: '#6e7681', text: '#e6edf3',
    accent: '#58a6ff', red: '#f85149', orange: '#db6d28', yellow: '#d29922', green: '#3fb950', teal: '#39c5cf',
    cyan: '#39c5cf', sky: '#79c0ff', blue: '#58a6ff', purple: '#bc8cff', pink: '#db61a2',
  },
  {
    id: 'solarized-dark', name: 'Solarized Dark', tagline: 'Precision colours for machines and people',
    base: '#002b36', surface: '#073642', overlay: '#17505e', muted: '#657b83', text: '#93a1a1',
    accent: '#2aa198', red: '#dc322f', orange: '#cb4b16', yellow: '#b58900', green: '#859900', teal: '#2aa198',
    cyan: '#2aa198', sky: '#268bd2', blue: '#268bd2', indigo: '#6c71c4', purple: '#6c71c4', pink: '#d33682',
  },
  {
    id: 'monokai-pro', name: 'Monokai Pro', tagline: 'Sublime heritage, vivid spectrum',
    crust: '#19181a', base: '#2d2a2e', surface: '#403e41', overlay: '#5b595c', muted: '#727072', text: '#fcfcfa',
    accent: '#ffd866', red: '#ff6188', orange: '#fc9867', yellow: '#ffd866', green: '#a9dc76', teal: '#78dce8',
    cyan: '#78dce8', sky: '#78dce8', blue: '#78dce8', indigo: '#ab9df2', purple: '#ab9df2', pink: '#ff6188',
  },
];

type RGB = [number, number, number];
const toRgb = (hex: string): RGB => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Linear mix in sRGB: t = 0 gives a, t = 1 gives b. */
export const mix = (a: string, b: string, t: number): string => {
  const x = toRgb(a), y = toRgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
};
const lum = (hex: string) => {
  const c = toRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
/** WCAG contrast ratio between two colours. */
export const contrast = (a: string, b: string) => {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const WHITE = '#ffffff';
const BLACK = '#000000';
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

/** A Tailwind-style 50..950 ramp around one colour (400 is the colour itself) that sinks into the page background. */
function hueRamp(c: string, base: string): Record<number, string> {
  return {
    50: mix(c, WHITE, 0.88), 100: mix(c, WHITE, 0.72), 200: mix(c, WHITE, 0.5), 300: mix(c, WHITE, 0.25), 400: c,
    500: mix(c, base, 0.15), 600: mix(c, base, 0.35), 700: mix(c, base, 0.52), 800: mix(c, base, 0.68),
    900: mix(c, base, 0.8), 950: mix(c, base, 0.9),
  };
}

/** Neutral ramp: 950 deepest background ... 50 brightest text. */
function neutralRamp(t: TerminalTheme): Record<number, string> {
  const crust = t.crust ?? mix(t.base, BLACK, 0.24);
  return {
    950: crust, 900: t.base, 800: t.surface, 700: t.overlay, 600: mix(t.overlay, t.muted, 0.5), 500: t.muted,
    400: mix(t.muted, t.text, 0.45), 300: mix(t.muted, t.text, 0.75), 200: t.text,
    100: mix(t.text, WHITE, 0.35), 50: mix(t.text, WHITE, 0.7),
  };
}

/** Every CSS variable a theme sets on <html>. */
export function buildThemeVars(t: TerminalTheme): Record<string, string> {
  const v: Record<string, string> = {};
  const crust = t.crust ?? mix(t.base, BLACK, 0.24);
  const put = (family: string, ramp: Record<number, string>) => STEPS.forEach((s) => { v[`--color-${family}-${s}`] = ramp[s]; });
  const cyan = t.cyan ?? t.accent;
  const indigo = t.indigo ?? mix(t.blue, t.purple, 0.5);
  const pink = t.pink ?? mix(t.red, t.purple, 0.5);

  const neutral = neutralRamp(t);
  put('slate', neutral); put('gray', neutral); put('zinc', neutral); put('neutral', neutral); put('stone', neutral);
  // The app's own highlight is cyan: it becomes the scheme's signature colour.
  put('cyan', hueRamp(t.accent === cyan ? cyan : t.accent, t.base));
  put('sky', hueRamp(t.sky, t.base)); put('blue', hueRamp(t.blue, t.base)); put('teal', hueRamp(t.teal, t.base));
  put('indigo', hueRamp(indigo, t.base)); put('violet', hueRamp(t.purple, t.base)); put('purple', hueRamp(t.purple, t.base));
  put('fuchsia', hueRamp(pink, t.base)); put('pink', hueRamp(pink, t.base));
  put('emerald', hueRamp(t.green, t.base)); put('green', hueRamp(t.green, t.base)); put('lime', hueRamp(t.green, t.base));
  put('red', hueRamp(t.red, t.base)); put('rose', hueRamp(t.red, t.base));
  put('amber', hueRamp(t.yellow, t.base)); put('yellow', hueRamp(t.yellow, t.base)); put('orange', hueRamp(t.orange, t.base));

  // The app's own named tokens (src/index.css :root).
  Object.assign(v, {
    '--bg': crust, '--bg-surface': t.base, '--bg-elevated': t.surface, '--bg-input': t.base,
    '--ink': neutral[100], '--ink-muted': neutral[300], '--ink-faint': neutral[400],
    '--accent': t.accent, '--accent-secondary': t.sky, '--accent-violet': t.purple, '--accent-rose': t.red,
    '--border-color': t.overlay, '--success': t.green, '--danger': t.red,
    '--pp-theme-base': t.base, '--pp-theme-accent': t.accent, '--pp-theme-crust': crust, '--pp-theme-surface': t.surface,
    '--pp-theme-overlay': t.overlay, '--pp-theme-text': t.text, '--pp-theme-muted': t.muted,
    // Command-shell tokens (src/index.css .prime-command-shell).
    '--prime-bg-0': crust, '--prime-bg-1': mix(t.base, t.surface, 0.35),
    '--prime-cyan': t.accent, '--prime-blue': t.blue, '--prime-aqua': t.teal, '--prime-gold': t.yellow,
    '--prime-positive': t.green, '--prime-negative': t.red, '--prime-warning': t.orange,
  });
  return v;
}

export const THEME_ATTR = 'data-pp-theme';

/** Applies a theme (or clears every theme variable when `id` is empty / unknown). Returns the applied theme. */
export interface ThemeRoot {
  style: { setProperty(k: string, v: string): void; removeProperty(k: string): string | void; getPropertyValue?(k: string): string };
  setAttribute(k: string, v: string): void;
  removeAttribute(k: string): void;
  getAttribute?(k: string): string | null;
}

export function applyTerminalTheme(id: string | null | undefined, root: ThemeRoot = document.documentElement): TerminalTheme | null {
  const theme = TERMINAL_THEMES.find((x) => x.id === id) || null;
  const keys = new Set<string>();
  TERMINAL_THEMES.forEach((x) => Object.keys(buildThemeVars(x)).forEach((k) => keys.add(k)));
  keys.forEach((k) => root.style.removeProperty(k));
  root.style.removeProperty('color-scheme');
  const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="theme-color"]') : null;
  if (!theme) {
    root.removeAttribute(THEME_ATTR);
    if (meta && meta.getAttribute('data-pp-original')) meta.setAttribute('content', meta.getAttribute('data-pp-original') as string);
    return null;
  }
  const vars = buildThemeVars(theme);
  Object.entries(vars).forEach(([k, val]) => root.style.setProperty(k, val));
  root.style.setProperty('color-scheme', 'dark');
  root.setAttribute(THEME_ATTR, theme.id);
  if (meta) {
    if (!meta.getAttribute('data-pp-original')) meta.setAttribute('data-pp-original', meta.getAttribute('content') || '');
    meta.setAttribute('content', theme.crust ?? mix(theme.base, BLACK, 0.24));
  }
  return theme;
}
