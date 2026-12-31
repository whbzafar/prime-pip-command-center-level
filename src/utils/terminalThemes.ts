/** Keep the original storage IDs so saved preferences migrate in place. */
export interface TerminalTheme {
  finish: 'glass' | 'grid' | 'matte' | 'folio';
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
  /** Strong fills keep nearly their full colour instead of sinking into the page. */
  vivid?: boolean;
  red: string; orange: string; yellow: string; green: string; teal: string;
  cyan?: string; sky: string; blue: string; indigo?: string; purple: string; pink?: string;
}

/** The look everybody gets who has not chosen one: night blue with a bright cyan, blue and violet. */
export const DEFAULT_THEME = 'prime-aurora';
/** Stored when somebody deliberately goes back to the older built-in look. */
export const ORIGINAL_LOOK = 'original';

export const TERMINAL_THEMES: TerminalTheme[] = [
  {
    id: DEFAULT_THEME, name: 'Prime Aurora', tagline: 'Night blue · cyan, blue and violet', finish: 'glass', vivid: true,
    crust: '#060917', base: '#10163a', surface: '#1a224c', overlay: '#33407a', muted: '#a2afd6', text: '#eef2ff',
    accent: '#2bd6ff', red: '#ff5c82', orange: '#ff9d52', yellow: '#ffcb4d', green: '#25e6a6', teal: '#2be0d2',
    cyan: '#2bd6ff', sky: '#62cbff', blue: '#6b93ff', indigo: '#8b83ff', purple: '#b884ff', pink: '#ff74bf',
  },
  {
    id: 'event-horizon', name: 'Event Horizon', tagline: 'Starlight · copper · infinite depth', finish: 'glass',
    crust: '#040715', base: '#0d1427', surface: '#1b2844', overlay: '#39496b', muted: '#a4b4cf', text: '#edf4ff',
    accent: '#a8d8ff', red: '#ff8291', orange: '#ffab78', yellow: '#ffda9f', green: '#56e5b3', teal: '#65dbce',
    cyan: '#98dcff', sky: '#80beff', blue: '#729fff', indigo: '#939ff8', purple: '#b59efc', pink: '#f1a5d3',
  },
  {
    id: 'catppuccin-mocha', name: 'Iris Glass', tagline: 'Violet haze · soft glass', finish: 'glass',
    crust: '#0c0b16', base: '#17162a', surface: '#2b2a3c', overlay: '#434252', muted: '#9998a1', text: '#ececee',
    accent: '#c4a6ff', red: '#f38ba8', orange: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', teal: '#94e2d5',
    cyan: '#89dceb', sky: '#74c7ec', blue: '#89b4fa', indigo: '#b4befe', purple: '#cba6f7', pink: '#f5c2e7',
  },
  {
    id: 'tokyo-night', name: 'Midnight Exchange', tagline: 'Cobalt · precision grid', finish: 'grid',
    crust: '#060c18', base: '#0c172e', surface: '#212b40', overlay: '#3a4356', muted: '#9499a3', text: '#ececee',
    accent: '#78b4ff', red: '#f7768e', orange: '#ff9e64', yellow: '#e0af68', green: '#9ece6a', teal: '#73daca',
    cyan: '#7dcfff', sky: '#2ac3de', blue: '#7aa2f7', indigo: '#9d7cd8', purple: '#bb9af7',
  },
  {
    id: 'dracula', name: 'Amethyst', tagline: 'Orchid · floating glass', finish: 'glass',
    crust: '#15161c', base: '#282a36', surface: '#3a3c47', overlay: '#51525c', muted: '#a0a1a7', text: '#eeeeef',
    accent: '#ddacff', red: '#ff5555', orange: '#ffb86c', yellow: '#f1fa8c', green: '#50fa7b', teal: '#8be9fd',
    cyan: '#8be9fd', sky: '#8be9fd', blue: '#bd93f9', indigo: '#d6acff', purple: '#bd93f9', pink: '#ff79c6',
  },
  {
    id: 'nord', name: 'Fjord', tagline: 'Polar blue · quiet matte', finish: 'matte',
    crust: '#0c141c', base: '#182635', surface: '#2c3846', overlay: '#444f5b', muted: '#99a0a6', text: '#edeeef',
    accent: '#90e3ec', red: '#bf616a', orange: '#d08770', yellow: '#ebcb8b', green: '#a3be8c', teal: '#8fbcbb',
    cyan: '#88c0d0', sky: '#81a1c1', blue: '#5e81ac', purple: '#b48ead',
  },
  {
    id: 'one-dark', name: 'Carbon Desk', tagline: 'Graphite · compact grid', finish: 'grid',
    crust: '#0a0c0f', base: '#13171c', surface: '#272b2f', overlay: '#404347', muted: '#97999b', text: '#ececed',
    accent: '#c3deff', red: '#e06c75', orange: '#d19a66', yellow: '#e5c07b', green: '#98c379', teal: '#56b6c2',
    cyan: '#56b6c2', sky: '#61afef', blue: '#61afef', purple: '#c678dd',
  },
  {
    id: 'gruvbox-dark', name: 'Bullion', tagline: 'Brass · editorial serif', finish: 'folio',
    crust: '#110f0d', base: '#211d19', surface: '#34302d', overlay: '#4b4845', muted: '#9d9c9a', text: '#ededed',
    accent: '#ffcc73', red: '#fb4934', orange: '#fe8019', yellow: '#fabd2f', green: '#b8bb26', teal: '#8ec07c',
    cyan: '#8ec07c', sky: '#83a598', blue: '#83a598', purple: '#d3869b',
  },
  {
    id: 'rose-pine', name: 'Rosewood', tagline: 'Blush · editorial serif', finish: 'folio',
    crust: '#150e13', base: '#281a25', surface: '#3a2d38', overlay: '#51464e', muted: '#a09a9f', text: '#eeedee',
    accent: '#ffafbc', red: '#eb6f92', orange: '#ea9a97', yellow: '#f6c177', green: '#9ccfd8', teal: '#9ccfd8',
    cyan: '#9ccfd8', sky: '#9ccfd8', blue: '#3e8fb0', indigo: '#c4a7e7', purple: '#c4a7e7', pink: '#ebbcba',
  },
  {
    id: 'github-dark', name: 'Black Pearl', tagline: 'Ink · quiet matte', finish: 'matte',
    crust: '#06080b', base: '#0c1016', surface: '#21242a', overlay: '#3a3d42', muted: '#949698', text: '#ececec',
    accent: '#e0e7f1', red: '#f85149', orange: '#db6d28', yellow: '#d29922', green: '#3fb950', teal: '#39c5cf',
    cyan: '#39c5cf', sky: '#79c0ff', blue: '#58a6ff', purple: '#bc8cff', pink: '#db61a2',
  },
  {
    id: 'solarized-dark', name: 'Tidal', tagline: 'Lagoon · soft glass', finish: 'glass',
    crust: '#031315', base: '#062529', surface: '#1b383b', overlay: '#354e52', muted: '#919fa1', text: '#ebeeee',
    accent: '#53eed3', red: '#dc322f', orange: '#cb4b16', yellow: '#b58900', green: '#859900', teal: '#2aa198',
    cyan: '#2aa198', sky: '#268bd2', blue: '#268bd2', indigo: '#6c71c4', purple: '#6c71c4', pink: '#d33682',
  },
  {
    id: 'monokai-pro', name: 'Juniper', tagline: 'Citrus · precision grid', finish: 'grid',
    crust: '#0a1110', base: '#13211f', surface: '#273432', overlay: '#404b4a', muted: '#979d9c', text: '#eceded',
    accent: '#c5f884', red: '#ff6188', orange: '#fc9867', yellow: '#ffd866', green: '#a9dc76', teal: '#78dce8',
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
function hueRamp(c: string, base: string, vivid = false): Record<number, string> {
  const [s5, s6, s7] = vivid ? [0.04, 0.16, 0.38] : [0.15, 0.35, 0.52];
  return {
    50: mix(c, WHITE, 0.88), 100: mix(c, WHITE, 0.72), 200: mix(c, WHITE, 0.5), 300: mix(c, WHITE, 0.25), 400: c,
    500: mix(c, base, s5), 600: mix(c, base, s6), 700: mix(c, base, s7), 800: mix(c, base, 0.68),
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
  put('cyan', hueRamp(t.accent === cyan ? cyan : t.accent, t.base, t.vivid));
  put('sky', hueRamp(t.sky, t.base, t.vivid)); put('blue', hueRamp(t.blue, t.base, t.vivid)); put('teal', hueRamp(t.teal, t.base, t.vivid));
  put('indigo', hueRamp(indigo, t.base, t.vivid)); put('violet', hueRamp(t.purple, t.base, t.vivid)); put('purple', hueRamp(t.purple, t.base, t.vivid));
  put('fuchsia', hueRamp(pink, t.base, t.vivid)); put('pink', hueRamp(pink, t.base, t.vivid));
  put('emerald', hueRamp(t.green, t.base, t.vivid)); put('green', hueRamp(t.green, t.base, t.vivid)); put('lime', hueRamp(t.green, t.base, t.vivid));
  put('red', hueRamp(t.red, t.base, t.vivid)); put('rose', hueRamp(t.red, t.base, t.vivid));
  put('amber', hueRamp(t.yellow, t.base, t.vivid)); put('yellow', hueRamp(t.yellow, t.base, t.vivid)); put('orange', hueRamp(t.orange, t.base, t.vivid));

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
const savedTemplate = () => { try { return localStorage.getItem('primepipfx_theme') || 'aurora'; } catch { return 'aurora'; } };
export interface ThemeRoot {
  style: { setProperty(k: string, v: string): void; removeProperty(k: string): string | void; getPropertyValue?(k: string): string };
  setAttribute(k: string, v: string): void;
  removeAttribute(k: string): void;
  getAttribute?(k: string): string | null;
}

const palettes = new Map<string, Record<string,string>>();
function palette(theme: TerminalTheme) {
  let vars = palettes.get(theme.id);
  if (!vars) { vars = buildThemeVars(theme); palettes.set(theme.id, vars); }
  return vars;
}

/** Which look a person gets: their own choice, the older look if they chose that or one of its templates, otherwise the default. */
export function chosenTheme(userId: string | null | undefined, store: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): string {
  try {
    const saved = store?.getItem(`prime:theme:${userId || 'guest'}`) || '';
    if (TERMINAL_THEMES.some((t) => t.id === saved)) return saved;
    if (saved === ORIGINAL_LOOK) return '';
    if (saved === 'prime-pro') return DEFAULT_THEME; // the grey look that this one replaced
    const template = store?.getItem('primepipfx_theme') || 'aurora';
    return template === 'aurora' ? DEFAULT_THEME : '';
  } catch { return DEFAULT_THEME; }
}

/** Looks that nobody had to pick: the terminal's own buttons (Restore, Generate, day and night) and old fallbacks saved them. */
const OWN_LOOKS = ['liquid-glass-ui-kit', 'liquid-glass-neon', 'midnight', 'linear-obsidian'];
export const LOOK_BEFORE = 'ppfx_look_before';
const LOOK_SETTLED = 'ppfx_look_settled';

/**
 * Runs once per device: whoever still sits on one of those looks gets the standard look too, and the old one is kept for
 * "Use the older look". A theme or template that somebody picked is never touched, and neither is anything picked afterwards.
 */
export function settleLook(userId: string | null | undefined, store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try {
    if (!store || store.getItem(LOOK_SETTLED) || store.getItem(`prime:theme:${userId || 'guest'}`)) return;
    const template = store.getItem('primepipfx_theme') || '';
    store.setItem(LOOK_SETTLED, '1');
    if (OWN_LOOKS.includes(store.getItem('primepipfx_restore_theme') || '')) store.setItem('primepipfx_restore_theme', 'aurora');
    if (!OWN_LOOKS.includes(template)) return;
    store.setItem(LOOK_BEFORE, template);
    store.setItem('primepipfx_theme', 'aurora');
  } catch { /* storage blocked */ }
}

/** The brightness control (60 to 160, 104 is normal) lifts or lowers the surfaces of a theme, never its text or signal colours. */
export function withBrightness(t: TerminalTheme, brightness: number): TerminalTheme {
  const by = Math.max(-44, Math.min(56, brightness - 104)); if (!by) return t;
  const f = (c: string) => (by > 0 ? mix(c, '#ffffff', by / 1300) : mix(c, '#000000', -by / 90));
  return { ...t, crust: f(t.crust ?? mix(t.base, '#000000', 0.24)), base: f(t.base), surface: f(t.surface), overlay: f(t.overlay) };
}

export function applyTerminalTheme(id: string | null | undefined, root: ThemeRoot = document.documentElement, brightness = 104): TerminalTheme | null {
  const theme = TERMINAL_THEMES.find((x) => x.id === id) || null;
  const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="theme-color"]') : null;
  // The older look keys its star fields, glows and card styles on data-theme. The standard look takes that place, so none of it is drawn or computed.
  if (theme?.id === DEFAULT_THEME) root.setAttribute('data-theme', DEFAULT_THEME);
  else if (root.getAttribute?.('data-theme') === DEFAULT_THEME) root.setAttribute('data-theme', savedTemplate());
  if (!theme) {
    if (root.getAttribute?.(THEME_ATTR) !== null) {
      Object.keys(palette(TERMINAL_THEMES[0])).forEach(k => root.style.removeProperty(k));
      root.style.removeProperty('color-scheme');
    }
    root.removeAttribute('data-pp-finish');
    root.removeAttribute(THEME_ATTR);
    if (meta && meta.getAttribute('data-pp-original')) meta.setAttribute('content', meta.getAttribute('data-pp-original') as string);
    return null;
  }
  const vars = brightness === 104 ? palette(theme) : buildThemeVars(withBrightness(theme, brightness));
  root.setAttribute('data-pp-finish', theme.finish);
  Object.entries(vars).forEach(([k, val]) => root.style.setProperty(k, val));
  root.style.setProperty('color-scheme', 'dark');
  root.setAttribute(THEME_ATTR, theme.id);
  if (meta) {
    if (!meta.getAttribute('data-pp-original')) meta.setAttribute('data-pp-original', meta.getAttribute('content') || '');
    meta.setAttribute('content', theme.crust ?? mix(theme.base, BLACK, 0.24));
  }
  return theme;
}
