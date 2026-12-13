import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { chromiumPath, fontDir } from './pdfEngine.js';

/**
 * IMAGE MAKER — graphic design on CPU: logos, YouTube thumbnails, social posts, stories, banners, posters, icons.
 * The design is written as SVG (by the model, or a built-in template), sanitised (no scripts, handlers, external links),
 * rendered to PNG in headless Chromium with the network off, then MEASURED: not blank, every text inside the canvas,
 * no two texts overlapping, smallest text readable. Failures go back to the model with the measurements (repair).
 * It makes designed graphics, not photographs; photoreal image generation needs a GPU diffusion model.
 */
export const SIZES = { thumbnail: [1280, 720], square: [1080, 1080], story: [1080, 1920], logo: [1024, 1024], banner: [1500, 500], poster: [1080, 1350] } as const;
export type SizeName = keyof typeof SIZES;
export interface ImageResult { title: string; size: SizeName; width: number; height: number; svg: string; png: Buffer; engine: string; checks: Array<{ name: string; ok: boolean; detail: string }>; rounds: number; removed: string[] }

export function sizeFor(text: string): SizeName {
  const t = text.toLowerCase();
  if (/\b(thumbnail|youtube|yt)\b/.test(t)) return 'thumbnail'; if (/\b(logo|icon|emblem|monogram)\b/.test(t)) return 'logo'; if (/\b(story|stories|reel|reels|tiktok|shorts|status)\b/.test(t)) return 'story';
  if (/\b(banner|cover|header|twitter|linkedin)\b/.test(t)) return 'banner'; if (/\b(poster|flyer)\b/.test(t)) return 'poster'; return 'square';
}

/** Removes anything that could run code or reach the network. Returns the cleaned SVG and what was removed. */
export function sanitizeSvg(raw: string, w: number, h: number): { svg: string; removed: string[] } {
  const removed: string[] = []; let s = String(raw || '').replace(/^\s*```(?:svg|xml)?\s*|\s*```\s*$/g, '').trim();
  const strip = (re: RegExp, what: string) => { s = s.replace(re, () => { removed.push(what); return ''; }); };
  strip(/<\?xml[^>]*\?>/gi, 'xml declaration'); strip(/<!DOCTYPE[^>]*>/gi, 'doctype'); strip(/<script\b[\s\S]*?<\/script\s*>/gi, 'script'); strip(/<script\b[^>]*\/>/gi, 'script');
  strip(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, 'foreignObject'); strip(/<(iframe|object|embed|audio|video|canvas)\b[\s\S]*?(<\/\1\s*>|\/>)/gi, 'embedded content');
  strip(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, 'event handler');
  s = s.replace(/\s+(xlink:href|href)\s*=\s*("([^"]*)"|'([^']*)')/gi, (m, _a, _q, d1, d2) => { const v = (d1 ?? d2 ?? '').trim(); if (v.startsWith('#') || /^data:image\/(png|jpeg|gif|webp);base64,/i.test(v)) return m; removed.push('external link'); return ''; });
  s = s.replace(/@import[^;]*;?/gi, () => { removed.push('css import'); return ''; }).replace(/url\(\s*['"]?(?!#)(?!data:image\/)[^)]*\)/gi, () => { removed.push('external url()'); return 'none'; });
  if (!/^<svg\b/i.test(s)) { const i = s.search(/<svg\b/i); s = i >= 0 ? s.slice(i) : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#111"/></svg>`; }
  s = s.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => { let a = attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, ''); if (!/xmlns=/.test(a)) a += ' xmlns="http://www.w3.org/2000/svg"'; if (!/viewBox=/i.test(a)) a += ` viewBox="0 0 ${w} ${h}"`; return `<svg${a} width="${w}" height="${h}">`; });
  return { svg: s, removed };
}

const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));
function pngStats(buf: Buffer) { try { const { PNG } = nodeReq()('pngjs'); const p = PNG.sync.read(buf); const cs = new Set<number>(); let sum = 0, sq = 0, n = 0; for (let y = 0; y < p.height; y += 6) for (let x = 0; x < p.width; x += 6) { const i = (y * p.width + x) * 4; cs.add(((p.data[i] >> 4) << 8) | ((p.data[i + 1] >> 4) << 4) | (p.data[i + 2] >> 4)); const l = 0.299 * p.data[i] + 0.587 * p.data[i + 1] + 0.114 * p.data[i + 2]; sum += l; sq += l * l; n++; } const m = sum / n; return { colors: cs.size, std: Math.sqrt(Math.max(0, sq / n - m * m)) }; } catch { return { colors: 0, std: 0 }; } }
const FONTS = [['PP Sans', 'noto-sans-latin-400-normal'], ['PP Sans', 'noto-sans-latin-700-normal', '700'], ['PP Naskh', 'noto-naskh-arabic-arabic-400-normal'], ['PP Nastaliq', 'noto-nastaliq-urdu-arabic-400-normal']];

let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => { const r = chain.then(fn, fn); chain = r.catch(() => undefined); return r; };

export interface Measure { png: Buffer; checks: Array<{ name: string; ok: boolean; detail: string }> }
export async function renderSvg(svg: string, w: number, h: number): Promise<Measure> {
  return serial(async () => {
    const bin = chromiumPath(); if (!bin) throw new Error('This server has no Chromium, so the image cannot be rendered. The production container includes it.'); let browser: any;
    try {
      const { chromium } = nodeReq()('playwright-core'); browser = await chromium.launch({ executablePath: bin, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'], timeout: 30_000 });
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const page = await ctx.newPage(); const fd = fontDir();
      const css = fd ? FONTS.map(([f, file, wt]) => `@font-face{font-family:"${f}";src:url("/f/${file}.woff2") format("woff2");font-weight:${wt || 400}}`).join('') : '';
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src http://img.local; img-src data:"><style>${css}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff}svg{display:block}</style></head><body>${svg}</body></html>`;
      await ctx.route('**/*', async (r: any) => { const u = r.request().url(); if (u === 'http://img.local/') return r.fulfill({ status: 200, body: html, headers: { 'content-type': 'text/html; charset=utf-8' } }); const m = u.match(/^http:\/\/img\.local\/f\/([a-z0-9-]+\.woff2)$/); if (m && fd && fs.existsSync(path.join(fd, m[1]))) return r.fulfill({ status: 200, body: fs.readFileSync(path.join(fd, m[1])), headers: { 'content-type': 'font/woff2' } }); return r.abort(); });
      await page.goto('http://img.local/', { waitUntil: 'load', timeout: 20_000 }); await page.evaluate(async () => { try { await (document as any).fonts.ready; } catch { /* none */ } }); await page.waitForTimeout(150);
      const m = await page.evaluate(([W, H]: number[]) => {
        const root = document.querySelector('svg'); if (!root) return { ok: false, texts: [], parseError: 'no <svg> element' } as any;
        const texts = [...root.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(t).fontSize) || 0; const ctm = (t as any).getScreenCTM?.(); const scale = ctm ? Math.hypot(ctm.a, ctm.b) : 1; return { s: (t.textContent || '').trim().slice(0, 40), x: r.left, y: r.top, r: r.right, b: r.bottom, px: fs * scale }; }).filter((t) => t.s && t.r - t.x > 0);
        const ext = [...document.querySelectorAll('[href],[src]')].map((e) => e.getAttribute('href') || e.getAttribute('src') || '').filter((v) => v && !v.startsWith('#') && !v.startsWith('data:'));
        return { ok: true, texts, ext, scripts: document.querySelectorAll('script').length, W, H };
      }, [w, h]);
      const png: Buffer = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: w, height: h } }); const st = pngStats(png);
      const checks: Measure['checks'] = [];
      checks.push({ name: 'safe: no scripts or outside links', ok: m.ok && m.scripts === 0 && !(m.ext || []).length, detail: m.ok ? `${m.scripts} scripts, ${(m.ext || []).length} outside links` : m.parseError });
      checks.push({ name: 'not blank', ok: st.colors >= 6 && st.std > 4, detail: `${st.colors} colour groups, contrast ${st.std.toFixed(1)}` });
      const out = (m.texts || []).filter((t: any) => t.x < -2 || t.y < -2 || t.r > w + 2 || t.b > h + 2);
      checks.push({ name: 'all text inside the canvas', ok: !out.length, detail: out.length ? out.slice(0, 3).map((t: any) => `"${t.s}" spills to x ${Math.round(t.x)}–${Math.round(t.r)}, y ${Math.round(t.y)}–${Math.round(t.b)} (canvas ${w}×${h})`).join('; ') : `${(m.texts || []).length} text element(s) inside` });
      const T = m.texts || []; const hits: string[] = []; for (let i = 0; i < T.length; i++) for (let k = i + 1; k < T.length; k++) { const a = T[i], b = T[k]; const ix = Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y)); const small = Math.min((a.r - a.x) * (a.b - a.y), (b.r - b.x) * (b.b - b.y)); if (small > 0 && (ix * iy) / small > 0.25) hits.push(`"${a.s}" and "${b.s}"`); }
      checks.push({ name: 'no overlapping text', ok: !hits.length, detail: hits.length ? hits.slice(0, 3).join('; ') : 'none overlap' });
      const minPx = T.length ? Math.min(...T.map((t: any) => t.px)) : 0; const need = Math.round(Math.min(w, h) * 0.02);
      checks.push({ name: 'smallest text is readable', ok: !T.length || minPx >= need, detail: T.length ? `smallest ${Math.round(minPx)} px (needs ≥ ${need} px at this size)` : 'no text' });
      return { png, checks };
    } finally { try { await browser?.close(); } catch { /* closed */ } }
  });
}

// ---------- templates (no model) ----------
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const ARABIC = /[؀-ۿ]/;
function wrap(text: string, maxChars: number, maxLines: number) { const words = text.split(/\s+/).filter(Boolean); const lines: string[] = []; let cur = ''; for (const w0 of words) { const t = cur ? `${cur} ${w0}` : w0; if (t.length > maxChars && cur) { lines.push(cur); cur = w0; } else cur = t; } if (cur) lines.push(cur); if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; } return lines; }
export function subjectOf(req: string) {
  let t = req.trim().replace(/^(please\s+)?(make|create|design|draw|generate|build)\s+(me\s+)?(an?\s+|the\s+)?/i, '');
  for (let i = 0; i < 3; i++) t = t.replace(/^(an?\s+|the\s+)?(youtube|yt|instagram|insta|ig|tiktok|facebook|fb|twitter|x|linkedin|whatsapp|pinterest)?\s*(video\s+)?(thumbnail|logo|poster|banner|post|story|stories|reel|image|picture|graphic|flyer|cover|status|header|icon)\s*(for|about|of|saying|with|that says)?\s*[:\-–—]?\s*/i, '').trim();
  t = t.replace(/^["“']|["”']$/g, '').trim(); return (t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Prime').slice(0, 90);
}
export function templateSvg(req: string, size: SizeName): { title: string; svg: string } {
  const [W, H] = SIZES[size]; const subject = subjectOf(req); const rtl = ARABIC.test(subject); const font = rtl ? 'PP Nastaliq, PP Naskh, serif' : 'PP Sans, Arial, sans-serif';
  const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset="1" stop-color="#1d2b53"/></linearGradient><linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f5b700"/><stop offset="1" stop-color="#ffd66b"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
  const candles = (x0: number, y0: number, w: number, h: number, n: number) => Array.from({ length: n }, (_, i) => { const up = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1][i % 10]; const bh = h * (0.18 + 0.5 * ((i * 37) % 11) / 11); const cy = y0 + h * 0.75 - i * (h * 0.5 / n) - bh / 2; const x = x0 + i * (w / n); return `<line x1="${x + w / n / 2 - 4}" y1="${cy - bh * 0.35}" x2="${x + w / n / 2 - 4}" y2="${cy + bh * 1.35}" stroke="${up ? '#2ec27e' : '#ff5d73'}" stroke-width="3"/><rect x="${x + 4}" y="${cy}" width="${w / n - 16}" height="${bh}" rx="3" fill="${up ? '#2ec27e' : '#ff5d73'}"/>`; }).join('');
  if (size === 'logo') { const caps = subject.match(/[A-Z]/g) || []; const initials = (caps.length >= 2 ? caps : (subject.match(/\b[A-Za-z]/g) || ['P'])).slice(0, 2).join('').toUpperCase(); return { title: `${subject} logo`, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${bg}<circle cx="${W / 2}" cy="${H * 0.42}" r="${W * 0.24}" fill="none" stroke="url(#gold)" stroke-width="${W * 0.025}"/><text x="${W / 2}" y="${H * 0.42 + W * 0.075}" text-anchor="middle" font-family="${font}" font-weight="700" font-size="${W * 0.2}" fill="url(#gold)">${esc(initials)}</text>${wrap(subject, 18, 2).map((l, i) => `<text x="${W / 2}" y="${H * 0.8 + i * W * 0.07}" text-anchor="middle" font-family="${font}" font-weight="700" font-size="${W * 0.06}" fill="#eef2fb" letter-spacing="2">${esc(l.toUpperCase())}</text>`).join('')}</svg>` }; }
  const tall = H > W; const fs = Math.round(Math.min(W, H) * (size === 'banner' ? 0.14 : size === 'thumbnail' ? 0.11 : 0.085)); const chars = Math.max(8, Math.floor((size === 'thumbnail' || size === 'banner' ? W * 0.58 : W * 0.84) / (fs * (rtl ? 0.42 : 0.56)))); const lines = wrap(subject, chars, size === 'banner' ? 2 : 3);
  const tx = size === 'thumbnail' || size === 'banner' ? W * 0.06 : W / 2; const anchor = size === 'thumbnail' || size === 'banner' ? (rtl ? 'end' : 'start') : 'middle'; const ax = anchor === 'end' ? W * 0.62 : tx; const lh = rtl ? 1.95 : 1.15; const ty = tall ? H * 0.34 : H * 0.5 - ((lines.length - 1) * fs * lh) / 2 + fs * 0.35;
  const chart = size === 'thumbnail' || size === 'banner' ? candles(W * 0.66, H * 0.12, W * 0.3, H * 0.8, 8) : candles(W * 0.1, tall ? H * 0.55 : H * 0.62, W * 0.8, tall ? H * 0.35 : H * 0.32, 10);
  return { title: subject, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${bg}<g opacity="${size === 'thumbnail' || size === 'banner' ? 1 : 0.35}">${chart}</g><rect x="${anchor === 'middle' ? W / 2 - W * 0.08 : W * 0.06}" y="${ty - fs * (rtl ? 1.9 : 1.45)}" width="${W * 0.16}" height="${Math.max(6, fs * 0.12)}" rx="3" fill="url(#gold)"/>${lines.map((l, i) => `<text x="${ax}" y="${ty + i * fs * lh}" text-anchor="${anchor}" font-family="${font}" font-weight="800" font-size="${fs}" fill="#ffffff"${rtl ? ' direction="rtl"' : ''}>${esc(l)}</text>`).join('')}</svg>` };
}

const IMG_SCHEMA: Schema = { type: 'object', required: ['title', 'svg'], properties: { title: { type: 'string', maxLength: 100 }, svg: { type: 'string' } } };
const IMG_SYSTEM = (w: number, h: number, kind: string) => `You are a senior graphic designer. Produce ONE finished ${kind} as a complete SVG with viewBox="0 0 ${w} ${h}".
Rules: no <script>, no event handlers, no <foreignObject>, no external images, fonts or links (use shapes, gradients, patterns, paths). Use font-family "PP Sans, Arial, sans-serif" (for Urdu/Arabic text "PP Nastaliq, serif" with direction="rtl"). Keep every text at least 5% away from every edge; no two texts may overlap; the smallest text must be at least ${Math.round(Math.min(w, h) * 0.025)}px. Strong hierarchy (one dominant headline), a coherent palette with high contrast, purposeful shapes, generous spacing. No copyrighted characters, brand logos or real people's likenesses. Output JSON {"title","svg"}.`;

export async function makeImage(request: string, o: { router?: ModelRouter | null; size?: SizeName; maxRepairs?: number; onStep?: (n: string, d: string) => void } = {}): Promise<ImageResult> {
  const say = o.onStep || (() => undefined); const req = request.trim().slice(0, 3000); if (req.length < 3) throw new Error('Describe the image.');
  const size: SizeName = o.size && SIZES[o.size] ? o.size : sizeFor(req); const [W, H] = SIZES[size]; let engine = ''; let title = ''; let raw = ''; let rounds = 0;
  const hasModel = !!o.router && o.router.candidates({ prompt: req }).length > 0;
  if (hasModel) { say('Design', `${size} ${W}×${H}`); try { const r = await o.router!.route({ prompt: req, system: IMG_SYSTEM(W, H, size), schema: IMG_SCHEMA, difficulty: 'hard' }); const j = r.json as any; raw = j.svg; title = j.title; engine = r.model; } catch (e: any) { engine = `built-in template (the AI model did not answer: ${String(e?.message || e).slice(0, 90)})`; } }
  if (!raw) { const t = templateSvg(req, size); raw = t.svg; title = t.title; engine = engine || 'built-in template (no AI model configured)'; say('Design', `built-in ${size} template`); }
  let { svg, removed } = sanitizeSvg(raw, W, H); let m = await renderSvg(svg, W, H); say('Render and measure', `${m.checks.filter((c) => c.ok).length}/${m.checks.length} checks passed`);
  while (hasModel && engine && !/template/.test(engine) && m.checks.some((c) => !c.ok) && rounds < (o.maxRepairs ?? 2)) {
    rounds++; const bad = m.checks.filter((c) => !c.ok).map((c) => `- ${c.name}: ${c.detail}`).join('\n'); say('Repair', `round ${rounds}`);
    try { const r = await o.router!.route({ prompt: `REQUEST: ${req}\n\nYour SVG failed these measurements after rendering at ${W}×${H}:\n${bad}\n\nCURRENT SVG:\n${svg.slice(0, 60_000)}\n\nFix the layout and return the complete corrected SVG in the same JSON shape.`, system: IMG_SYSTEM(W, H, size), schema: IMG_SCHEMA, difficulty: 'hard' }); const s2 = sanitizeSvg((r.json as any).svg, W, H); const m2 = await renderSvg(s2.svg, W, H); if (m2.checks.filter((c) => c.ok).length >= m.checks.filter((c) => c.ok).length) { svg = s2.svg; removed = s2.removed; m = m2; engine = r.model; } say('Render and measure', `${m.checks.filter((c) => c.ok).length}/${m.checks.length} checks passed`); } catch { break; }
  }
  return { title: String(title || req).slice(0, 100), size, width: W, height: H, svg, png: m.png, engine, checks: m.checks, rounds, removed };
}
