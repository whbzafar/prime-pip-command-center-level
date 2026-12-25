import path from 'node:path';
import { createCanvas, GlobalFonts, PDFDocument } from '@napi-rs/canvas';
import { docHasArabicScript, FONT_FILES, NUMBER_RUN, PdfCapabilityError, scriptOf, verifyFonts, type PdfDoc, type PdfResult } from './pdfEngine.js';

/**
 * LIGHT PDF WRITER — makes the same document as pdfEngine.ts without starting a browser. On the live 1 GB server a browser needs one to two minutes
 * to start, and the whole site stood still for up to 80 seconds while it did. This writer uses the drawing library that is already loaded for charts
 * (Skia, with HarfBuzz for joined Urdu and Arabic letters and right-to-left text) and the same bundled, checked fonts. It takes well under a second.
 */
const FACE = { nastaliq: ['PPL Nastaliq', FONT_FILES[0]], nastaliqBold: ['PPL Nastaliq B', FONT_FILES[1]], naskh: ['PPL Naskh', FONT_FILES[2]], naskhBold: ['PPL Naskh B', FONT_FILES[3]], sans: ['PPL Sans', FONT_FILES[4]], sansBold: ['PPL Sans B', FONT_FILES[5]], more: ['PPL Sans X', FONT_FILES[6]] } as const;
let ready = false;
function loadFonts() {
  if (ready) return; const v = verifyFonts(); if (!v.ok) throw new PdfCapabilityError(`The bundled PDF fonts failed verification: ${v.problems.slice(0, 3).join('; ')}`, 'fonts-missing');
  for (const [name, file] of Object.values(FACE)) if (!GlobalFonts.registerFromPath(path.join(v.dir, file), name)) throw new PdfCapabilityError(`The font ${file} could not be loaded.`, 'fonts-not-loaded'); ready = true;
}
/** Signs outside the bundled fonts come from the fonts of the server. A sign that no font there has is written in plain letters; a missing LETTER stops this writer, so text is never lost without a word. */
const BUNDLED = /[\u0000-\u024F\u02BB-\u02DC\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u1E00-\u1EFF\u2000-\u206F\u2074\u20A0-\u20C0\u2122\u2191\u2193\u2212\u2215\uFB50-\uFDFF\uFE70-\uFEFF]/; const PLAIN: Record<string, string> = { '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '≥': '>=', '≤': '<=', '≈': '~', '≠': '!=', '✓': 'Yes', '✔': 'Yes', '✗': 'No', '✘': 'No', '▲': '\u2191', '▼': '\u2193', '●': '•', '■': '•', '─': '-' };
const seen = new Map<string, string>();
function shape(ch: string) { const c = createCanvas(24, 24); const x = c.getContext('2d'); x.font = `16px "${FACE.sans[0]}", "DejaVu Sans"`; x.fillText(ch, 3, 18); return Buffer.from(x.getImageData(0, 0, 24, 24).data).toString('base64'); }
let none: string[] | null = null;
function drawable(t: string): string {
  let out = ''; for (const ch of t) {
    if (BUNDLED.test(ch)) { out += ch; continue; } let to = seen.get(ch);
    if (to === undefined) { none ||= [shape('\u{10FFFD}'), shape('\uE5E5'), shape(' ')]; to = none.includes(shape(ch)) ? (/\p{L}/u.test(ch) ? '\0' : PLAIN[ch] ?? '') : ch; if (seen.size < 5000) seen.set(ch, to); }
    if (to === '\0') throw new PdfCapabilityError(`No font for the letter ${ch}.`, 'fonts-not-loaded'); out += to;
  } return out;
}
const W = 595.28, H = 841.89, SIDE = 45.4, TOP = 58, BOTTOM = H - 52, WIDE = W - 2 * SIDE;
type Script = 'ur' | 'ar' | 'en'; interface Look { size: number; bold?: boolean; color?: string }
type Op = { k: 'text'; x: number; y: number; s: string; font: string; color: string; rtl: boolean } | { k: 'box'; x: number; y: number; w: number; h: number; color: string } | { k: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; w: number };
interface Word { s: string; bold: boolean; /** Written directly after the word before it, without a space (a comma after a bold part). */ glued?: boolean }

const familyOf = (script: Script, bold: boolean, naskhUrdu: boolean) => { const sans = `"${FACE[bold ? 'sansBold' : 'sans'][0]}", "${FACE.more[0]}", "DejaVu Sans"`; if (script === 'en') return sans; const f = script === 'ur' && !naskhUrdu ? (bold ? 'nastaliqBold' : 'nastaliq') : bold ? 'naskhBold' : 'naskh'; return `"${FACE[f][0]}", ${sans}`; };
/** Arabic-script text needs taller lines; Nastaliq hangs far below its line. */
const heightOf = (script: Script, size: number, naskhUrdu: boolean) => size * (script === 'ur' && !naskhUrdu ? 2.3 : script === 'en' ? 1.55 : 1.85);
/** Numbers and prices inside right-to-left text stay left-to-right, so "$2,650.50" keeps its sign on the correct side. */
const isolate = (t: string) => t.replace(NUMBER_RUN, (m) => (/^[A-Za-z]/.test(m) ? m : `\u2066${m}\u2069`));
/** Simple marks from written notes: **strong** becomes bold, the rest of the marks are left out. */
export function inline(t: string): Word[] {
  const out: Word[] = []; let open = true; drawable(t).replace(/`([^`]+)`/g, '$1').replace(/(^|\s)\*([^*\s][^*]*)\*(?=[\s.,;:!?)]|$)/g, '$1$2').split(/(\*\*[^*]+\*\*)/).forEach((part) => { const bold = /^\*\*[^*]+\*\*$/.test(part); const text = bold ? part.slice(2, -2) : part; const glued = !!text && !!out.length && !open && !/^\s/.test(text); text.split(/\s+/).filter(Boolean).forEach((s, i) => out.push({ s, bold, ...(i === 0 && glued ? { glued: true } : {}) })); if (text) open = /\s$/.test(text); }); return out;
}

const joined = (l: Word[]) => l.map((w, i) => (i && !w.glued ? ' ' : '') + w.s).join('');

export async function renderPdfLight(d: PdfDoc): Promise<PdfResult> {
  const t0 = Date.now(); loadFonts(); const naskhUrdu = d.urduStyle === 'naskh'; const pen = createCanvas(8, 8).getContext('2d'); const widths = new Map<string, number>();
  const wide = (font: string, s: string) => { const k = `${font}\n${s}`; let w = widths.get(k); if (w === undefined) { if (pen.font !== font) pen.font = font; w = pen.measureText(s).width; if (widths.size > 20_000) widths.clear(); widths.set(k, w); } return w; };
  const pages: Op[][] = [[]]; let y = TOP; const put = (o: Op) => { pages[pages.length - 1].push(o); }; const turn = () => { pages.push([]); y = TOP; }; const room = (h: number) => { if (y + h > BOTTOM && y > TOP) turn(); };
  const fontOf = (script: Script, look: Look, bold = !!look.bold) => `${look.size}px ${familyOf(script, bold, naskhUrdu)}`;

  /** Splits a text into lines that fit. A word that is wider than the line (a long address) is cut. */
  const fold = (text: string, max: number, look: Look) => {
    const script = scriptOf(text) as Script; const words = inline(text); const lines: Word[][] = [[]]; let used = 0;
    const add = (w: Word) => { const font = fontOf(script, look, look.bold || w.bold); const own = wide(font, w.s), gap = lines[lines.length - 1].length && !w.glued ? wide(font, ' ') : 0; if (used + gap + own > max && lines[lines.length - 1].length) { lines.push([]); used = 0; } used += (lines[lines.length - 1].length ? gap : 0) + own; lines[lines.length - 1].push(w); };
    for (const w of words) { const font = fontOf(script, look, look.bold || w.bold); let rest = w.s, glued = w.glued; while (wide(font, rest) > max && rest.length > 1) { let n = rest.length; while (n > 1 && wide(font, rest.slice(0, n)) > max) n = Math.max(1, Math.floor(n * 0.85)); add({ s: rest.slice(0, n), bold: w.bold, glued }); glued = true; rest = rest.slice(n); } add({ s: rest, bold: w.bold, glued }); }
    return { script, lines: lines.filter((l) => l.length), h: heightOf(script, look.size, naskhUrdu) };
  };
  /** Draws one line. Right-to-left lines are drawn whole, so the letters join and the order is right; left-to-right lines word group by word group for bold parts. */
  const draw = (line: Word[], script: Script, look: Look, x: number, max: number, base: number) => {
    const color = look.color || '#111111'; if (script !== 'en') { put({ k: 'text', x: x + max, y: base, s: isolate(joined(line)), font: fontOf(script, look), color, rtl: true }); return; }
    let at = x; for (let i = 0; i < line.length;) { let j = i; while (j < line.length && line[j].bold === line[i].bold) j++; const font = fontOf(script, look, look.bold || line[i].bold); const s = joined(line.slice(i, j)); put({ k: 'text', x: at, y: base, s, font, color, rtl: false }); at += wide(font, s) + (j < line.length && !line[j].glued ? wide(font, ' ') : 0); i = j; }
  };
  const baseline = (script: Script, size: number, h: number) => (script === 'ur' && !naskhUrdu ? h * 0.62 : (h - size) / 2 + size * 0.82);
  const block = (text: string, look: Look, after: number, x = SIDE, max = WIDE, first?: (script: Script, base: number) => void) => { const f = fold(text, max, look); f.lines.forEach((l, i) => { room(f.h); const base = y + baseline(f.script, look.size, f.h); if (i === 0) first?.(f.script, base); draw(l, f.script, look, x, max, base); y += f.h; }); y += after; };

  block(d.title, { size: 21, bold: true }, 3); if (d.subtitle) block(d.subtitle, { size: 11, color: '#555555' }, 3); if (d.author) block(d.author, { size: 9.5, color: '#666666' }, 3);
  for (const s of d.sections) {
    y += 13; const head = fold(s.heading, WIDE, { size: 14.5, bold: true }); room(head.h * head.lines.length + 48); // a heading never stands alone at the foot of a page
    block(s.heading, { size: 14.5, bold: true }, 2); put({ k: 'line', x1: SIDE, y1: y, x2: SIDE + WIDE, y2: y, color: '#cccccc', w: 0.8 }); y += 7;
    for (const p of s.paragraphs || []) block(p, { size: scriptOf(p) === 'en' ? 11 : 12 }, 6);
    for (const b of s.bullets || []) { const rtl = scriptOf(b) !== 'en'; block(b, { size: rtl ? 12 : 11 }, 3, rtl ? SIDE : SIDE + 16, WIDE - 16, (_script, base) => put({ k: 'text', x: rtl ? SIDE + WIDE - 4 : SIDE + 4, y: base, s: '•', font: fontOf('en', { size: 11 }), color: '#111111', rtl })); }
    if (s.table) {
      const { headers } = s.table; const rows = s.table.rows.map((r) => r.map(String)); const n = headers.length; const body: Look = { size: n > 7 ? 7.5 : n > 5 ? 8.5 : 9.5 }; const top: Look = { ...body, bold: true }; const pad = 5;
      const cells = (i: number) => [...rows.slice(0, 80).map((r) => r[i] ?? '')]; const size = (t: string, look: Look) => wide(fontOf(scriptOf(t) as Script, look), t); const longest = (t: string, look: Look) => Math.max(0, ...t.split(/\s+/).map((w) => size(w, look)));
      const least = headers.map((h, i) => Math.min(WIDE / Math.min(n, 3), Math.max(longest(h, top), ...cells(i).map((c) => longest(c, body))) + 2 * pad + 1)); const full = headers.map((h, i) => Math.min(WIDE * 0.55, Math.max(size(h, top), ...cells(i).map((c) => size(c, body))) + 2 * pad + 1)); const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
      const base = sum(least) > WIDE ? least.map((w) => (w / sum(least)) * WIDE) : least; const extra = full.map((w, i) => Math.max(0, w - base[i])); const cols = [...base]; let spare = WIDE - sum(base);
      extra.map((e, i) => ({ e, i })).sort((a, b) => a.e - b.e).forEach(({ e, i }, k) => { const give = Math.min(e, spare / (n - k)); cols[i] += give; spare -= give; }); const all1 = sum(cols); for (let i = 0; i < n; i++) cols[i] *= WIDE / all1; // no word is cut while there is room; short columns are served first
      const all = [...headers, ...rows.flat()]; const rtl = all.filter((c) => scriptOf(c) !== 'en').length > all.length / 2; const left = cols.map((_c, i) => (rtl ? SIDE + WIDE - cols.slice(0, i + 1).reduce((a, b) => a + b, 0) : SIDE + cols.slice(0, i).reduce((a, b) => a + b, 0)));
      const row = (cells: string[], look: Look, shade: boolean, again?: () => void) => {
        const f = cols.map((w, i) => fold(cells[i] ?? '', w - 2 * pad, look)); let from = f.map(() => 0);
        for (let more = true; more;) { // a row that is taller than a whole page goes on over the next one
          const full = Math.max(...f.map((c, i) => (c.lines.length - from[i]) * c.h), look.size * 1.5) + 2 * pad * 0.7; if (y + full > BOTTOM && y > TOP + 60) { turn(); again?.(); } const space = BOTTOM - y - pad * 1.4; const h = Math.min(full, BOTTOM - y);
          if (shade) put({ k: 'box', x: SIDE, y, w: WIDE, h, color: '#eef1f5' }); const next = f.map((c, i) => { const fit = Math.max(1, Math.floor(space / c.h)); c.lines.slice(from[i], from[i] + fit).forEach((l, k) => draw(l, c.script, look, left[i] + pad, cols[i] - 2 * pad, y + pad * 0.7 + k * c.h + baseline(c.script, look.size, c.h))); return Math.min(c.lines.length, from[i] + fit); });
          put({ k: 'line', x1: SIDE, y1: y, x2: SIDE + WIDE, y2: y, color: '#aaaaaa', w: 0.6 }); put({ k: 'line', x1: SIDE, y1: y + h, x2: SIDE + WIDE, y2: y + h, color: '#aaaaaa', w: 0.6 }); for (const x of [...left, SIDE + WIDE]) put({ k: 'line', x1: x, y1: y, x2: x, y2: y + h, color: '#aaaaaa', w: 0.6 });
          y += h; from = next; more = f.some((c, i) => from[i] < c.lines.length); if (more) { turn(); again?.(); }
        }
      };
      y += 4; room(60); const names = () => row(headers, top, true); names(); for (const r of rows) row(r, body, false, names); y += 10;
    }
    await new Promise<void>((go) => setImmediate(go)); // other visitors get their turn between sections
  }

  const doc = new PDFDocument({ title: d.title.slice(0, 200), ...(d.author ? { author: d.author.slice(0, 80) } : {}), creator: 'PrimePipFX' } as any); const small = { size: 8, color: '#666666' }; const headTitle = d.title.length > 90 ? `${d.title.slice(0, 89)}…` : d.title; const headScript = scriptOf(headTitle) as Script;
  for (let i = 0; i < pages.length; i++) {
    const c = doc.beginPage(W, H) as any; const text = (o: Extract<Op, { k: 'text' }>) => { c.font = o.font; c.fillStyle = o.color; c.direction = o.rtl ? 'rtl' : 'ltr'; c.textAlign = o.rtl ? 'right' : 'left'; c.fillText(o.s, o.x, o.y); };
    if (i > 0) text({ k: 'text', x: headScript === 'en' ? SIDE : SIDE + WIDE, y: 34, s: headTitle, font: fontOf(headScript, small), color: small.color, rtl: headScript !== 'en' }); const foot = `${i + 1} / ${pages.length}`; text({ k: 'text', x: (W - wide(fontOf('en', small), foot)) / 2, y: H - 26, s: foot, font: fontOf('en', small), color: small.color, rtl: false });
    for (const o of pages[i]) { if (o.k === 'text') text(o); else if (o.k === 'box') { c.fillStyle = o.color; c.fillRect(o.x, o.y, o.w, o.h); } else { c.strokeStyle = o.color; c.lineWidth = o.w; c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(o.x2, o.y2); c.stroke(); } }
    doc.endPage(); if (i % 10 === 9) await new Promise<void>((go) => setImmediate(go));
  }
  const data = Buffer.from(doc.close()); return { data, engine: 'light', chromium: '', fontsLoaded: docHasArabicScript(d) ? Object.values(FACE).map((f) => f[0]) : ['PPL Sans', 'PPL Sans B', 'PPL Sans X'], pages: pages.length, ms: Date.now() - t0 };
}
