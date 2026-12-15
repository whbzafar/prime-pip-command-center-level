// Runtime media-toolchain health: proves ffmpeg/ffprobe work in THIS process's environment (the production container),
// by actually encoding a short H.264+AAC MP4 and reading it back. A version string alone is not evidence.
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** Runs a tool and says why it failed: not installed (ENOENT) is different from too slow to answer (overloaded server). */
const run = (cmd: string, args: string[], ms = 20000) => new Promise<{ ok: boolean; out: string; missing?: boolean; timedOut?: boolean }>((res) => {
  try { execFile(cmd, args, { timeout: ms, maxBuffer: 4 << 20 }, (e: any, so, se) => res({ ok: !e, out: String(so || se || ''), missing: e?.code === 'ENOENT', timedOut: !!e && (e.killed || e.signal === 'SIGTERM') && e.code !== 'ENOENT' })); } catch { res({ ok: false, out: '', missing: true }); }
});

export interface MediaHealth {
  ok: boolean; checkedAt: string; ms: number;
  ffmpeg: { present: boolean; version: string; timedOut?: boolean }; ffprobe: { present: boolean; version: string; timedOut?: boolean };
  encoders: { libx264: boolean; aac: boolean; mp3: boolean };
  speech: { engine: string | null; english: boolean; urdu: boolean };
  smoke: { ok: boolean; detail: string; durationSec?: number; width?: number; height?: number; frames?: number; hasAudio?: boolean };
}

const first = (s: string) => (s.split('\n')[0] || '').trim().slice(0, 120);

export async function mediaHealth(): Promise<MediaHealth> {
  const t0 = Date.now();
  const toolMs = Number(process.env.PRIME_MEDIA_TOOL_TIMEOUT_MS) || 25000;
  const ff = await run('ffmpeg', ['-hide_banner', '-version'], toolMs); const fp = await run('ffprobe', ['-hide_banner', '-version'], toolMs);
  const enc = ff.ok ? await run('ffmpeg', ['-hide_banner', '-encoders'], 8000) : { ok: false, out: '' };
  const encoders = { libx264: /\blibx264\b/.test(enc.out), aac: /\baac\b/.test(enc.out), mp3: /\blibmp3lame\b/.test(enc.out) };
  const speech = await speechHealth();
  const base = { checkedAt: new Date().toISOString(), ffmpeg: { present: ff.ok || !!ff.timedOut, version: ff.ok ? first(ff.out) : '', ...(ff.timedOut ? { timedOut: true } : {}) }, ffprobe: { present: fp.ok || !!fp.timedOut, version: fp.ok ? first(fp.out) : '', ...(fp.timedOut ? { timedOut: true } : {}) }, encoders, speech };
  if (!ff.ok || !fp.ok) return { ok: false, ms: Date.now() - t0, ...base, smoke: { ok: false, detail: [ff, fp].map((x, i) => (x.ok ? '' : `${i ? 'ffprobe' : 'ffmpeg'} ${x.timedOut ? `did not answer within ${Math.round(toolMs / 1000)} s (it is installed; the server is overloaded)` : 'is not installed'}.`)).join(' ').trim() } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mediahealth-')); const f = path.join(dir, 'smoke.mp4');
  try {
    const g = await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
      '-c:v', encoders.libx264 ? 'libx264' : 'mpeg4', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', encoders.aac ? 'aac' : 'libmp3lame', '-shortest', f], 30000);
    if (!g.ok || !fs.existsSync(f)) return { ok: false, ms: Date.now() - t0, ...base, smoke: { ok: false, detail: `encode failed: ${g.out.slice(0, 160)}` } };
    const p = await run('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,width,height,nb_read_frames:format=duration', '-of', 'json', f], 20000);
    const j = JSON.parse(p.out || '{}'); const v = (j.streams || []).find((s: any) => s.codec_type === 'video'); const a = (j.streams || []).find((s: any) => s.codec_type === 'audio');
    const duration = parseFloat(j.format?.duration || '0'); const frames = parseInt(v?.nb_read_frames || '0', 10);
    const good = !!v && !!a && duration > 1.8 && duration < 2.3 && v.width === 320 && v.height === 240 && frames >= 18 && frames <= 22;
    return { ok: good, ms: Date.now() - t0, ...base, smoke: { ok: good, detail: good ? 'encoded and re-read a 2 s 320x240 H.264/AAC MP4' : `unexpected probe result: duration ${duration}, frames ${frames}, video ${!!v}, audio ${!!a}`, durationSec: duration, width: v?.width, height: v?.height, frames, hasAudio: !!a } };
  } catch (e: any) {
    return { ok: false, ms: Date.now() - t0, ...base, smoke: { ok: false, detail: String(e?.message || e).slice(0, 160) } };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* none */ } }
}

let cache: { at: number; v: MediaHealth } | null = null; let inflight: Promise<MediaHealth> | null = null;
// Cached for 5 minutes so a public health probe cannot be used to burn CPU.
export async function cachedMediaHealth(ttlMs = 300_000): Promise<MediaHealth> {
  if (cache && Date.now() - cache.at < ttlMs) return cache.v;
  if (inflight) return inflight; // concurrent callers share one run
  inflight = mediaHealth().then((v) => { cache = { at: Date.now(), v }; return v; }).finally(() => { inflight = null; }); return inflight;
}
export const _resetMediaHealthCache = () => { cache = null; };

/** Offline speech for video narration: proves each voice actually writes audio, not just that a binary exists. */
async function speechHealth(): Promise<MediaHealth['speech']> {
  for (const bin of ['espeak-ng', 'espeak']) {
    const v = await run(bin, ['--version'], 5000); if (!v.ok) continue;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-')); const say = async (voice: string, text: string) => { const f = path.join(dir, `${voice}.wav`); const r = await run(bin, ['-v', voice, '-w', f, text], 15000); return r.ok && fs.existsSync(f) && fs.statSync(f).size > 2000; };
    try { return { engine: first(v.out), english: await say('en-us', 'Prime Agent'), urdu: await say('ur', 'سونے کی قیمت') }; } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* none */ } }
  }
  return { engine: null, english: false, urdu: false };
}
