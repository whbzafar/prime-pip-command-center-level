/**
 * Photo-quality pictures. First the owner's own free picture service (when it is connected on the Models page), then a public one that
 * needs no account: it allows one picture about every 45 seconds and signs its pictures in a corner. The person's browser asks it directly.
 */
import { after } from '../../components/agent/steadyTimer';

export interface Picture { data: ArrayBuffer; mime: string; from: 'own' | 'public' }
const wait = (ms: number, off?: AbortSignal) => new Promise<void>((ok, no) => { const stop = after(ms, ok); off?.addEventListener('abort', () => { stop(); no(new Error('stopped')); }, { once: true }); });
/** Things no picture is made of here. */
const NEVER = /\b(?:nude|naked|topless|nsfw|porn\w*|erotic\w*|hentai|lingerie|sex(?:y|ual)?|gore|beheading|dead bod(?:y|ies)|suicide|self[- ]harm)\b/i;
export const pictureProblem = (p: string) => (NEVER.test(p) ? 'Prime does not make pictures of this kind.' : '');

/** "Comic" makes the picture services paint a whole page of little pictures. One scene is wanted, so that is what is asked for. */
export function oneScene(p: string): string {
  if (!/\b(?:comics?|manga|graphic novel|panels?|story ?board|collage|split[- ]?screen)\b/i.test(p)) return p;
  const t = p.replace(/\b(?:comics?|manga|graphic novel)(?:[- ]?(?:books?|strips?|pages?|panels?|art|style|illustration|drawing))*\b/gi, 'detailed ink and colour illustration').replace(/\b(?:story ?board|collage|split[- ]?screen)\b/gi, 'scene').replace(/\bpanels?\b/gi, 'scene').replace(/\b(detailed ink and colour illustration)(?:,? (?:of )?(?:a )?\1)+/gi, '$1'); return `${t.replace(/[\s.]+$/, '')}. One single scene seen by one camera, a full undivided picture, no frames, no speech bubbles, no words.`;
}

let nextAt = 0; let line: Promise<unknown> = Promise.resolve();
export const PUBLIC_PAUSE = 46_000;
export interface PictureTools { fetch?: typeof fetch; note?: (t: string) => void; signal?: AbortSignal; wait?: typeof wait; now?: () => number }
export function takePicture(prompt: string, w: number, h: number, o: PictureTools = {}): Promise<Picture> { const bad = pictureProblem(prompt); if (bad) return Promise.reject(new Error(bad)); const run = () => make(oneScene(prompt), w, h, o); const p = line.then(run, run); line = p.catch(() => undefined); return p; }

async function make(prompt: string, w: number, h: number, o: PictureTools): Promise<Picture> {
  const get = o.fetch ?? fetch, rest = o.wait ?? wait, now = o.now ?? Date.now, note = o.note ?? (() => undefined); const until = (ms: number) => AbortSignal.any([AbortSignal.timeout(ms), ...(o.signal ? [o.signal] : [])]);
  try { const r = await get('/api/agent/core/create/picture', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, w, h }), signal: until(70_000) }); if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) return { data: await r.arrayBuffer(), mime: r.headers.get('content-type')!, from: 'own' }; } catch (e) { if (o.signal?.aborted) throw e; }
  const k = Math.min(1, 1344 / Math.max(w, h)), W = Math.round((w * k) / 8) * 8, H = Math.round((h * k) / 8) * 8; const seed = Math.floor(Math.random() * 1e9); let why = '';
  for (let turn = 0; turn < 4; turn++) {
    const left = nextAt - now(); if (left > 0) { note(`The free picture service allows one picture at a time. The next one starts in ${Math.ceil(left / 1000)} seconds.`); await rest(left, o.signal); }
    nextAt = now() + PUBLIC_PAUSE; note('Painting the picture');
    try {
      const r = await get(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.replace(/[\r\n]+/g, ' ').slice(0, 900))}?width=${W}&height=${H}&seed=${seed}&safe=true`, { signal: until(90_000), credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) { const data = await r.arrayBuffer(); if (data.byteLength > 2000) return { data, mime: r.headers.get('content-type')!.split(';')[0], from: 'public' }; why = 'it sent an empty picture'; }
      else { why = `it answered ${r.status}`; const s = Number(r.headers.get('retry-after')); if (r.status === 402 || r.status === 429) nextAt = now() + Math.min(120, Number.isFinite(s) && s > 0 ? s + 1 : 46) * 1000; else if (r.status >= 500) nextAt = now() + 8_000; else break; }
    } catch (e) { if (o.signal?.aborted) throw e; why = 'it did not answer'; nextAt = now() + 5_000; }
  }
  throw new Error(`The picture service is not available right now (${why}). Try again in a few minutes.`);
}
export const forgetPause = () => { nextAt = 0; };
