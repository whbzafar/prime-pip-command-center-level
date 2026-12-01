import { spawn } from 'node:child_process';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AUDIO_CHAIN, oneAtATime, parseProbe } from '../finish.js';
import { PLATFORMS, aspectMatches, type PlatformId } from './platforms.js';
import { STYLES } from './styles.js';
import type { Plan } from './plan.js';

/* Quality control for a rendered video. Everything here is MEASURED (ffmpeg detectors) or CHECKED against the edit plan.
   Categories that cannot be measured for a given video are reported as "not measured" and left out of the score, never guessed.
   The 85 threshold is a starting point: it has NOT been calibrated against human-reviewed videos yet, and the report says so. */
export interface Span { start: number; end: number; dur: number }
export interface Metrics {
  duration?: number; vcodec?: string; acodec?: string; w?: number; h?: number; fps?: number;
  black: Span[]; freeze: Span[]; silence: Span[]; maxVolume?: number; meanVolume?: number; lufs?: number; truePeak?: number;
}
export type CheckStatus = 'pass' | 'warn' | 'fail';
export type Category = 'visual' | 'audio' | 'pacing' | 'captions' | 'storytelling' | 'branding';
export interface Check { id: string; category: Category; label: string; status: CheckStatus; critical: boolean; detail: string; repair?: 'audio' }
export interface QcReport {
  score: number; threshold: number; coverage: number; decision: 'approve' | 'review' | 'blocked';
  categories: Record<Category, { weight: number; measured: boolean; score: number | null }>; checks: Check[]; blockers: string[];
  calibrated: false; note: string; metrics: Metrics;
}
export const WEIGHTS: Record<Category, number> = { visual: 25, audio: 20, pacing: 20, captions: 15, storytelling: 10, branding: 10 };
export const THRESHOLD = 85; export const MIN_COVERAGE = 60;

const num = (s: string | undefined) => (s === undefined ? undefined : Number(s));
export function parseAnalysis(stderr: string): Metrics {
  const m: Metrics = { black: [], freeze: [], silence: [] };
  const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr); if (d) m.duration = Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]);
  const pr = parseProbe(stderr); m.vcodec = pr.vcodec; m.acodec = pr.acodec; m.w = pr.w; m.h = pr.h; m.fps = pr.fps;
  for (const x of stderr.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g)) m.black.push({ start: Number(x[1]), end: Number(x[2]), dur: Number(x[3]) });
  let fs: number | undefined;
  for (const line of stderr.split('\n')) {
    const a = /freeze_start:\s*([\d.]+)/.exec(line); if (a) fs = Number(a[1]);
    const b = /freeze_duration:\s*([\d.]+)/.exec(line); if (b && fs !== undefined) { m.freeze.push({ start: fs, end: fs + Number(b[1]), dur: Number(b[1]) }); fs = undefined; }
  }
  for (const x of stderr.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)) m.silence.push({ start: Number(x[1]) - Number(x[2]), end: Number(x[1]), dur: Number(x[2]) });
  m.maxVolume = num(/max_volume:\s*(-?[\d.]+)\s*dB/.exec(stderr)?.[1]); m.meanVolume = num(/mean_volume:\s*(-?[\d.]+)\s*dB/.exec(stderr)?.[1]);
  const sum = stderr.slice(stderr.lastIndexOf('Summary:') >= 0 ? stderr.lastIndexOf('Summary:') : 0);
  m.lufs = num(/I:\s+(-?[\d.]+)\s+LUFS/.exec(sum)?.[1]); m.truePeak = num(/Peak:\s+(-?[\d.]+)\s+dBFS/.exec(sum)?.[1]);
  return m;
}

const ck = (id: string, category: Category, label: string, status: CheckStatus, detail: string, critical = false, repair?: 'audio'): Check => ({ id, category, label, status, critical: critical && status === 'fail', detail, repair });
const total = (s: Span[]) => s.reduce((a, b) => a + b.dur, 0);

/** Pure scoring: metrics from the video + (optionally) the edit plan that produced it. */
export function scoreQc(metrics: Metrics, platform: PlatformId, plan?: Plan | null): QcReport {
  const P = PLATFORMS[platform]; const c: Check[] = []; const dur = metrics.duration ?? plan?.durationSec;
  // Visual
  if (!metrics.w || !metrics.h) c.push(ck('video-stream', 'visual', 'Video stream', 'fail', 'No readable video stream.', true));
  else {
    c.push(ck('aspect', 'visual', 'Aspect ratio', aspectMatches(metrics.w, metrics.h, P) ? 'pass' : 'fail', `${metrics.w}x${metrics.h} for ${P.name} (expects ${[P.aspect, ...P.altAspects].map((a) => a.join(':')).join(' or ')}).`, true));
    const short = Math.min(metrics.w, metrics.h); c.push(ck('resolution', 'visual', 'Resolution', short >= 720 ? 'pass' : short >= 540 ? 'warn' : 'fail', `Short side ${short}px (720 or more is full quality).`));
    c.push(ck('codec', 'visual', 'Encoding', metrics.vcodec === 'h264' ? 'pass' : 'warn', `Video codec ${metrics.vcodec || 'unknown'}; H.264 plays everywhere.`));
    if (metrics.fps) c.push(ck('fps', 'visual', 'Frame rate', metrics.fps >= 24 && metrics.fps <= 61 ? 'pass' : 'warn', `${metrics.fps} fps.`));
  }
  const black = total(metrics.black); c.push(ck('black', 'visual', 'Black frames', black <= 0.6 ? 'pass' : black <= 2 ? 'warn' : 'fail', `${black.toFixed(1)} s of black in total${metrics.black.length ? ` (${metrics.black.length} spans)` : ''}.`, true));
  const freeze = total(metrics.freeze); c.push(ck('freeze', 'visual', 'Frozen picture', freeze <= 3 ? 'pass' : freeze <= 8 ? 'warn' : 'fail', `${freeze.toFixed(1)} s where the picture does not change (can be a deliberate still).`));
  // Audio
  if (!metrics.acodec) c.push(ck('audio-stream', 'audio', 'Audio track', 'fail', 'No audio track found.', true));
  else {
    if (metrics.lufs !== undefined) { const off = Math.abs(metrics.lufs + 14); c.push(ck('loudness', 'audio', 'Loudness', off <= 2 ? 'pass' : off <= 4 ? 'warn' : 'fail', `${metrics.lufs.toFixed(1)} LUFS (target -14).`, false, 'audio')); }
    if (metrics.truePeak !== undefined) c.push(ck('clipping', 'audio', 'Clipping', metrics.truePeak > 0 ? 'fail' : metrics.truePeak > -1 ? 'warn' : 'pass', `True peak ${metrics.truePeak.toFixed(1)} dBFS (keep below -1).`, true, 'audio'));
    else if (metrics.maxVolume !== undefined) c.push(ck('clipping', 'audio', 'Clipping', metrics.maxVolume >= 0 ? 'fail' : metrics.maxVolume > -1 ? 'warn' : 'pass', `Highest level ${metrics.maxVolume.toFixed(1)} dB.`, true, 'audio'));
    if (dur) { const sil = total(metrics.silence) / dur; c.push(ck('dead-air', 'audio', 'Dead air', sil <= 0.12 ? 'pass' : sil <= 0.3 ? 'warn' : 'fail', `${(sil * 100).toFixed(0)}% of the video is silent.`)); }
  }
  // Pacing
  if (dur) c.push(ck('duration', 'pacing', 'Length for platform', dur >= P.recommendedSec[0] * 0.5 && dur <= P.recommendedSec[1] * 1.5 ? (dur >= P.recommendedSec[0] && dur <= P.recommendedSec[1] ? 'pass' : 'warn') : 'fail', `${dur.toFixed(0)} s (recommended ${P.recommendedSec[0]}–${P.recommendedSec[1]} s for ${P.name}).`));
  if (plan) {
    const S = STYLES[plan.style]; const nar = plan.scenes.filter((s) => s.role !== 'brand'); const avg = nar.length ? nar.reduce((a, s) => a + (s.end - s.start), 0) / nar.length : 0;
    c.push(ck('scene-length', 'pacing', 'Scene length', avg >= S.sceneSec[0] * 0.7 && avg <= S.sceneSec[1] * 1.2 ? 'pass' : 'warn', `Average scene ${avg.toFixed(1)} s (${S.name} usually ${S.sceneSec[0]}–${S.sceneSec[1]} s).`));
    const hold = Math.max(0, ...nar.map((s) => { const g = [0, ...s.refreshAt, s.end - s.start]; return Math.max(...g.slice(1).map((x, i) => x - g[i])); }));
    c.push(ck('visual-refresh', 'pacing', 'Visual change rhythm', hold <= S.maxHold * 1.5 ? 'pass' : 'warn', `Longest stretch without a visual change: ${hold.toFixed(1)} s.`));
    const nc = plan.scenes.slice(0, -1).filter((s) => s.transitionOut.type !== 'cut').length; const cap = Math.floor((plan.scenes.length - 1) * S.transitionBudget);
    c.push(ck('effects-density', 'pacing', 'Effects not overused', nc <= cap ? 'pass' : 'warn', `${nc} transitions, budget ${cap} for this style.`));
    // Captions
    const longest = Math.max(0, ...plan.scenes.flatMap((s) => s.captionChunks.map((x) => x.split(/\s+/).length)));
    c.push(ck('caption-length', 'captions', 'Caption size', longest <= P.maxCaptionWords ? 'pass' : 'warn', `Longest caption ${longest} words (max ${P.maxCaptionWords} on ${P.name}).`));
    const yOk = plan.captionY >= P.safe.top + 0.05 && plan.captionY <= 1 - P.safe.bottom - 0.03; c.push(ck('caption-safe', 'captions', 'Captions in safe area', yOk ? 'pass' : 'fail', `Captions centred at ${(plan.captionY * 100).toFixed(0)}% of height; safe band is ${(P.safe.top * 100 + 5).toFixed(0)}–${((1 - P.safe.bottom) * 100 - 3).toFixed(0)}%.`));
    c.push(ck('caption-emphasis', 'captions', 'Emphasis not cluttered', plan.scenes.every((s) => s.emphasis.length <= 3) ? 'pass' : 'warn', 'At most 3 highlighted words per scene.'));
    if (plan.lang !== 'en') c.push(ck('rtl', 'captions', 'Urdu right-to-left', plan.rtl ? 'pass' : 'fail', plan.rtl ? 'Right-to-left captions on.' : 'Urdu text needs right-to-left captions.'));
    // Storytelling (structure only)
    const first = plan.scenes[0]; c.push(ck('hook', 'storytelling', 'Hook opens the video', first?.role === 'hook' && first.end <= 6 ? 'pass' : 'warn', first ? `Opening scene "${first.role}" lasts ${first.end.toFixed(1)} s.` : 'No scenes.'));
    c.push(ck('arc', 'storytelling', 'Beginning, body and close', plan.scenes.some((s) => s.role === 'conclusion' || s.role === 'cta') && plan.scenes.some((s) => ['explain', 'data', 'proof', 'intro'].includes(s.role)) ? 'pass' : 'warn', 'Needs body scenes and a closing or call to action.'));
    const rep = plan.scenes.some((s, i) => i > 0 && s.visual.kind === plan.scenes[i - 1].visual.kind && s.visual.query && s.visual.query === plan.scenes[i - 1].visual.query && s.visual.kind !== 'kinetic-text'); c.push(ck('repeat', 'storytelling', 'No repeated visuals', rep ? 'warn' : 'pass', rep ? 'Two neighbouring scenes use the same visual.' : 'Neighbouring scenes use different visuals.'));
    const bad = plan.scenes.some((s) => s.visual.kind === 'chart' && s.visual.dataPolicy !== 'real-source-only'); c.push(ck('no-fake-data', 'storytelling', 'Charts use real data only', bad ? 'fail' : 'pass', 'Chart scenes must read from a real data source.', true));
    // Branding
    const last = plan.scenes[plan.scenes.length - 1]; c.push(ck('brand-outro', 'branding', 'Brand sign-off', last?.role === 'brand' ? 'pass' : 'warn', last?.role === 'brand' ? 'Brand scene closes the video.' : 'No brand scene at the end.'));
    c.push(ck('watermark', 'branding', 'Watermark', plan.brand.watermark ? 'pass' : 'warn', plan.brand.watermark ? 'Watermark on.' : 'Watermark off.'));
  }
  const cats = {} as QcReport['categories']; (Object.keys(WEIGHTS) as Category[]).forEach((k) => {
    const list = c.filter((x) => x.category === k); if (!list.length) { cats[k] = { weight: WEIGHTS[k], measured: false, score: null }; return; }
    const pen = list.reduce((a, x) => a + (x.status === 'fail' ? (x.critical ? 60 : 30) : x.status === 'warn' ? 10 : 0), 0); cats[k] = { weight: WEIGHTS[k], measured: true, score: Math.max(0, 100 - pen) };
  });
  const mw = (Object.keys(cats) as Category[]).filter((k) => cats[k].measured).reduce((a, k) => a + WEIGHTS[k], 0);
  const score = mw ? Math.round((Object.keys(cats) as Category[]).filter((k) => cats[k].measured).reduce((a, k) => a + WEIGHTS[k] * (cats[k].score as number), 0) / mw) : 0;
  const blockers = c.filter((x) => x.critical).map((x) => `${x.label}: ${x.detail}`);
  const decision = blockers.length ? 'blocked' : score >= THRESHOLD && mw >= MIN_COVERAGE && !c.some((x) => x.status === 'fail') ? 'approve' : 'review';
  return { score, threshold: THRESHOLD, coverage: mw, decision, categories: cats, checks: c, blockers, calibrated: false, metrics,
    note: `Score covers ${mw}% of the scale; categories without a plan are not measured. It is not calibrated against human-reviewed videos yet, so use it as a gate for technical problems, not as a judgement of artistry.` };
}

function runFfmpeg(args: string[], ms: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let keep = ''; let tail = '';
    const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('analysis timed out')); }, ms);
    p.stderr.on('data', (d) => { tail += String(d); const lines = tail.split('\n'); tail = lines.pop() || ''; for (const l of lines) if (/detect|volume|LUFS|Peak|Duration:|Stream #|Summary|I:/.test(l)) keep += l + '\n'; });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => { clearTimeout(t); keep += tail + '\n'; code === 0 || keep.includes('LUFS') ? resolve(keep) : reject(new Error(keep.trim().slice(-200) || `ffmpeg exited ${code}`)); });
  });
}
let bin = 'ffmpeg';
async function ensureBin() { try { const m: any = await import('ffmpeg-static'); const p = m.default || m; if (typeof p === 'string' && p) bin = p; } catch { /* PATH */ } }

export async function analyzeFile(file: string): Promise<Metrics> {
  await ensureBin();
  const err = await runFfmpeg(['-hide_banner', '-nostats', '-loglevel', 'info', '-threads', '1', '-filter_threads', '1', '-i', file,
    '-vf', 'scale=-2:360,blackdetect=d=0.4:pix_th=0.10,freezedetect=n=-60dB:d=2', '-af', 'silencedetect=n=-40dB:d=0.8,volumedetect,ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], 240_000);
  return parseAnalysis(err);
}
export async function analyzeBuffer(data: Buffer, ext = 'mp4'): Promise<Metrics> {
  const f = join(tmpdir(), `pp-qc-${randomUUID()}.${ext === 'webm' ? 'webm' : 'mp4'}`); await writeFile(f, data);
  try { return await oneAtATime(() => analyzeFile(f)); } finally { unlink(f).catch(() => {}); }
}
/** Fixes the problems that can be fixed without touching the picture: copies the video untouched and re-masters the sound (loudness + peak limiter). */
export async function repairAudio(data: Buffer, ext = 'mp4'): Promise<Buffer> {
  await ensureBin(); const id = randomUUID(); const inp = join(tmpdir(), `pp-rep-in-${id}.${ext === 'webm' ? 'webm' : 'mp4'}`); const out = join(tmpdir(), `pp-rep-out-${id}.mp4`); await writeFile(inp, data);
  try {
    await oneAtATime(() => new Promise<void>((resolve, reject) => {
      const p = spawn(bin, ['-y', '-hide_banner', '-loglevel', 'error', '-threads', '1', '-i', inp, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-af', `${AUDIO_CHAIN},alimiter=limit=0.84:level=disabled`, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stdio: ['ignore', 'ignore', 'pipe'] });
      let e = ''; const t = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('repair timed out')); }, 240_000);
      p.stderr.on('data', (d) => { e += String(d).slice(0, 1500); }); p.on('error', reject); p.on('close', (c) => { clearTimeout(t); c === 0 ? resolve() : reject(new Error(e.trim().slice(-200) || `ffmpeg exited ${c}`)); });
    }));
    return await readFile(out);
  } finally { unlink(inp).catch(() => {}); unlink(out).catch(() => {}); }
}
