/* Section director: reads the real page of the section being recorded and decides what the camera shows.
   It finds the element that actually scrolls, lists the section's real parts (headings, cards, inner tabs)
   in top-to-bottom order, and turns each part's on-screen box into a camera crop on the captured video.
   Nothing is guessed from a fixed "left/centre/right": every shot points at a real element. */

export interface Box { x: number; y: number; w: number; h: number }
export interface Beat { el: HTMLElement; label: string; click?: HTMLElement; /** tabs to open, in order, before this shot (resolved live by name) */ path?: string[]; /** a heading inside the opened view to frame */ focus?: string }

/** Inner tabs the agent may click to show more of a section. Anything that could trade, pay or delete is never clicked. */
export const DANGEROUS = /\b(buy|sell|close|delete|remove|log ?out|sign ?out|place|order|execute|pay|subscribe|purchase|reset|clear|cancel|confirm|submit|send|withdraw|deposit)\b|reviews?\b|feedback|testimonial|community|trader feed|rate us|announcement|notification|help|support/i;

const clean = (s: string | null | undefined, max = 46) => {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** Crop on the captured frame that frames `r` (in video pixels) at the target aspect ratio, with padding,
 *  never zooming past `minFrac` of the frame width and never leaving the frame. Pure, so it is unit tested. */
export function fitCrop(r: Box, aspect: number, vw: number, vh: number, pad = 0.12, minFrac = 0.3, maxFrac = 0.42): Box {
  // capped at maxFrac of the frame so text stays readable on a phone; wider parts are panned across instead
  const maxW = Math.min(vw * maxFrac, vh * aspect, vw);
  let w = Math.max(r.w * (1 + pad * 2), r.h * (1 + pad * 2) * aspect, vw * minFrac);
  w = Math.min(w, maxW);
  const h = w / aspect;
  const cx = r.w > w ? r.x + w / 2 - w * pad * 0.5 : r.x + r.w / 2;
  // tall parts: frame their top, where the title and the key numbers are
  const cy = r.h > h ? r.y + h / 2 - h * pad * 0.5 : r.y + r.h / 2;
  const x = Math.min(vw - w, Math.max(0, cx - w / 2));
  const y = Math.min(vh - h, Math.max(0, cy - h / 2));
  return { x, y, w, h };
}

/** Whole-frame crop at the target aspect ratio (intro, outro, fallback). */
export function fullCrop(aspect: number, vw: number, vh: number): Box {
  const w = Math.min(vw, vh * aspect); const h = w / aspect;
  return { x: (vw - w) / 2, y: 0, w, h };
}

/** Keeps parts in reading order, drops ones that overlap an earlier pick, and spreads the picks over the whole
 *  section when there are more than `max`. Pure (works on plain tops/heights), so it is unit tested. */
export function chooseParts<T extends { top: number; height: number }>(parts: T[], max = 9, minGap = 90): T[] {
  const sorted = [...parts].sort((a, b) => a.top - b.top);
  const kept: T[] = [];
  for (const p of sorted) { const last = kept[kept.length - 1]; if (!last || p.top - last.top >= minGap) kept.push(p); }
  if (kept.length <= max) return kept;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(kept[Math.round((i * (kept.length - 1)) / (max - 1))]);
  return Array.from(new Set(out));
}

/** The element that really scrolls this section: the page itself, or an inner panel that holds more content. */
export function findScroller(): HTMLElement {
  const page = (document.scrollingElement || document.documentElement) as HTMLElement;
  let best: HTMLElement = page; let bestExtra = page.scrollHeight - page.clientHeight;
  document.querySelectorAll<HTMLElement>('main *, [data-scroll-root]').forEach((el) => {
    if (el.closest('[role="dialog"]')) return;
    const extra = el.scrollHeight - el.clientHeight;
    if (extra < 200 || el.clientHeight < window.innerHeight * 0.45) return;
    const oy = getComputedStyle(el).overflowY;
    if (oy !== 'auto' && oy !== 'scroll') return;
    if (extra > bestExtra) { best = el; bestExtra = extra; }
  });
  return best;
}

const visible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  if (r.width < 140 || r.height < 24) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
};
/** A tab is small (a short word is often under 100 px wide), so it has its own, lower, size test. */
const tabVisible = (el: HTMLElement) => { const r = el.getBoundingClientRect(); if (r.width < 28 || r.height < 16) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
const outside = (el: HTMLElement) => !!el.closest('[role="dialog"], nav, header, aside, footer, [data-tour-skip]');

/** Lists the parts of the open section in reading order: every heading's card, plus up to three safe inner tabs. */
/** Every inner tab (sub-category) of the open section, so a recording can show each one — never anything that could trade, pay or delete. */
let skipLists: HTMLElement[] = [];
/** While a sub-category video is recorded, no tab row is treated as extra shots (its tabs are clicked on purpose, never as a shot). */
export const setSkipTablists = (l: HTMLElement[]) => { skipLists = l; };
const skipped = (t: HTMLElement) => skipLists.some((l) => l.contains(t));
export interface SubTab { el: HTMLElement; label: string; hint: string; /** Set for button groups that are not marked up as tabs: whether this one is the open one. */ active?: boolean }
/** Every visible row of tabs on the open section (two or more tabs), top to bottom, apart from the rows given. */
export function tablists(exclude: HTMLElement[] = []): { list: HTMLElement; tabs: SubTab[] }[] {
  const root = (document.querySelector('main') as HTMLElement | null) || document.body; const out: { list: HTMLElement; tabs: SubTab[] }[] = [];
  for (const list of [...root.querySelectorAll<HTMLElement>('[role="tablist"]')]) {
    if (outside(list) || !visible(list) || exclude.includes(list)) continue;
    const seen = new Set<string>(); const tabs: SubTab[] = [];
    list.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t) => {
      if (!tabVisible(t) || DANGEROUS.test(t.textContent || '')) return; const lines = (t.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean); const label = lines[0] || ''; if (label.length < 2 || label.length > 40 || seen.has(label.toLowerCase())) return;
      seen.add(label.toLowerCase()); tabs.push({ el: t, label, hint: lines.slice(1).join(' ').slice(0, 120) });
    });
    if (tabs.length >= 2) out.push({ list, tabs });
  }
  // Many screens build their sub-sections from plain buttons (a row of pills, a segmented control) instead of marked-up tabs.
  // When a screen has no real tab row, such a row is treated as one, so every sub-section is still opened and shown on video.
  if (!out.length) out.push(...pseudoTablists(root, exclude));
  return out;
}
const PSEUDO_BAD = /review|feedback|community|testimonial|trader feed|delete|remove|clear|reset|log ?out|sign ?out|disconnect|post|publish|send|submit|save|pay|buy|upgrade|subscribe|confirm|record|stop|download|export|import|upload|connect|invite|ban|block|approve|reject|withdraw|deposit|new trade|place|order|edit|add |create|apply|generate|admin|account|password|cancel|refresh|reload|scan|share|copy|close|full ?screen|minimi[sz]e|maximi[sz]e|expand|collapse|hide|show all|mute|volume|dark|light/i;
const TIMEFRAME = /^(\d+\s?[smhdw]|[mhdw]\d+|\d+\s?(min|hour|day|week|month)s?|all|live)$/i;
/** A row of 2-9 plain buttons where exactly one looks selected (aria state, or a different class than all the others). */
function pseudoTablists(root: HTMLElement, exclude: HTMLElement[]): { list: HTMLElement; tabs: SubTab[] }[] {
  const out: { list: HTMLElement; tabs: SubTab[] }[] = []; const seenLists = new Set<HTMLElement>();
  root.querySelectorAll<HTMLElement>('div, nav, ul, section').forEach((list) => {
    if (seenLists.has(list) || exclude.includes(list) || outside(list) || list.closest('form, [role="tablist"], .fixed, [data-tour-skip]') || !visible(list)) return;
    const kids = Array.from(list.children).filter((c): c is HTMLElement => c instanceof HTMLElement);
    if (kids.length < 2 || kids.length > 9 || !kids.every((k) => k.tagName === 'BUTTON' && !(k as HTMLButtonElement).disabled && (k as HTMLButtonElement).type !== 'submit')) return;
    const tabs: SubTab[] = []; const seen = new Set<string>();
    for (const k of kids) {
      if (!tabVisible(k)) return; const lines = (k.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean); const label = lines[0] || '';
      if (label.length < 3 || label.length > 32 || seen.has(label.toLowerCase()) || DANGEROUS.test(label) || PSEUDO_BAD.test(label) || TIMEFRAME.test(label) || /^[\d\s.,%+\-$]+$/.test(label)) return;
      seen.add(label.toLowerCase()); tabs.push({ el: k, label, hint: lines.slice(1).join(' ').slice(0, 120) });
    }
    const rects = kids.map((k) => k.getBoundingClientRect()); if (Math.max(...rects.map((r) => r.top)) - Math.min(...rects.map((r) => r.top)) > 70) return;
    const aria = kids.map((k) => k.getAttribute('aria-pressed') === 'true' || k.getAttribute('aria-selected') === 'true' || k.getAttribute('aria-current') === 'page' || k.getAttribute('aria-current') === 'true');
    let active: boolean[] | null = aria.filter(Boolean).length === 1 ? aria : null;
    if (!active) { const cls = kids.map((k) => String(k.className)); const counts = new Map<string, number>(); cls.forEach((c) => counts.set(c, (counts.get(c) || 0) + 1)); if (counts.size === 2) { const lone = [...counts.entries()].find(([, n]) => n === 1); if (lone && kids.length >= 3 || (lone && kids.length === 2)) active = cls.map((c) => c === lone![0]); } }
    if (!active) return;
    tabs.forEach((t, i) => { t.active = active![i]; }); kids.forEach(() => undefined); seenLists.add(list); out.push({ list, tabs });
  });
  return out.slice(0, 3);
}
/** The main row of tabs of the open section (the sub-categories), with each tab's name and one-line description. */
export const primaryTabs = (): { list: HTMLElement; tabs: SubTab[] } | null => tablists()[0] || null;
/** What a part of the screen is about, in words taken from the screen itself: its sentences, or else the names of the items it holds. */
export function describePart(el: HTMLElement, label: string, variant = 0): string {
  const lines = (el.innerText || '').split('\n').map((x) => x.trim()).filter(Boolean).filter((l) => l.toLowerCase() !== label.toLowerCase());
  const prose = lines.filter((l) => l.length >= 28 && l.length <= 220 && /[a-z]/i.test(l) && ((l.match(/[a-z ,.'’-]/gi) || []).length / l.length) > 0.85);
  const items = [...new Set(lines.filter((l) => l.length >= 3 && l.length <= 36 && /[a-z]{3}/i.test(l) && !/^[\d+\-.,%$ ]+$/.test(l) && !prose.includes(l)))].slice(0, 6);
  const a = prose.length ? prose.slice(variant % 2 === 0 ? 0 : Math.min(1, prose.length - 1), (variant % 2 === 0 ? 0 : Math.min(1, prose.length - 1)) + 1).join(' ').slice(0, 190) : '';
  const b = items.length >= 3 ? `${['It includes', 'You will find', 'Inside are', 'It brings together'][variant % 4]} ${items.slice(0, 5).join(', ')}.` : '';
  return `${a} ${b}`.trim().slice(0, 300);
}

export function discoverTabBeats(max = 8): Beat[] {
  const root = (document.querySelector('main') as HTMLElement | null) || document.body; const seen = new Set<string>(); const out: Beat[] = [];
  root.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t) => {
    if (out.length >= max || outside(t) || !tabVisible(t) || skipped(t) || DANGEROUS.test(t.textContent || '')) return;
    const label = clean(t.textContent); if (label.length < 2 || label.length > 40 || seen.has(label.toLowerCase())) return; seen.add(label.toLowerCase());
    out.push({ el: (t.closest('[role="tablist"]') as HTMLElement | null)?.parentElement || t, label, click: t });
  });
  return out;
}

/** Each function is shown once: a part whose label (ignoring case, spacing and punctuation) was already used is dropped, keeping the first. */
export function dedupeBeats<T extends { label: string }>(beats: T[]): T[] {
  const seen = new Set<string>();
  return beats.filter((b) => {
    const key = b.label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function discoverBeats(scroller: HTMLElement, sectionTitle: string, max = 9): Beat[] {
  const root = (document.querySelector('main') as HTMLElement | null) || document.body;
  const sTop = scroller === document.scrollingElement || scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top;
  const offset = scroller.scrollTop;
  const vh = window.innerHeight;
  const parts: { top: number; height: number; beat: Beat }[] = [];
  const used = new Set<HTMLElement>();
  root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, [role="heading"]').forEach((h) => {
    if (outside(h) || !visible(h)) return;
    const label = clean(h.textContent);
    if (label.length < 3 || (label.match(/[A-Za-z]/g) || []).length < 3 || label.toLowerCase() === sectionTitle.toLowerCase()) return; // numbers, symbols and the page title are not parts
    let block = (h.closest('section, article, [class*="rounded"]') as HTMLElement | null) || h.parentElement || h;
    if (block.getBoundingClientRect().height > vh * 1.6 || block === root) block = h.parentElement || h;
    if (used.has(block)) return;
    used.add(block);
    const r = block.getBoundingClientRect();
    parts.push({ top: r.top - sTop + offset, height: r.height, beat: { el: block, label } });
  });
  // sections built without headings: use the big cards
  if (parts.length < 3) {
    root.querySelectorAll<HTMLElement>('[class*="rounded"]').forEach((c) => {
      if (outside(c) || used.has(c) || !visible(c)) return;
      const r = c.getBoundingClientRect();
      if (r.width < window.innerWidth * 0.3 || r.height < 140 || r.height > vh * 1.6) return;
      if ([...used].some((u) => u.contains(c) || c.contains(u))) return;
      used.add(c);
      const label = clean(c.querySelector('h1,h2,h3,h4,strong,b,[class*="font-bold"]')?.textContent) || sectionTitle;
      parts.push({ top: r.top - sTop + offset, height: r.height, beat: { el: c, label } });
    });
  }
  const chosen = chooseParts(parts, Math.max(1, max - 2)).map((p) => p.beat);
  // inner tabs (charts, timeframes, sub-views): show up to three of them, never anything risky
  const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')]
    .filter((t) => !outside(t) && tabVisible(t) && !skipped(t) && t.getAttribute('aria-selected') !== 'true' && !DANGEROUS.test(t.textContent || '') && clean(t.textContent).length > 1)
    .slice(0, 3);
  const tabBeats: Beat[] = tabs.map((t) => ({ el: (t.closest('[role="tablist"]') as HTMLElement | null)?.parentElement || t, label: clean(t.textContent), click: t }));
  return dedupeBeats([...chosen.slice(0, 2), ...tabBeats, ...chosen.slice(2)]).slice(0, max);
}

/** Splits a pattern on its top-level "|" so the most specific wording (written first) can be tried first. */
export function altsOf(re: RegExp): RegExp[] {
  const src = re.source; const out: string[] = []; let depth = 0; let cur = ''; let esc = false; let cls = false;
  for (const ch of src) {
    if (esc) { cur += ch; esc = false; continue; }
    if (ch === '\\') { cur += ch; esc = true; continue; }
    if (cls) { cur += ch; if (ch === ']') cls = false; continue; }
    if (ch === '[') { cls = true; cur += ch; continue; }
    if (ch === '(') depth++; if (ch === ')') depth--;
    if (ch === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  const flags = re.flags.includes('i') ? re.flags : `${re.flags}i`;
  return out.filter(Boolean).map((a) => new RegExp(a, flags));
}

/** Finds the on-screen element whose visible text matches `re` and returns the card around it as a camera target.
 *  The first alternative of the pattern wins over later ones (so "ACCOUNT BALANCE" beats a stray "PKR" in a banner).
 *  Used so every narrated line can point at the exact feature it talks about, even when the screen has no headings. */
export function findByText(re: RegExp, avoid: HTMLElement[] = []): Beat | null {
  const root = (document.querySelector('main') as HTMLElement | null) || document.body;
  // page chrome (menus, footers, dialogs) is skipped, but a header or aside that sits inside the section itself is content
  const hidden = (e: HTMLElement) => { const x = e.closest('[role="dialog"], nav, header, aside, footer, [data-tour-skip]'); return !!x && !(root.contains(x) && x !== root); };
  const vh = window.innerHeight;
  for (const alt of altsOf(re)) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const txt = (n.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length < 3 || !alt.test(txt)) continue;
      let el = n.parentElement as HTMLElement | null; if (!el || el.closest('script, style')) continue;
      if (el.tagName === 'OPTION') el = el.closest('select'); // filter lists: frame the dropdown itself
      if (!el || hidden(el)) continue;
      // climb to a card that is big enough to frame, but not the whole page
      let card: HTMLElement | null = el;
      for (let i = 0; i < 7 && card; i++) {
        const r = card.getBoundingClientRect();
        if (r.width >= 200 && r.height >= 56) break;
        card = card.parentElement;
      }
      if (!card || card === root || hidden(card) || !visible(card)) continue;
      // a label inside a huge panel: frame just the row around the label, not the whole panel
      if (card.getBoundingClientRect().height > vh * 0.55) { const up = el.parentElement?.parentElement; card = up && !hidden(up) && visible(up) ? up : el; if (card.getBoundingClientRect().height > vh * 0.8) card = el; }
      const clash = (c: HTMLElement) => avoid.some((a) => a === c || a.contains(c) || c.contains(a));
      if (!clash(card)) return { el: card, label: clean(txt) };
      // the roomy card is already used by another line: frame the exact control or label instead
      const tight = (el.closest('button, select, a, input, [role="tab"], [role="button"]') as HTMLElement | null) || el;
      const tr = tight.getBoundingClientRect();
      if (tr.width >= 40 && tr.height >= 16 && !hidden(tight) && !avoid.some((a) => a === tight)) return { el: tight, label: clean(txt) };
    }
  }
  return null;
}

/** Smoothly brings a part into view inside its scroller, a little above centre so the camera has room. */
export function bringIntoView(scroller: HTMLElement, el: HTMLElement) {
  const isPage = scroller === document.scrollingElement || scroller === document.documentElement;
  const r = el.getBoundingClientRect();
  const viewH = isPage ? window.innerHeight : scroller.clientHeight;
  const sTop = isPage ? 0 : scroller.getBoundingClientRect().top;
  const want = scroller.scrollTop + (r.top - sTop) - Math.max(16, (viewH - Math.min(r.height, viewH)) * 0.35);
  const top = Math.max(0, Math.min(scroller.scrollHeight - viewH, want));
  if (isPage) window.scrollTo({ top, behavior: 'smooth' }); else scroller.scrollTo({ top, behavior: 'smooth' });
}

export function scrollToTop(scroller: HTMLElement) {
  const isPage = scroller === document.scrollingElement || scroller === document.documentElement;
  if (isPage) window.scrollTo({ top: 0, behavior: 'smooth' }); else scroller.scrollTo({ top: 0, behavior: 'smooth' });
}

/** An element's current box in captured-video pixels (the captured tab is the browser viewport). */
export function toVideo(el: HTMLElement, vw: number, vh: number): Box | null {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const sx = vw / window.innerWidth; const sy = vh / window.innerHeight;
  const x = Math.max(0, r.left * sx); const y = Math.max(0, r.top * sy);
  const w = Math.min(vw - x, r.width * sx); const h = Math.min(vh - y, r.height * sy);
  return w > 4 && h > 4 ? { x, y, w, h } : null;
}

/** Camera pan across a part larger than the shot: starts at its top-left, ends at its bottom-right. `k` is 0..1. */
export function panCrop(r: Box, crop: Box, vw: number, vh: number, k: number): Box {
  const x0 = Math.max(0, Math.min(vw - crop.w, r.x - crop.w * 0.04)); const x1 = Math.max(0, Math.min(vw - crop.w, r.x + r.w - crop.w * 0.96));
  const y0 = Math.max(0, Math.min(vh - crop.h, r.y - crop.h * 0.04)); const y1 = Math.max(0, Math.min(vh - crop.h, r.y + r.h - crop.h * 0.96));
  const px = r.w > crop.w ? x0 + (Math.max(x0, x1) - x0) * k : crop.x; const py = r.h > crop.h ? y0 + (Math.max(y0, y1) - y0) * k : crop.y;
  return { ...crop, x: px, y: py };
}
