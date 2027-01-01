/**
 * THE WORKBENCH. Runs a program that Prime has written in a closed frame of this page (no access to the site, no network) and does for it what
 * it may not do itself: fetch a font, a voice or a picture, write GIF, MP4, PDF and ZIP files. Every file is opened and checked before it counts.
 */
import kit from './kit.js?raw';
import { after, every } from '../../components/agent/steadyTimer';
import { GifMaker } from './gif';
import { pause, VideoMaker } from './mp4';
import { hear, writeWav } from './wav';
import { checkFile, extOf, TYPES, type FileCheck, type MadeFile } from './check';
import { takePicture } from './pictures';

export interface Outcome { files: MadeFile[]; checks: FileCheck[]; problems: string[]; /** Small pictures of the result, for a look at the whole. */ look: ArrayBuffer[]; /** The first of them shows four moments of a film side by side. */ moments: boolean; /** A signed picture of the public service is in it. */ signed: boolean; ms: number }
export interface BenchOptions { place: HTMLElement; note?: (t: string) => void; signal?: AbortSignal; /** Longest time without a sign of life. */ quiet?: number; maxPictures?: number; /** Pictures and voices of the versions before: a corrected program gets them again at once. */ kept?: Map<string, { data: ArrayBuffer; mime: string; signed?: boolean }> }
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
export const benchPage = () => `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${THREE}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src data: blob:; worker-src blob:; form-action 'none'"><script type="importmap">{"imports":{"three":"${THREE}build/three.module.js","three/addons/":"${THREE}examples/jsm/"}}</script><style>html{background:#0d1326}html,body{margin:0;height:100%;overflow:hidden;display:grid;place-items:center}</style></head><body><script>${kit.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;

/** Free fonts of the Google library. Only the parts for Latin, Urdu/Arabic and Hindi are fetched. */
const fonts = new Map<string, Promise<{ data: ArrayBuffer; range: string }[]>>();
function fontFiles(family: string, weight: number) {
  const name = family.trim(); if (!/^[A-Za-z0-9 ]{2,40}$/.test(name)) return Promise.resolve([]); const w = Math.max(100, Math.min(900, Math.round(weight / 100) * 100)); const k = `${name}:${w}`; const had = fonts.get(k); if (had) return had;
  const p = (async () => {
    const css = async (q: string) => { const r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}${q}&display=swap`, { signal: AbortSignal.timeout(12_000), credentials: 'omit' }).catch(() => null); return r?.ok ? r.text() : ''; };
    const text = (await css(`:wght@${w}`)) || (await css('')); const faces = [...text.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g)].filter((m) => /^(?:latin|latin-ext|arabic|devanagari)$/.test(m[1])).map((m) => ({ url: /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(m[2])?.[1], range: /unicode-range:\s*([^;]+)/.exec(m[2])?.[1] ?? '' })).filter((x): x is { url: string; range: string } => !!x.url);
    return Promise.all(faces.slice(0, 4).map(async (f) => ({ data: await fetch(f.url, { signal: AbortSignal.timeout(20_000), credentials: 'omit' }).then((r) => r.arrayBuffer()), range: f.range })));
  })().catch(() => { fonts.delete(k); return []; }); fonts.set(k, p); return p;
}
export const speechParts = (t: string, max = 850) => { const out: string[] = []; let cur = ''; for (const s of t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?۔؟…])\s+/)) for (const w of s.length > max ? s.match(new RegExp(`.{1,${max}}(?:\\s|$)`, 'g')) ?? [s] : [s]) { if (cur && cur.length + w.length + 1 > max) { out.push(cur); cur = ''; } cur = cur ? `${cur} ${w.trim()}` : w.trim(); } if (cur) out.push(cur); return out; };
async function speech(text: string, lang: string, voice: string): Promise<Uint8Array> {
  const parts = speechParts(text); if (!parts.length) throw new Error('There is no text to speak.'); if (parts.length > 24) throw new Error('This text is too long to speak in one go (about 20 minutes at most).'); const out: Uint8Array[] = [];
  for (const p of parts) { const r = await fetch('/api/agent/tts', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: p, lang, voice }), signal: AbortSignal.timeout(45_000) }).catch(() => null); if (!r?.ok) throw new Error('The voice service is not available right now. Try again in a minute.'); out.push(new Uint8Array(await r.arrayBuffer())); }
  const all = new Uint8Array(out.reduce((s, b) => s + b.length, 0)); let at = 0; for (const b of out) { all.set(b, at); at += b.length; } return all;
}

export function runProgram(code: string, o: BenchOptions): Promise<Outcome> {
  const began = Date.now(); const files: MadeFile[] = [], checks: FileCheck[] = []; let pictures = 0, spoken = 0, signed = false; const work = new Map<number, { gif?: GifMaker; video?: VideoMaker }>(); let keys = 0; const note = o.note ?? (() => undefined);
  const keep = async (name: string, data: Uint8Array) => { const type = TYPES[extOf(name)] ?? ''; const f: MadeFile = { name, data, type }; const c = await checkFile(f); const had = files.findIndex((x) => x.name === name); if (had >= 0) { files.splice(had, 1); checks.splice(checks.findIndex((x) => x.name.startsWith(`${name} is `)), 1); } if (files.length >= 60) throw new Error('Too many files. Put them into one ZIP.'); files.push(f); checks.push(c); };
  return new Promise((done) => {
    const frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.title = 'The work as it is being made'; frame.className = 'h-full w-full border-0'; let over = false, busy = 0, seen = Date.now();
    const finish = (r: Partial<Outcome> & { problems: string[] }) => { if (over) return; over = true; stop(); limit(); window.removeEventListener('message', on); for (const w of work.values()) w.video?.stop(); frame.remove(); done({ files, look: [], moments: false, signed, ms: Date.now() - began, ...r, checks: [...(r.checks ?? []), ...checks], problems: [...new Set([...r.problems, ...checks.filter((c) => !c.ok).map((c) => `${c.name.replace(/ is a real .*/, '')}: ${c.detail}`)])] }); };
    /** Nothing heard for a while, and nothing under way out here: the program hangs. */
    const stop = every(3000, () => { if (!frame.isConnected) finish({ problems: ['The work was interrupted because its place on the page was closed. Start it again.'] }); else if (!busy && Date.now() - seen > (o.quiet ?? 60_000)) finish({ problems: ['The program did not answer any more. It is too slow or never ends; do less work per step.'] }); }); const limit = after(20 * 60_000, () => finish({ problems: ['It took longer than 20 minutes.'] }));
    o.signal?.addEventListener('abort', () => finish({ problems: ['stopped'] }), { once: true });
    const jobs: Record<string, (d: any) => Promise<[unknown, Transferable[]?] | void>> = {
      font: async (d) => { const f = await fontFiles(d.family, d.weight); const faces = f.map((x) => ({ data: x.data.slice(0), range: x.range })); return [{ faces }, faces.map((x) => x.data)]; },
      picture: async (d) => { const k = `${d.prompt}|${d.w}|${d.h}`, had = o.kept?.get(k); if (had) { signed ||= !!had.signed; const data = had.data.slice(0); return [{ data, mime: had.mime }, [data]]; } if (++pictures > (o.maxPictures ?? 6)) throw new Error(`At most ${o.maxPictures ?? 6} pictures in one creation. Use the ones you have again.`); const p = await takePicture(String(d.prompt), d.w, d.h, { note, signal: o.signal }); if (p.from === 'public') signed = true; o.kept?.set(k, { data: p.data.slice(0), mime: p.mime, signed: p.from === 'public' }); return [{ data: p.data, mime: p.mime }, [p.data]]; },
      qr: async (d) => { if (!d.text || d.text.length > 1800) throw new Error('A QR code needs between 1 and 1,800 characters.'); const { default: Q } = await import('qrcode'); const q = (Q as any).create(d.text, { errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(d.level) ? d.level : 'M' }); return [{ size: q.modules.size, bits: Uint8Array.from(q.modules.data, (x: number) => (x ? 1 : 0)) }]; },
      speak: async (d) => { spoken += String(d.text).length; if (spoken > 24_000) throw new Error('This is too much speech for one creation.'); const k = `${d.voice}|${d.lang}|${d.text}`, had = o.kept?.get(k); if (!had) note('Recording the voice'); const b = had ? new Uint8Array(had.data.slice(0)) : await speech(String(d.text), String(d.lang), String(d.voice)); if (!had) o.kept?.set(k, { data: b.slice().buffer, mime: 'audio/mpeg' }); if (d.name) { await keep(d.name, b); return [true]; } const a = b.buffer as ArrayBuffer; return [{ data: a }, [a]]; },
      gif: async (d) => { work.set(++keys, { gif: new GifMaker(d.w, d.h, d.fps) }); return [keys]; }, gifFrame: async (d) => { work.get(d.key)!.gif!.add(new Uint8ClampedArray(d.data)); return [true]; }, gifEnd: async (d) => { note('Writing the GIF'); const g = work.get(d.key)!.gif!; work.delete(d.key); await keep(d.name, await g.finish(pause)); return [true]; },
      video: async (d) => { const v = await VideoMaker.open(d.w, d.h, d.fps); work.set(++keys, { video: v }); return [keys]; }, videoFrame: async (d) => { try { await work.get(d.key)!.video!.add(d.bitmap, d.i); } finally { d.bitmap.close(); } return [true]; }, videoEnd: async (d) => { note('Writing the video'); const v = work.get(d.key)!.video!; work.delete(d.key); await keep(d.name, await v.finish(d.sound)); return [true]; },
      wav: async (d) => { const h = hear(d.channels, d.rate); await keep(d.name, writeWav(d.channels, d.rate)); return [{ silent: h.heard < 0.12 }]; },
      file: async (d) => { await keep(d.name, new Uint8Array(d.data)); return [true]; },
      pdf: async (d) => { const { jsPDF } = await import('jspdf'); const mm: Record<string, [number, number]> = { a4: [210, 297], a3: [297, 420], a5: [148, 210], letter: [215.9, 279.4] }; const base = Array.isArray(d.size) ? d.size.map(Number) : mm[String(d.size).toLowerCase()] ?? mm.a4; let doc: InstanceType<typeof jsPDF> | null = null;
        for (const p of d.pages) { const wide = !Array.isArray(d.size) && p.w > p.h; const [w, h] = wide ? [base[1], base[0]] : base; const way = w > h ? 'landscape' : 'portrait'; if (doc) doc.addPage([w, h], way); else doc = new jsPDF({ unit: 'mm', format: [w, h], orientation: way, compress: true }); const k = Math.min(w / p.w, h / p.h); doc.addImage(new Uint8Array(p.data), 'JPEG', (w - p.w * k) / 2, (h - p.h * k) / 2, p.w * k, p.h * k); } if (!doc) throw new Error('The PDF has no pages.'); await keep(d.name, new Uint8Array(doc.output('arraybuffer'))); return [true]; },
      zip: async (d) => { const { default: Zip } = await import('jszip'); const z = new Zip(); const list = [...d.files].sort((a: any, b: any) => Number(b.path === 'mimetype') - Number(a.path === 'mimetype')); for (const f of list) { if (/(^\/|\.\.)/.test(f.path)) throw new Error('A path in the ZIP is not allowed.'); z.file(f.path, f.data, f.path === 'mimetype' ? { compression: 'STORE' } : undefined); } await keep(d.name, await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })); return [true]; },
    };
    const on = async (e: MessageEvent) => {
      const d = e.data; if (e.source !== frame.contentWindow || d?.maker !== 1 || over) return; seen = Date.now();
      if (d.type === 'ready') return frame.contentWindow!.postMessage({ maker: 1, type: 'run', code }, '*'); if (d.type === 'note') return note(String(d.text).slice(0, 120));
      if (d.type === 'end') return finish({ look: d.look, moments: d.moments === true, checks: d.checks, problems: d.problems }); const job = Object.prototype.hasOwnProperty.call(jobs, d.type) ? jobs[d.type] : null; if (!job) return; busy++;
      try { const r = await job(d); frame.contentWindow?.postMessage({ maker: 1, answer: d.id, value: r?.[0] }, '*', r?.[1] ?? []); } catch (x) { frame.contentWindow?.postMessage({ maker: 1, answer: d.id, error: String((x as Error)?.message || x).slice(0, 300) }, '*'); } finally { busy--; seen = Date.now(); }
    };
    window.addEventListener('message', on); frame.srcdoc = benchPage(); o.place.replaceChildren(frame);
  });
}
