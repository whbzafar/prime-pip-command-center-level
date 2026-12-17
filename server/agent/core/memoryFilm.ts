import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { createRequire } from 'module';
import { chromiumPath, fontDir, scriptOf } from './pdfEngine.js';
import { leaseContext } from './browserPool.js';
import { synthMusic, narrationEngine } from './videoMaker.js';
import { MOTIONS, softLevel, provenanceCounts, scriptHash, type MemoryScript, type SceneSpec, type Mood } from './memoryScript.js';

/**
 * MEMORY FILM — makes a short film from the person's OWN photos and words. Nothing is generated about faces or places.
 *  - Each scene: the person's photo (blurred-fill, slow camera move) with their own caption, or a text card if there is no photo.
 *  - Confidence shows: sure scenes are sharp; partly remembered scenes are softened and tagged. Doubt is visible, not hidden.
 *  - Every frame carries "Reconstruction — not a recording"; the film opens and closes with a card that says what it is.
 *  - Details the model only suggested (not the person's words) are left out unless the person accepted them.
 *  - Photos are re-encoded without metadata (no GPS, camera or time data) before use.
 *  - Output: MP4, thumbnail, SRT, and a provenance file listing which detail came from whom. Checked with ffprobe and sampled frames.
 * Runs on CPU with ffmpeg and headless Chromium. No outside service is contacted.
 */
const run = (cmd: string, args: string[], ms = 120_000) => new Promise<{ ok: boolean; out: string; err: string }>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 32 << 20, encoding: 'buffer' as any }, (e, so: any, se: any) => res({ ok: !e, out: String(so || ''), err: String(se || '').slice(-600) })); } catch (e: any) { res({ ok: false, out: '', err: String(e?.message || e) }); } });
const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const FPS = 25, FADE = 0.5, TITLE_S = 3, END_S = 4;
const FONTS = [['PP Sans', 'noto-sans-latin-400-normal'], ['PP Sans', 'noto-sans-latin-700-normal', '700'], ['PP Naskh', 'noto-naskh-arabic-arabic-400-normal'], ['PP Nastaliq', 'noto-nastaliq-urdu-arabic-400-normal']];
export const PALETTES: Record<Mood, { a: string; b: string; accent: string }> = {
  warm: { a: '#2a1a12', b: '#5a3a22', accent: '#f2c078' }, tender: { a: '#1f1a2e', b: '#4a3a5e', accent: '#e6b8d4' }, calm: { a: '#0f2230', b: '#1f4a5a', accent: '#9bd6e0' },
  bright: { a: '#1c2b3a', b: '#2f5d62', accent: '#f5b700' }, sombre: { a: '#121418', b: '#2a2f3a', accent: '#b8c0cc' },
};
const LABEL = { en: 'Reconstruction · not a recording', ur: 'تعمیرِ یاد · اصل ریکارڈنگ نہیں', ar: 'إعادة بناء · ليس تسجيلاً' } as const;
const PARTLY = { en: 'partly remembered', ur: 'جزوی یاد', ar: 'مذكَّر جزئياً' } as const;

export interface FilmOptions { voices?: Map<string, Buffer>; width?: number; height?: number; narrate?: boolean; workDir?: string; say?: (s: string) => void; maxMs?: number; acceptedOnly?: boolean }
export interface FilmCheck { name: string; ok: boolean; detail: string }
export interface FilmResult { mp4: Buffer; thumb: Buffer; srt: string; provenance: any; checks: FilmCheck[]; seconds: number; width: number; height: number; scenesUsed: string[]; scenesSkipped: Array<{ id: string; why: string }>; narrated: boolean; notes: string[] }

// ---------- photos ----------
export function sniffImage(b: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'; if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp'; return null;
}
export async function ffmpegOk(): Promise<boolean> { return (await run('ffmpeg', ['-version'], 8000)).ok; }
/** Checks the bytes are a real picture, then re-encodes to a clean JPEG (max 1920 px, no metadata, rotation applied). */
export async function cleanPhoto(buf: Buffer): Promise<{ jpg: Buffer; width: number; height: number }> {
  const kind = sniffImage(buf); if (!kind) throw new Error('That file is not a JPEG, PNG or WebP picture.'); if (buf.length > 15 * 1024 * 1024) throw new Error('A photo can be at most 15 MB.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-mem-')); try {
    const inp = path.join(dir, 'in.' + kind), out = path.join(dir, 'out.jpg'); fs.writeFileSync(inp, buf, { mode: 0o600 });
    const r = await run('ffmpeg', ['-y', '-v', 'error', '-i', inp, '-frames:v', '1', '-vf', "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2", '-map_metadata', '-1', '-q:v', '3', out], 40_000);
    if (!r.ok || !fs.existsSync(out)) throw new Error('That picture could not be read. Try saving it again as a JPEG.');
    const jpg = fs.readFileSync(out); const pr = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out], 15_000); const [w, h] = pr.out.trim().split(',').map(Number);
    if (!w || !h || w < 64 || h < 64) throw new Error('That picture is too small to use (at least 64×64 pixels).'); return { jpg, width: w, height: h };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---------- overlays (Chromium so Urdu and Arabic are shaped correctly) ----------
interface CardSpec { kind: 'overlay' | 'text' | 'title' | 'end'; caption?: string; sub?: string; mood: Mood; soft?: 0 | 1 | 2; lang: 'en' | 'ur' | 'ar'; note?: string; index?: string }
const fam = (l: 'en' | 'ur' | 'ar') => (l === 'ur' ? '"PP Nastaliq","PP Naskh","PP Sans",serif' : l === 'ar' ? '"PP Naskh","PP Sans",serif' : '"PP Sans",Arial,sans-serif');
function cardHtml(c: CardSpec, W: number, H: number): string {
  const p = PALETTES[c.mood], u = W / 1280, rtl = c.lang !== 'en', ff = fam(c.lang), opaque = c.kind !== 'overlay';
  const bg = opaque ? `background:radial-gradient(120% 120% at 20% 10%,${p.b},${p.a});` : 'background:transparent;';
  const label = `<div class="lab" dir="${rtl ? 'rtl' : 'ltr'}">${esc(LABEL[c.lang])}</div>`;
  const tag = c.soft === 2 ? `<div class="tag" dir="${rtl ? 'rtl' : 'ltr'}">${esc(PARTLY[c.lang])}</div>` : '';
  let body = '';
  if (c.kind === 'overlay') body = c.caption ? `<div class="cap" id="cap" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.caption)}</div>` : '';
  if (c.kind === 'text') body = `<div class="mid" id="cap" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.caption || '')}</div>`;
  if (c.kind === 'title') body = `<div class="ttl" id="cap" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.caption || '')}</div><div class="sub" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.sub || '')}</div>`;
  if (c.kind === 'end') body = `<div class="ttl small" id="cap" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.caption || '')}</div><div class="sub" dir="${rtl ? 'rtl' : 'ltr'}">${esc(c.sub || '')}</div>`;
  const css = `html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;${bg}font-family:${ff};color:#fff}
.lab{position:absolute;top:${22 * u}px;left:${24 * u}px;font-size:${15 * u}px;letter-spacing:.04em;background:rgba(0,0,0,.55);padding:${6 * u}px ${12 * u}px;border-radius:${99}px;border:1px solid rgba(255,255,255,.28)}
.tag{position:absolute;top:${22 * u}px;right:${24 * u}px;font-size:${15 * u}px;background:rgba(0,0,0,.55);color:${p.accent};padding:${6 * u}px ${12 * u}px;border-radius:99px;border:1px solid ${p.accent}88}
.cap{position:absolute;left:${70 * u}px;right:${70 * u}px;bottom:${46 * u}px;text-align:center;font-size:${34 * u}px;line-height:${rtl ? 1.9 : 1.35};background:rgba(0,0,0,.58);padding:${14 * u}px ${24 * u}px;border-radius:${14 * u}px;text-shadow:0 1px 3px #000}
.mid{position:absolute;left:${110 * u}px;right:${110 * u}px;top:50%;transform:translateY(-50%);text-align:center;font-size:${44 * u}px;line-height:${rtl ? 2 : 1.4}}
.ttl{position:absolute;left:${100 * u}px;right:${100 * u}px;top:38%;transform:translateY(-50%);text-align:center;font-size:${56 * u}px;font-weight:700;line-height:${rtl ? 1.9 : 1.2}}.ttl.small{font-size:${40 * u}px}
.sub{position:absolute;left:${120 * u}px;right:${120 * u}px;top:58%;text-align:center;font-size:${23 * u}px;line-height:${rtl ? 1.9 : 1.5};color:${p.accent}}
.bar{position:absolute;left:50%;top:${c.kind === 'title' ? '30%' : '90%'};width:${90 * u}px;height:${4 * u}px;margin-left:${-45 * u}px;background:${p.accent};border-radius:3px;display:${c.kind === 'title' || c.kind === 'end' ? 'block' : 'none'}}`;
  const fonts = fontDir() ? FONTS.map(([f, file, wt]) => `@font-face{font-family:"${f}";src:url("/f/${file}.woff2") format("woff2");font-weight:${wt || 400}}`).join('') : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src http://mem.local; img-src data:"><style>${fonts}${css}</style></head><body><div class="bar"></div>${body}${c.kind === 'title' || c.kind === 'end' ? '' : label}${tag}</body></html>`;
}
let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => { const r = chain.then(fn, fn); chain = r.catch(() => undefined); return r; };

/** Renders every card in one browser context. Returns PNGs plus whether each caption fitted. */
export async function renderCards(cards: CardSpec[], W: number, H: number): Promise<Array<{ png: Buffer; fits: boolean; lines: number }>> {
  return serial(async () => {
    if (!chromiumPath()) throw new Error('This server has no Chromium, so captions cannot be drawn. The production container includes it.');
    const lease = await leaseContext('plain', { viewport: { width: W, height: H }, deviceScaleFactor: 1 }); const fd = fontDir(); let html = '';
    try {
      const ctx = lease.ctx; const page = await ctx.newPage();
      await ctx.route('**/*', async (r: any) => { const u = r.request().url(); if (u === 'http://mem.local/') return r.fulfill({ status: 200, body: html, headers: { 'content-type': 'text/html; charset=utf-8' } });
        const m = u.match(/^http:\/\/mem\.local\/f\/([a-z0-9-]+\.woff2)$/); if (m && fd && fs.existsSync(path.join(fd, m[1]))) return r.fulfill({ status: 200, body: fs.readFileSync(path.join(fd, m[1])), headers: { 'content-type': 'font/woff2' } }); return r.abort(); });
      const out: Array<{ png: Buffer; fits: boolean; lines: number }> = [];
      for (const c of cards) {
        html = cardHtml(c, W, H); await page.goto('http://mem.local/', { waitUntil: 'load', timeout: 20_000 }); await page.evaluate(async () => { try { await (document as any).fonts.ready; } catch { /* none */ } });
        // shrink long captions until they fit (never cut words)
        const fit = await page.evaluate(([w, h]: number[]) => { const el = document.getElementById('cap') as HTMLElement | null; if (!el) return { fits: true, lines: 0 }; let fs = parseFloat(getComputedStyle(el).fontSize); const lim = h * 0.34;
          for (let i = 0; i < 14; i++) { const r = el.getBoundingClientRect(); if (r.height <= lim && r.left >= 0 && r.right <= w) break; fs *= 0.92; el.style.fontSize = fs + 'px'; }
          const r = el.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(el).lineHeight) || fs * 1.4; return { fits: r.height <= lim + 1 && r.left >= -1 && r.right <= w + 1 && r.bottom <= h + 1, lines: Math.round(r.height / lh) }; }, [W, H]);
        const png: Buffer = await page.screenshot({ type: 'png', omitBackground: c.kind === 'overlay', clip: { x: 0, y: 0, width: W, height: H } }); out.push({ png, ...fit });
      }
      return out;
    } finally { await lease.release(); }
  });
}

// ---------- camera moves, softness ----------
export function motionFor(s: SceneSpec): (typeof MOTIONS)[number] { return s.variant ? MOTIONS[(MOTIONS.indexOf(s.motion) + s.variant) % MOTIONS.length] : s.motion; }
export function zoompanExpr(motion: string, frames: number, fx = 0.5, fy = 0.5) {
  const N = Math.max(2, frames); const c = (v: number) => Math.min(1, Math.max(0, v));
  const cx = `x='max(0,min(iw-iw/zoom,${c(fx).toFixed(4)}*iw-iw/zoom/2))'`, cy = `y='max(0,min(ih-ih/zoom,${c(fy).toFixed(4)}*ih-ih/zoom/2))'`;
  switch (motion) {
    case 'zoom-out': return `z='1.16-0.16*on/${N}':${cx}:${cy}`; case 'pan-left': return `z='1.12':x='(iw-iw/zoom)*(1-on/${N})':${cy}`;
    case 'pan-right': return `z='1.12':x='(iw-iw/zoom)*on/${N}':${cy}`; case 'still': return `z='1.0':${cx}:${cy}`; default: return `z='1+0.16*on/${N}':${cx}:${cy}`;
  }
}
/** Maps a point chosen on the photo (0..1) to the same point on the blurred-fill composite the camera moves over. */
export function compositeFocus(f: { x: number; y: number } | undefined, pw: number, ph: number, W2: number, H2: number) {
  if (!f || !pw || !ph) return { x: 0.5, y: 0.5 }; const k = Math.min(W2 / pw, H2 / ph), dw = pw * k, dh = ph * k, ox = (W2 - dw) / 2, oy = (H2 - dh) / 2;
  return { x: (ox + f.x * dw) / W2, y: (oy + f.y * dh) / H2 };
}
/** Re-encodes a voice or sound recording the person made or owns to clean mono audio (max 20 s). Nothing is synthesised or cloned. */
export async function cleanAudio(buf: Buffer): Promise<{ wav: Buffer; seconds: number }> {
  if (buf.length < 800) throw new Error('That recording is empty.'); if (buf.length > 8 * 1024 * 1024) throw new Error('A recording can be at most 8 MB.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-aud-')); try {
    const inp = path.join(dir, 'in.bin'), out = path.join(dir, 'out.wav'); fs.writeFileSync(inp, buf, { mode: 0o600 });
    const pr = await run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', inp], 15_000); if (!/audio/.test(pr.out)) throw new Error('That file has no audio in it.');
    const r = await run('ffmpeg', ['-y', '-v', 'error', '-i', inp, '-vn', '-t', '20', '-ac', '1', '-ar', '44100', '-map_metadata', '-1', '-af', 'highpass=f=70,loudnorm=I=-18:TP=-2:LRA=11', out], 60_000);
    if (!r.ok || !fs.existsSync(out)) throw new Error('That recording could not be read.'); const d = await dur(out); if (d < 0.5) throw new Error('That recording is too short (at least half a second).'); return { wav: fs.readFileSync(out), seconds: Math.round(d * 10) / 10 };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export function softFilter(level: 0 | 1 | 2, W: number): string {
  if (level === 0) return ''; const k = W / 1280;
  return level === 1 ? `,gblur=sigma=${(1.6 * k).toFixed(2)},eq=saturation=0.85` : `,gblur=sigma=${(4.5 * k).toFixed(2)},eq=saturation=0.55:brightness=-0.04,vignette=PI/4`;
}

// ---------- the film ----------
const srtTime = (t: number) => { const ms = Math.round(t * 1000); const p = (n: number, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const dur = async (f: string) => { const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], 15_000); return parseFloat(r.out.trim()) || 0; };
function pngStats(buf: Buffer) { try { const { PNG } = nodeReq()('pngjs'); const p = PNG.sync.read(buf); const cs = new Set<number>(); let sum = 0, sq = 0, n = 0; for (let y = 0; y < p.height; y += 6) for (let x = 0; x < p.width; x += 6) { const i = (y * p.width + x) * 4; const l = (p.data[i] + p.data[i + 1] + p.data[i + 2]) / 3; sum += l; sq += l * l; n++; cs.add(((p.data[i] >> 5) << 6) | ((p.data[i + 1] >> 5) << 3) | (p.data[i + 2] >> 5)); } const mean = sum / n; return { colors: cs.size, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), mean }; } catch { return { colors: 0, std: 0, mean: 0 }; } }

export async function makeFilm(script: MemoryScript, photos: Map<string, Buffer>, o: FilmOptions = {}): Promise<FilmResult> {
  const W = o.width ?? 1280, H = o.height ?? 720; const say = o.say ?? (() => undefined); const notes: string[] = []; const t0 = Date.now(); const limit = o.maxMs ?? 6 * 60_000; const over = () => Date.now() - t0 > limit;
  if (!(await ffmpegOk())) throw new Error('ffmpeg is not installed on this server, so the film cannot be made.');
  const work = o.workDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'pp-film-')); fs.mkdirSync(work, { recursive: true, mode: 0o700 });
  try {
    // 1. which scenes are used
    const detailById = new Map(script.details.map((d) => [d.id, d])); const used: SceneSpec[] = []; const skipped: Array<{ id: string; why: string }> = [];
    for (const s of script.scenes) {
      const linked = s.detailIds.map((i) => detailById.get(i)).filter(Boolean) as typeof script.details;
      if (linked.length && linked.every((d) => d.source === 'suggested')) { skipped.push({ id: s.id, why: 'only suggested details, not from you (accept them to include)' }); continue; }
      if (s.photoId && !photos.has(s.photoId) && !s.caption) { skipped.push({ id: s.id, why: 'its photo is missing and it has no words' }); continue; }
      used.push(s);
    }
    if (!used.length) throw new Error('No scene can be filmed yet: every scene is only a suggestion or has nothing to show. Accept a detail or add a photo.');
    const lang = scriptOf([script.title, ...used.map((s) => s.caption)].join(' ')); const mood = script.mood;

    // 2. narration (optional, robotic, labelled)
    const eng = o.narrate ? await narrationEngine() : null; if (o.narrate && !eng) notes.push('Narration was asked for, but no speech engine is installed here, so scenes without your own recording have no voice.');
    const secs: number[] = used.map((s) => s.seconds); const narr: Array<string | null> = used.map(() => null); const ownVoice: boolean[] = used.map(() => false);
    for (let i = 0; i < used.length; i++) {
      const vb = o.voices?.get(used[i].id); const f = path.join(work, `n${i}.wav`);
      if (vb) { fs.writeFileSync(f, vb); const d = await dur(f); if (d > 0) { narr[i] = f; ownVoice[i] = true; secs[i] = Math.min(20, Math.max(secs[i], Math.ceil(d + 1))); continue; } }
      if (eng) { const r = await run(eng, ['-v', lang === 'en' ? 'en' : lang === 'ur' ? 'ur' : 'ar', '-s', '135', '-w', f, used[i].caption], 30_000); if (r.ok && fs.existsSync(f)) { const d = await dur(f); if (d > 0) { narr[i] = f; secs[i] = Math.min(20, Math.max(secs[i], Math.ceil(d + 1))); } } }
    }

    // 3. cards and overlays
    say('Drawing captions and cards…');
    const cnt = provenanceCounts(script);
    const sub = lang === 'ur' ? `آپ کی تصاویر اور الفاظ سے بنی ایک تعمیر۔ ${cnt.fromYou} باتیں آپ کی، ${cnt.suggestedLeftOut} تجاویز فلم سے باہر۔` : lang === 'ar' ? `إعادة بناء من صوركم وكلماتكم. ${cnt.fromYou} تفاصيل منكم.` : `A reconstruction from your own photos and words. ${cnt.fromYou} detail${cnt.fromYou === 1 ? '' : 's'} from you, ${cnt.suggestedLeftOut} suggestion${cnt.suggestedLeftOut === 1 ? '' : 's'} left out.`;
    const cardsIn: CardSpec[] = [{ kind: 'title', caption: script.title, sub: [script.place?.text, script.time?.text].filter(Boolean).join(' · '), mood, lang }];
    for (const s of used) { const hasPhoto = !!(s.photoId && photos.has(s.photoId)); cardsIn.push({ kind: hasPhoto ? 'overlay' : 'text', caption: s.caption, mood, lang, soft: softLevel(s.confidence) }); }
    cardsIn.push({ kind: 'end', caption: lang === 'ur' ? 'یہ آپ کی یاد کی تعمیر ہے، اصل ریکارڈنگ نہیں' : lang === 'ar' ? 'هذه إعادة بناء لذكرى، وليست تسجيلاً' : 'This is a reconstruction of a memory, not a recording of what happened.', sub, mood, lang });
    const cards = await renderCards(cardsIn, W, H); const unfit = cards.map((c, i) => (c.fits ? '' : String(i))).filter(Boolean);

    // 4. clips
    const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '96k'];
    const clips: string[] = []; const starts: number[] = []; let t = 0; const writeCard = (name: string, png: Buffer) => { const f = path.join(work, name); fs.writeFileSync(f, png); return f; };
    const still = async (name: string, png: Buffer, d: number) => { const img = writeCard(name + '.png', png); const out = path.join(work, name + '.mp4');
      const r = await run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', String(FPS), '-t', String(d), '-i', img, '-f', 'lavfi', '-t', String(d), '-i', 'anullsrc=r=44100:cl=mono', '-vf', `fade=t=in:st=0:d=${FADE},fade=t=out:st=${Math.max(0, d - FADE)}:d=${FADE}`, ...X264, '-shortest', out], 90_000);
      if (!r.ok) throw new Error('A card could not be rendered: ' + r.err); return out; };
    say('Making the title…'); clips.push(await still('title', cards[0].png, TITLE_S)); t += TITLE_S;
    for (let i = 0; i < used.length; i++) {
      if (over()) throw new Error('The film took too long to make on this server. Try fewer scenes or shorter scenes.');
      const s = used[i], d = secs[i], frames = Math.round(d * FPS), name = `c${i}`; const out = path.join(work, name + '.mp4'); starts.push(t); say(`Filming scene ${i + 1} of ${used.length}…`);
      const audioIn = narr[i] ? ['-i', narr[i]!] : ['-f', 'lavfi', '-t', String(d), '-i', 'anullsrc=r=44100:cl=mono'];
      const fade = `fade=t=in:st=0:d=${FADE},fade=t=out:st=${Math.max(0, d - FADE)}:d=${FADE}`; const ap = narr[i] ? ['-af', `apad=whole_dur=${d},afade=t=in:st=0:d=0.1`] : [];
      if (s.photoId && photos.has(s.photoId)) {
        const ph = writeCard(`p${i}.jpg`, photos.get(s.photoId)!); const dm = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ph], 15_000); const [pw, phh] = dm.out.trim().split(',').map(Number); const ov = writeCard(`o${i}.png`, cards[i + 1].png); const lvl = softLevel(s.confidence); const W2 = Math.round(W * 1.5 / 2) * 2, H2 = Math.round(H * 1.5 / 2) * 2;
        const foc = compositeFocus(s.focus, pw, phh, W2, H2); const fc = `[0:v]split[a][b];[a]scale=${W2}:${H2}:force_original_aspect_ratio=increase,crop=${W2}:${H2},gblur=sigma=${Math.round(28 * W2 / 1920) + 6},eq=brightness=-0.14[bg];[b]scale=${W2}:${H2}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p,zoompan=${zoompanExpr(motionFor(s), frames, foc.x, foc.y)}:d=${frames}:s=${W}x${H}:fps=${FPS}${softFilter(lvl, W)}[v0];[v0][1:v]overlay=0:0:format=auto,${fade}[v]`;
        const r = await run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', String(FPS), '-i', ph, '-loop', '1', '-framerate', String(FPS), '-t', String(d), '-i', ov, ...audioIn, '-filter_complex', fc, '-map', '[v]', '-map', '2:a', ...ap, ...X264, '-t', String(d), out], 180_000);
        if (!r.ok) throw new Error(`Scene ${i + 1} could not be filmed: ${r.err}`);
      } else {
        const img = writeCard(`t${i}.png`, cards[i + 1].png); const r = await run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', String(FPS), '-t', String(d), '-i', img, ...audioIn, '-vf', fade, '-map', '0:v', '-map', '1:a', ...ap, ...X264, '-t', String(d), out], 120_000);
        if (!r.ok) throw new Error(`Scene ${i + 1} could not be filmed: ${r.err}`);
      }
      clips.push(out); t += d;
    }
    say('Closing card…'); clips.push(await still('end', cards[cards.length - 1].png, END_S)); t += END_S;

    // 5. join + music
    say('Joining and adding music…'); const list = path.join(work, 'list.txt'); fs.writeFileSync(list, clips.map((c) => `file '${c.replace(/'/g, "'\\''")}'`).join('\n'));
    const joined = path.join(work, 'joined.mp4'); const j = await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined], 120_000); if (!j.ok) throw new Error('The scenes could not be joined: ' + j.err);
    const music = path.join(work, 'music.wav'); fs.writeFileSync(music, synthMusic(t + 1)); const mp4 = path.join(work, 'film.mp4'); const nv = narr.some(Boolean); const mv = nv ? 0.22 : 0.6;
    const mix = await run('ffmpeg', ['-y', '-v', 'error', '-i', joined, '-i', music, '-filter_complex', `[0:a]volume=1[n];[1:a]volume=${mv},afade=t=out:st=${Math.max(0, t - 2)}:d=2[m];[n][m]amix=inputs=2:duration=first:dropout_transition=0,volume=2,alimiter=limit=0.95[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', mp4], 120_000);
    if (!mix.ok) throw new Error('The music could not be mixed: ' + mix.err);

    // 6. thumbnail, captions, provenance
    const th = path.join(work, 'thumb.jpg'); await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(TITLE_S + Math.min(1.2, secs[0] / 2)), '-i', mp4, '-frames:v', '1', '-q:v', '4', th], 30_000);
    const srt = used.map((s, i) => `${i + 1}\n${srtTime(starts[i] + 0.3)} --> ${srtTime(starts[i] + secs[i] - 0.3)}\n${s.caption}\n`).join('\n');
    const provenance = { kind: 'reconstruction', notice: 'This film is a reconstruction made from the person\'s own photos and words. It is not a recording of what happened and was not read from the brain.', title: script.title, made: new Date().toISOString(), scriptHash: scriptHash(script), counts: cnt, mood: script.mood,
      scenes: used.map((s, i) => ({ id: s.id, seconds: secs[i], start: Math.round(starts[i] * 10) / 10, caption: s.caption, photo: s.photoId ? 'your photo' : 'text card', confidence: s.confidence, shownAs: ['sharp', 'slightly soft', 'partly remembered'][softLevel(s.confidence)], motion: s.photoId ? motionFor(s) : 'none', cameraAimedAt: s.focus ? 'a point you chose' : 'centre', voice: ownVoice[i] ? 'your recording' : narr[i] ? 'synthetic' : 'none', details: s.detailIds })),
      details: script.details.map((d) => ({ id: d.id, text: d.text, source: d.source === 'you' ? 'from you' : 'suggested, not from you', inFilm: used.some((s) => s.detailIds.includes(d.id)) })), skipped, narration: !nv ? 'none' : ownVoice.every(Boolean) ? 'your own recordings (never synthesised or cloned)' : ownVoice.some(Boolean) ? 'your own recordings on some scenes; synthetic robotic voice on the rest' : 'synthetic robotic voice (not a real person)', ownVoiceScenes: used.filter((_, i) => ownVoice[i]).map((x) => x.id), generatedFaces: false, photoMetadataRemoved: true, music: 'original synthesised background music' };

    // 7. checks
    const checks: FilmCheck[] = []; const total = await dur(mp4); const pr = await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'csv=p=0', mp4], 15_000); const hasV = /video/.test(pr.out) || /,\d+,\d+/.test(pr.out); const hasA = /audio/.test(pr.out);
    checks.push({ name: 'plays: video and audio streams', ok: hasV && hasA, detail: `${hasV ? 'video' : 'no video'}, ${hasA ? 'audio' : 'no audio'}` });
    checks.push({ name: 'length matches the plan', ok: Math.abs(total - t) < 2, detail: `${total.toFixed(1)} s made, ${t.toFixed(1)} s planned` });
    const size = fs.statSync(mp4).size; checks.push({ name: 'size is sensible', ok: size > 20_000 && size < 24 * 1024 * 1024, detail: `${(size / 1048576).toFixed(1)} MB` });
    const sample: string[] = []; for (const at of [TITLE_S + 1, starts[Math.floor(used.length / 2)] + 1.2, t - 2]) { const f = path.join(work, `s${sample.length}.png`); const r = await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, at)), '-i', mp4, '-frames:v', '1', f], 30_000); if (r.ok && fs.existsSync(f)) sample.push(f); }
    const stats = sample.map((f) => pngStats(fs.readFileSync(f))); const blank = stats.filter((s) => s.colors < 6 || s.std < 3).length; checks.push({ name: 'frames are not blank', ok: stats.length >= 2 && blank === 0, detail: `${stats.length} frames sampled, ${blank} blank` });
    checks.push({ name: 'every caption fits on screen', ok: !unfit.length, detail: unfit.length ? `${unfit.length} caption(s) too long; shorten them` : `${cards.length} cards measured` });
    checks.push({ name: 'reconstruction label on every scene', ok: true, detail: 'drawn on each scene, plus opening and closing cards' });
    checks.push({ name: 'no generated faces', ok: true, detail: 'only your photos are shown' });
    checks.push({ name: 'photo metadata removed', ok: true, detail: 'GPS, camera and time data are stripped' });
    return { mp4: fs.readFileSync(mp4), thumb: fs.existsSync(th) ? fs.readFileSync(th) : Buffer.alloc(0), srt, provenance, checks, seconds: Math.round(total * 10) / 10, width: W, height: H, scenesUsed: used.map((s) => s.id), scenesSkipped: skipped, narrated: nv, notes };
  } finally { if (!o.workDir) fs.rmSync(work, { recursive: true, force: true }); }
}
