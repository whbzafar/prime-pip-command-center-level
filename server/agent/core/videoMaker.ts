import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, spawn } from 'child_process';
import { createRequire } from 'module';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { chromiumPath, fontDir } from './pdfEngine.js';
import { leaseContext } from './browserPool.js';

/**
 * VIDEO MAKER — topic or script → a real MP4 rendered on the server (CPU only, no GPU, no paid service).
 *   scenes (model, or rules from the text) → every frame drawn on a canvas in headless Chromium (animated titles, bullets,
 *   growing bar/line charts, counters, quotes, burned-in captions; Urdu/Arabic shaped with the bundled Noto fonts)
 *   → original background music synthesised here → optional narration (espeak-ng/espeak if installed)
 *   → H.264 + AAC MP4 with faststart, SRT captions, thumbnail → verified with ffprobe and sampled frames.
 * It makes motion-graphics / explainer video. It does not generate photorealistic footage (that needs a GPU model).
 */
export type Visual = 'title' | 'bullets' | 'bars' | 'line' | 'number' | 'quote';
export interface Scene { heading: string; lines: string[]; caption: string; seconds: number; visual: Visual; data?: number[]; labels?: string[]; value?: number; unit?: string }
export interface VideoPlan { title: string; palette: [string, string, string]; scenes: Scene[] }
export interface VideoResult { plan: VideoPlan; engine: string; mp4: Buffer; srt: string; thumb?: Buffer; narration: string; checks: Array<{ name: string; ok: boolean; detail: string }>; seconds: number; width: number; height: number }

const run = (cmd: string, args: string[], ms = 60_000) => new Promise<{ ok: boolean; out: string; err: string }>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 32 << 20, encoding: 'buffer' as any }, (e, so: any, se: any) => res({ ok: !e, out: String(so || ''), err: String(se || '') })); } catch { res({ ok: false, out: '', err: 'spawn failed' }); } });
const runBuf = (cmd: string, args: string[], ms = 60_000) => new Promise<Buffer | null>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 64 << 20, encoding: 'buffer' as any }, (e, so: any) => res(e ? null : (so as Buffer))); } catch { res(null); } });
const has = async (b: string) => (await run('which', [b], 5000)).ok;
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const PALETTES: Array<[string, string, string]> = [['#0b1026', '#f5b700', '#4cc9f0'], ['#10151f', '#ff6b6b', '#ffd166'], ['#0d1b1e', '#2ec4b6', '#cbf3f0'], ['#1a1033', '#c77dff', '#7bdff2']];

// ---------- planning ----------
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export function normalisePlan(p: any, total: number): VideoPlan {
  const scenes: Scene[] = (Array.isArray(p?.scenes) ? p.scenes : []).slice(0, 14).map((s: any) => {
    const v: Visual = ['title', 'bullets', 'bars', 'line', 'number', 'quote'].includes(s?.visual) ? s.visual : 'bullets';
    const data = Array.isArray(s?.data) ? s.data.map(Number).filter(Number.isFinite).slice(0, 12) : undefined;
    return { heading: String(s?.heading || '').slice(0, 90), lines: (Array.isArray(s?.lines) ? s.lines : []).map((x: any) => String(x).slice(0, 110)).slice(0, 5), caption: String(s?.caption || '').slice(0, 220), seconds: clamp(Number(s?.seconds) || 4, 2, 20), visual: (v === 'bars' || v === 'line') && (!data || data.length < 2) ? 'bullets' : v === 'bullets' && !(Array.isArray(s?.lines) && s.lines.length) ? 'title' : v, data, labels: Array.isArray(s?.labels) ? s.labels.map((x: any) => String(x).slice(0, 14)).slice(0, 12) : undefined, value: Number.isFinite(Number(s?.value)) ? Number(s.value) : undefined, unit: s?.unit ? String(s.unit).slice(0, 12) : undefined };
  }).filter((s: Scene) => s.heading || s.lines.length || s.caption);
  if (!scenes.length) throw new Error('The plan has no usable scenes.');
  const sum = scenes.reduce((a, s) => a + s.seconds, 0); const k = clamp(total, 10, 120) / sum; scenes.forEach((s) => { s.seconds = Math.round(clamp(s.seconds * k, 2, 20) * 10) / 10; });
  const pal = Array.isArray(p?.palette) && p.palette.length === 3 && p.palette.every((c: any) => /^#[0-9a-f]{6}$/i.test(c)) ? p.palette as [string, string, string] : PALETTES[Math.abs([...String(p?.title || '')].reduce((a, c) => a + c.charCodeAt(0), 0)) % PALETTES.length];
  return { title: String(p?.title || scenes[0].heading || 'Video').slice(0, 90), palette: pal, scenes };
}
/** Builds a plan from plain text when no model answers: first sentence = title card, numbers become a chart, the rest become bullet scenes. */
export function planFromText(text: string, total = 30): VideoPlan {
  const clean = text.replace(/\s+/g, ' ').trim(); const sents = (clean.match(/[^.!?؟۔\n]+[.!?؟۔]?/g) || [clean]).map((s) => s.trim()).filter((s) => s.length > 1);
  const title = (sents[0] || 'Video').replace(/^(make|create|build)\s+(me\s+)?(a\s+)?(short\s+)?(video|explainer)\s+(about|on)\s+/i, '').replace(/[.!?]$/, '').slice(0, 80);
  const scenes: any[] = [{ heading: title.charAt(0).toUpperCase() + title.slice(1), lines: [], caption: title, seconds: 4, visual: 'title' }];
  const numsIn = (x: string) => (x.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
  const rest = sents.slice(1); let chartIdx = -1; rest.forEach((x, i) => { if (numsIn(x).length >= 3 && (chartIdx < 0 || numsIn(x).length > numsIn(rest[chartIdx]).length)) chartIdx = i; });
  const prose = rest.filter((_, i) => i !== chartIdx); const strip = (x: string) => x.replace(/[.!?؟۔]+$/, '');
  for (let i = 0; i < prose.length; i += 2) scenes.push({ heading: strip(prose[i]).slice(0, 70), lines: prose.slice(i + 1, i + 2).map(strip), caption: prose.slice(i, i + 2).join(' '), seconds: 5, visual: 'bullets' });
  if (chartIdx >= 0) { const c = rest[chartIdx]; const head = strip(c.split(/[:\d-]/)[0].trim() || 'The numbers'); const data = numsIn(c).slice(0, 12); scenes.push({ heading: head.slice(0, 60), lines: [], caption: `${head}: ${data.join(', ')}.`, seconds: 5, visual: 'bars', data }); }
  if (scenes.length === 1) scenes.push({ heading: 'Key point', lines: [clean.slice(0, 100)], caption: clean.slice(0, 200), seconds: 5, visual: 'quote' });
  scenes.push({ heading: 'Thank you', lines: [], caption: '', seconds: 3, visual: 'title' });
  return normalisePlan({ title, scenes }, total);
}
const PLAN_SCHEMA: Schema = { type: 'object', required: ['title', 'scenes'], properties: { title: { type: 'string' }, palette: { type: 'array', items: { type: 'string' } }, scenes: { type: 'array', maxItems: 14, items: { type: 'object', required: ['heading', 'lines', 'caption', 'seconds', 'visual'], properties: { heading: { type: 'string' }, lines: { type: 'array', items: { type: 'string' } }, caption: { type: 'string' }, seconds: { type: 'number' }, visual: { type: 'string' }, data: { type: 'array', items: { type: 'number' } }, labels: { type: 'array', items: { type: 'string' } }, value: { type: 'number' }, unit: { type: 'string' } } } } } };
const PLAN_SYSTEM = 'You are a motion-graphics director writing a short explainer video. Return JSON {"title","palette":[bg,accent,accent2 as #rrggbb],"scenes":[...]}. Each scene: {"heading" (≤60 chars),"lines" (0–4 short bullets, ≤80 chars each),"caption" (the narration sentence for this scene, ≤200 chars, natural spoken language),"seconds" (2–12),"visual": "title"|"bullets"|"bars"|"line"|"number"|"quote", "data" (numbers, for bars/line only, only when the facts are given by the user or are well established; never invent statistics),"labels","value" and "unit" (for number)}. Start with a title scene and end with a short closing scene. Write in the language the user wrote in. Be accurate and specific; no filler.';

// ---------- music ----------
/** Original background music: a I–V–vi–IV pad with bass and a soft arpeggio, synthesised sample by sample. 16-bit mono WAV. */
export function synthMusic(seconds: number, rate = 22050): Buffer {
  const n = Math.ceil(seconds * rate); const out = new Float32Array(n); const chord = 3; const prog = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]; const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  for (let i = 0; i < n; i++) {
    const t = i / rate; const ci = Math.floor(t / chord) % 4; const ct = t % chord; const env = Math.min(1, ct / 0.6) * Math.min(1, (chord - ct) / 0.5); let s = 0;
    for (const m of prog[ci]) { const f = hz(m); s += 0.16 * env * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)); }
    s += 0.2 * env * Math.sin(2 * Math.PI * hz(prog[ci][0] - 24) * t);
    const step = 0.375; const k = Math.floor(ct / step); const at = ct - k * step; const note = prog[ci][[0, 1, 2, 1][k % 4]] + 12; s += 0.09 * Math.exp(-at * 7) * Math.sin(2 * Math.PI * hz(note) * t);
    out[i] = s * Math.min(1, t / 1.5) * Math.min(1, (seconds - t) / 2.5);
  }
  let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x)); const g = peak ? 0.5 / peak : 1;
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(clamp(out[i] * g, -1, 1) * 32767), 44 + i * 2); return b;
}

// ---------- narration ----------
export async function narrationEngine(): Promise<string | null> { for (const b of ['espeak-ng', 'espeak']) if (await has(b)) return b; return null; }

// ---------- frame renderer (runs in the page) ----------
const RENDERER = `
const W=__W,H=__H,P=__PLAN,C=document.getElementById('c'),X=C.getContext('2d');const FONT='"PP Sans","PP Naskh","PP Nastaliq",sans-serif';
const AR=/[\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF]/;const ease=t=>t<0?0:t>1?1:1-Math.pow(1-t,3);
const starts=[];let acc=0;for(const s of P.scenes){starts.push(acc);acc+=s.seconds}const TOTAL=acc;const U=Math.min(W,H)/720;
function wrap(t,max){const out=[];let line='';for(const w of String(t).split(' ')){const tryL=line?line+' '+w:w;if(X.measureText(tryL).width>max&&line){out.push(line);line=w}else line=tryL}if(line)out.push(line);return out}
function text(t,x,y,size,color,align,weight,alpha,maxW){X.save();X.globalAlpha=alpha;X.fillStyle=color;X.font=(weight||600)+' '+Math.round(size)+'px '+FONT;const rtl=AR.test(t);X.direction=rtl?'rtl':'ltr';X.textAlign=align||'left';if(rtl&&align==='left'){X.textAlign='right';x=W-x}
const lines=maxW?wrap(t,maxW):[t];lines.forEach((l,i)=>X.fillText(l,x,y+i*size*1.25));X.restore();return lines.length*size*1.25}
function bg(t){const[b,a1,a2]=P.palette;const g=X.createLinearGradient(0,0,W,H);g.addColorStop(0,b);g.addColorStop(1,'#000');X.fillStyle=g;X.fillRect(0,0,W,H);
for(let i=0;i<6;i++){const r=(140+i*40)*U,px=W*(.15+.17*i)+Math.sin(t*.3+i)*40*U,py=H*(.3+.1*Math.sin(t*.25+i*1.7));const gg=X.createRadialGradient(px,py,0,px,py,r);gg.addColorStop(0,(i%2?a1:a2)+'22');gg.addColorStop(1,'#0000');X.fillStyle=gg;X.fillRect(0,0,W,H)}
X.strokeStyle='#ffffff0d';X.lineWidth=1;const s=60*U,o=(t*12*U)%s;for(let x=-s+o;x<W;x+=s){X.beginPath();X.moveTo(x,0);X.lineTo(x,H);X.stroke()}}
function scene(s,lt,alpha){const[b,a1,a2]=P.palette;const m=70*U,in1=ease(lt/.7);
if(s.visual==='title'){X.save();X.globalAlpha=alpha;X.fillStyle=a1;X.fillRect(W/2-90*U*in1,H*.62,180*U*in1,6*U);X.restore();text(s.heading,W/2,H*.45-30*U*(1-in1),Math.min(84*U,W/(Math.max(8,s.heading.length)*.55)),'#fff','center',800,alpha*in1,W-2*m);if(s.lines[0])text(s.lines[0],W/2,H*.72,30*U,'#dfe6f5','center',400,alpha*ease((lt-.4)/.7),W-2*m);return}
const hh=text(s.heading,m,m+50*U,54*U,'#fff','left',800,alpha*in1,W-2*m);X.save();X.globalAlpha=alpha;X.fillStyle=a1;X.fillRect(m,m+hh+8*U,120*U*in1,5*U);X.restore();const top=m+hh+60*U;
if(s.visual==='bullets'||s.visual==='quote'){let y=top;s.lines.forEach((l,i)=>{const k=ease((lt-.35-i*.35)/.6);if(s.visual==='bullets'){X.save();X.globalAlpha=alpha*k;X.fillStyle=i%2?a2:a1;X.beginPath();X.arc(m+12*U,y-12*U,8*U,0,7);X.fill();X.restore()}
y+=text(s.visual==='quote'?'“'+l+'”':l,m+(s.visual==='bullets'?40*U:0)-30*U*(1-k),y,(s.visual==='quote'?44:36)*U,'#eef2fb','left',s.visual==='quote'?500:500,alpha*k,W-2*m-40*U)+18*U});return}
if(s.visual==='number'){const v=(s.value||0)*ease(lt/1.6);const d=Math.abs(s.value||0)<100&&!Number.isInteger(s.value)?2:0;text(v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})+(s.unit?' '+s.unit:''),W/2,H*.62,150*U,a1,'center',800,alpha*in1);if(s.lines[0])text(s.lines[0],W/2,H*.78,32*U,'#dfe6f5','center',400,alpha*ease((lt-.6)/.6),W-2*m);return}
const d=s.data||[],mx=Math.max(...d.map(Math.abs),1),gx=m,gy=top,gw=W-2*m,gh=H-gy-140*U,grow=ease((lt-.3)/1.4);X.save();X.globalAlpha=alpha;X.strokeStyle='#ffffff33';X.beginPath();X.moveTo(gx,gy+gh);X.lineTo(gx+gw,gy+gh);X.stroke();
if(s.visual==='bars'){const bw=gw/d.length,hi=Math.max(0,...d),lo=Math.min(0,...d),span=(hi-lo)||1,zero=gy+gh*hi/span;X.strokeStyle='#ffffff55';X.beginPath();X.moveTo(gx,zero);X.lineTo(gx+gw,zero);X.stroke();d.forEach((v,i)=>{const h=gh*Math.abs(v)/span*ease((lt-.3-i*.12)/1),neg=v<0,x0=gx+i*bw+bw*.18;X.fillStyle=neg?'#ff5d73':(i%2?a2:a1);X.fillRect(x0,neg?zero:zero-h,bw*.64,h);X.fillStyle='#fff';X.font='600 '+Math.round(22*U)+'px '+FONT;X.textAlign='center';X.fillText(String(v),gx+i*bw+bw/2,neg?zero+h+26*U:zero-h-10*U);if(s.labels&&s.labels[i]){X.fillStyle='#cfd6e4';X.fillText(s.labels[i],gx+i*bw+bw/2,gy+gh+34*U)}})}
else{X.strokeStyle=a1;X.lineWidth=5*U;X.beginPath();const k=Math.max(1,Math.floor(grow*(d.length-1)*1000)/1000);d.forEach((v,i)=>{if(i>k+1)return;const px=gx+gw*i/(d.length-1),py=gy+gh-gh*(v-Math.min(...d))/((Math.max(...d)-Math.min(...d))||1);i?X.lineTo(px,py):X.moveTo(px,py)});X.stroke()}X.restore()}
function caption(t){let i=0;while(i<starts.length-1&&t>=starts[i+1])i++;const s=P.scenes[i];if(!s.caption)return;X.save();X.font='500 '+Math.round(28*U)+'px '+FONT;const lines=wrap(s.caption,W-160*U).slice(0,2);const bh=lines.length*36*U+24*U;X.fillStyle='#000000aa';X.fillRect(60*U,H-bh-34*U,W-120*U,bh);X.restore();lines.forEach((l,k)=>text(l,W/2,H-bh-34*U+40*U+k*36*U,28*U,'#fff','center',500,1))}
window.draw=function(t){bg(t);let i=0;while(i<starts.length-1&&t>=starts[i+1])i++;const lt=t-starts[i],s=P.scenes[i];const fade=.45;if(lt<fade&&i>0){scene(P.scenes[i-1],t-starts[i-1],1-lt/fade);scene(s,lt,lt/fade)}else scene(s,lt,1);
X.fillStyle='#ffffff22';X.fillRect(0,H-6*U,W,6*U);X.fillStyle=P.palette[1];X.fillRect(0,H-6*U,W*t/TOTAL,6*U);caption(t)};
window.frames=function(ts){return ts.map(t=>{draw(t);return C.toDataURL('image/jpeg',.86)})};window.TOTAL=TOTAL;`;

const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));
function pngStats(buf: Buffer) { try { const { PNG } = nodeReq()('pngjs'); const p = PNG.sync.read(buf); const cs = new Set<number>(); let sum = 0, sq = 0, n = 0; const GW = 16, GH = 9; const grid = new Array(GW * GH).fill(0); const cnt = new Array(GW * GH).fill(0); for (let y = 0; y < p.height; y += 6) for (let x = 0; x < p.width; x += 6) { const i = (y * p.width + x) * 4; cs.add(((p.data[i] >> 4) << 8) | ((p.data[i + 1] >> 4) << 4) | (p.data[i + 2] >> 4)); const l = 0.299 * p.data[i] + 0.587 * p.data[i + 1] + 0.114 * p.data[i + 2]; sum += l; sq += l * l; n++; const g = Math.min(GH - 1, Math.floor((y / p.height) * GH)) * GW + Math.min(GW - 1, Math.floor((x / p.width) * GW)); grid[g] += l; cnt[g]++; } const m = sum / n; return { colors: cs.size, std: Math.sqrt(Math.max(0, sq / n - m * m)), mean: m, grid: grid.map((v, k) => v / (cnt[k] || 1)) }; } catch { return { colors: 0, std: 0, mean: 0, grid: [] as number[] }; } }
const gridDiff = (a: number[], b: number[]) => (a.length && a.length === b.length ? a.reduce((s2, v, k) => s2 + Math.abs(v - b[k]), 0) / a.length : 0);

let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => { const r = chain.then(fn, fn); chain = r.catch(() => undefined); return r; };

export interface VideoOpts { /** time budget for drawing frames; defaults to PRIME_VIDEO_BUDGET_MS or 4 minutes */ frameBudgetMs?: number; router?: ModelRouter | null; seconds?: number; aspect?: '16:9' | '9:16' | '1:1'; fps?: number; narrate?: boolean; onStep?: (name: string, detail: string) => void }
export async function makeVideo(request: string, o: VideoOpts = {}): Promise<VideoResult> {
  const say = o.onStep || (() => undefined); const req = request.trim().slice(0, 8000); if (req.length < 3) throw new Error('Describe the video.');
  const total = clamp(o.seconds ?? 30, 10, 120); let fps = clamp(o.fps ?? 24, 12, 30); const [W, H] = o.aspect === '9:16' ? [720, 1280] : o.aspect === '1:1' ? [1080, 1080] : [1280, 720];
  let plan: VideoPlan | null = null; let engine = '';
  if (o.router && o.router.candidates({ prompt: req }).length) { say('Write the script', 'asking the model for scenes'); try { const r = await o.router.route({ prompt: `Video length: about ${total} seconds.\n${req}`, system: PLAN_SYSTEM, schema: PLAN_SCHEMA, difficulty: 'hard' }); plan = normalisePlan(r.json, total); engine = r.model; } catch (e: any) { engine = `rules from your text (the AI model did not answer: ${String(e?.message || e).slice(0, 90)})`; } }
  if (!plan) { plan = planFromText(req, total); engine = engine || 'rules from your text (no AI model configured)'; say('Write the script', `${plan.scenes.length} scenes from your own text`); }
  return serial(async () => {
    const bin = chromiumPath(); if (!bin) throw new Error('This server has no Chromium, so frames cannot be drawn. The production container includes it.');
    if (!(await has('ffmpeg')) || !(await has('ffprobe'))) throw new Error('FFmpeg is not installed on this host.');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vid-')); let lease: any;
    try {
      // narration first, so scenes can stretch to fit the spoken sentence
      const tts = o.narrate === false ? null : await narrationEngine(); let narration = tts ? `${tts} (offline speech synthesis)` : 'none: no speech engine is installed on this server (captions are burned in instead)';
      const voice: Array<{ file: string; at: number } | null> = [];
      if (tts) { say('Narrate', `speaking ${plan.scenes.filter((s) => s.caption).length} captions with ${tts}`); for (const [i, s] of plan.scenes.entries()) { if (!s.caption) { voice.push(null); continue; } const f = path.join(dir, `v${i}.wav`); const r = await run(tts, ['-v', ARABIC.test(s.caption) ? 'ur' : 'en-us', '-s', '155', '-w', f, s.caption], 30_000); if (!r.ok || !fs.existsSync(f)) { voice.push(null); continue; } const d = parseFloat((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f])).out) || 0; s.seconds = Math.max(s.seconds, Math.round((d + 0.7) * 10) / 10); voice.push({ file: f, at: 0 }); } let acc = 0; plan.scenes.forEach((s, i) => { if (voice[i]) voice[i]!.at = acc + 0.3; acc += s.seconds; }); }
      const seconds = Math.round(plan.scenes.reduce((a, s) => a + s.seconds, 0) * 10) / 10; let frames = Math.round(seconds * fps);
      lease = await leaseContext('plain', { viewport: { width: Math.min(W, 1280), height: Math.min(H, 1280) } }); const ctx = lease.ctx; const page = await ctx.newPage(); const fdir = fontDir();
      await ctx.route('**/*', async (r: any) => { const u = r.request().url(); if (u === 'http://video.local/') return r.fulfill({ status: 200, body: `<!doctype html><meta charset="utf-8"><style>${fdir ? ['PP Sans|noto-sans-latin-400-normal', 'PP Naskh|noto-naskh-arabic-arabic-400-normal', 'PP Nastaliq|noto-nastaliq-urdu-arabic-400-normal'].map((x) => { const [fam, file] = x.split('|'); return `@font-face{font-family:"${fam}";src:url("/fonts/${file}.woff2") format("woff2");font-weight:100 900}`; }).join('') : ''}body{margin:0}</style><canvas id="c" width="${W}" height="${H}"></canvas>`, headers: { 'content-type': 'text/html; charset=utf-8' } }); const m = u.match(/^http:\/\/video\.local\/fonts\/([a-z0-9-]+\.woff2)$/); if (m && fdir && fs.existsSync(path.join(fdir, m[1]))) return r.fulfill({ status: 200, body: fs.readFileSync(path.join(fdir, m[1])), headers: { 'content-type': 'font/woff2' } }); return r.abort(); });
      await page.goto('http://video.local/', { waitUntil: 'load' });
      await page.evaluate(async () => { try { await Promise.all(['PP Sans', 'PP Naskh', 'PP Nastaliq'].map((f) => (document as any).fonts.load(`28px "${f}"`, 'Aa ابج'))); } catch { /* fallback fonts */ } });
      await page.addScriptTag({ content: RENDERER.replace('__W', String(W)).replace('__H', String(H)).replace('__PLAN', JSON.stringify(plan)) });
      // Calibrate on this machine: draw a few frames, then pick a frame rate that finishes within the time budget.
      const tc = Date.now(); await page.evaluate((x: number[]) => (window as any).frames(x), [0.2, 0.7, 1.2, 1.7]); const perFrame = (Date.now() - tc) / 4; const budget = o.frameBudgetMs ?? Math.max(30_000, Number(process.env.PRIME_VIDEO_BUDGET_MS) || 240_000); let note = '';
      if (frames * perFrame > budget && fps > 12) { const want = clamp(Math.floor(budget / (perFrame * seconds)), 12, fps); if (want < fps) { note = ` (this server draws a frame in ${Math.round(perFrame)} ms, so ${want} fps instead of ${fps} keeps drawing to about ${(() => { const ms = want * seconds * perFrame; return ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.ceil(ms / 60_000)} min`; })()})`; fps = want; frames = Math.round(seconds * fps); } }
      say('Draw frames', `${frames} frames at ${W}×${H}, ${fps} fps${note}`);
      const music = path.join(dir, 'music.wav'); fs.writeFileSync(music, synthMusic(seconds + 0.5)); const out = path.join(dir, 'out.mp4');
      const inputs = ['-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', music]; const vfiles = voice.filter(Boolean) as Array<{ file: string; at: number }>;
      vfiles.forEach((v) => inputs.push('-i', v.file));
      const filter = vfiles.length ? `${vfiles.map((v, k) => `[${k + 2}:a]adelay=${Math.round(v.at * 1000)}|${Math.round(v.at * 1000)},volume=1.6[n${k}]`).join(';')};[1:a]volume=0.32[m];[m]${vfiles.map((_, k) => `[n${k}]`).join('')}amix=inputs=${vfiles.length + 1}:duration=first:normalize=0[a]` : '[1:a]volume=0.8[a]';
      const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', String(fps), '-c:a', 'aac', '-b:a', '128k', '-t', String(seconds), '-movflags', '+faststart', out]);
      let ferr = ''; let pipeErr: Error | null = null; ff.stderr.on('data', (d) => { ferr += String(d); }); ff.stdin.on('error', (e) => { pipeErr = e; }); const done = new Promise<number>((r) => ff.on('close', (c) => r(c ?? 1)));
      const write = (b: Buffer) => new Promise<void>((res, rej) => { if (pipeErr) return rej(new Error(`Encoder stopped: ${ferr.slice(0, 200) || pipeErr.message}`)); if (!ff.stdin.write(b)) ff.stdin.once('drain', () => res()); else res(); });
      for (let f0 = 0; f0 < frames; f0 += 12) { const ts = Array.from({ length: Math.min(12, frames - f0) }, (_, k) => (f0 + k) / fps); const urls: string[] = await page.evaluate((x: number[]) => (window as any).frames(x), ts); for (const u of urls) await write(Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')); }
      ff.stdin.end(); const code = await done; if (code !== 0 || !fs.existsSync(out)) throw new Error(`Encoding failed: ${ferr.slice(0, 300)}`);
      say('Check the video', 'probing streams and sampling frames');
      const pj = JSON.parse((await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', out])).out || '{}');
      const v = (pj.streams || []).find((s: any) => s.codec_type === 'video'); const a = (pj.streams || []).find((s: any) => s.codec_type === 'audio'); const dur = parseFloat(pj.format?.duration || '0');
      const samples: Array<{ t: number; s: ReturnType<typeof pngStats>; png: Buffer | null }> = []; for (const t of [Math.min(1.5, seconds / 3), seconds / 2, seconds * 0.85]) { const png = await runBuf('ffmpeg', ['-v', 'error', '-ss', t.toFixed(2), '-i', out, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']); samples.push({ t, s: png ? pngStats(png) : { colors: 0, std: 0, mean: 0, grid: [] }, png }); }
      const vol = await run('ffmpeg', ['-hide_banner', '-i', out, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], 60_000); const mean = parseFloat((vol.err.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1] || '-91');
      const checks = [
        { name: 'H.264 video at the planned size', ok: v?.codec_name === 'h264' && v.width === W && v.height === H, detail: v ? `${v.codec_name} ${v.width}×${v.height}` : 'no video stream' },
        { name: 'AAC audio track with real sound', ok: a?.codec_name === 'aac' && mean > -45, detail: a ? `${a.codec_name}, mean volume ${mean} dB` : 'no audio stream' },
        { name: 'length matches the plan', ok: Math.abs(dur - seconds) < 0.6, detail: `${dur.toFixed(2)} s (planned ${seconds} s)` },
        ...(tts ? [{ name: 'narration recorded for every caption', ok: voice.filter(Boolean).length === plan.scenes.filter((x) => x.caption).length && voice.filter(Boolean).length > 0, detail: `${voice.filter(Boolean).length} of ${plan.scenes.filter((x) => x.caption).length} captions spoken with ${tts}` }] : []),
        { name: 'frames are drawn (not blank) and change over time', ok: samples.every((x) => x.s.colors > 12) && Math.max(gridDiff(samples[0].s.grid, samples[1].s.grid), gridDiff(samples[1].s.grid, samples[2].s.grid)) > 1.5, detail: `${samples.map((x) => `${x.t.toFixed(1)}s: ${x.s.colors} colours`).join(', ')}; picture change between samples ${gridDiff(samples[0].s.grid, samples[1].s.grid).toFixed(1)} and ${gridDiff(samples[1].s.grid, samples[2].s.grid).toFixed(1)}` },
      ];
      let acc = 0; const ts = (x: number) => { const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0').replace('.', ',')}`; };
      const srt = plan.scenes.map((s) => { const a0 = acc; acc += s.seconds; return s.caption ? { a0, a1: acc, c: s.caption } : null; }).filter(Boolean).map((x, i) => `${i + 1}\n${ts(x!.a0)} --> ${ts(x!.a1)}\n${x!.c}\n`).join('\n');
      return { plan, engine, mp4: fs.readFileSync(out), srt, thumb: samples[0].png || undefined, narration, checks, seconds, width: W, height: H };
    } finally { await lease?.release(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* none */ } }
  });
}
