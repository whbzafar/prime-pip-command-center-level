import { spawn } from "node:child_process";
import { containerMemory, setMediaActive } from "./runtimeMemory.js";
import { trimIdlePineWorkers } from "./pine/pineRunner.js";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

/* Final pass for recorded videos, done with ffmpeg (free, open source): H.264 + AAC MP4 that Instagram, Facebook, TikTok and
   YouTube accept, loudness set to the level short-video apps use (-14 LUFS), fast-start so it plays while loading. */

/** How much memory the container still has free (cgroup v2/v1), or null when it cannot be read. */
export function freeMemoryMb(): number | null {
  return containerMemory()?.free ?? null;
}
/** 1080 wide when there is room, 720 wide when memory is tight: a smaller picture is better than a crashed server. */
export const pickWidth = () => { const f = freeMemoryMb(); return f === null ? 720 : f < 190 ? 540 : f < 330 ? 720 : 1080; };

/** Studio sound for every video: rumble cut, light noise reduction, gentle level control, then short-video loudness (-14 LUFS). */
export const AUDIO_CHAIN = "highpass=f=70,afftdn=nr=8:nf=-45,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=160:makeup=2,loudnorm=I=-14:TP=-1.5:LRA=11";

export function ffmpegArgs(input: string, output: string, srt?: string, width = pickWidth(), audio = AUDIO_CHAIN): string[] {
  // Memory-lean on purpose: the host has 512 MB in total, shared with the app. One thread, no look-ahead, no B-frames and a single
  // reference frame keep the encoder around 100–150 MB, and the picture is capped at 1080 wide (the most Instagram/Facebook show).
  const vf = [`scale='min(${width},trunc(iw/2)*2)':-2:flags=lanczos`, "unsharp=3:3:0.35:3:3:0.0", "format=yuv420p"];
  if (srt) vf.unshift(`subtitles=${srt.replace(/\\/g, "/").replace(/:/g, "\\:")}:force_style='Fontsize=22,PrimaryColour=&H0000FFFF,Outline=2'`);
  return ["-y", "-hide_banner", "-loglevel", "error", "-threads", "1", "-filter_threads", "1", "-i", input, "-vf", vf.join(","), "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-profile:v", "high", "-level", "4.1",
    "-x264-params", "threads=1:rc-lookahead=0:bframes=0:ref=1:sync-lookahead=0", "-maxrate", "12M", "-bufsize", "12M",
    "-af", audio, "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-max_muxing_queue_size", "256", output];
}

/** Reads the first video/audio stream of a file from ffmpeg's own banner (ffprobe is not shipped with ffmpeg-static). */
export function parseProbe(banner: string): { vcodec?: string; acodec?: string; w?: number; h?: number; fps?: number } {
  const v = /Stream #\S+.*?Video: (\w+)[^\n]*?, (\d{2,5})x(\d{2,5})[^\n]*/.exec(banner); const a = /Stream #\S+.*?Audio: (\w+)/.exec(banner);
  const fps = v ? /(\d+(?:\.\d+)?) fps/.exec(v[0]) : null;
  return { vcodec: v?.[1], acodec: a?.[1], w: v ? Number(v[2]) : undefined, h: v ? Number(v[3]) : undefined, fps: fps ? Number(fps[1]) : undefined };
}
/** True when the picture is already H.264 at a size every platform takes: then only the sound is processed and the picture is copied, which is
 *  seconds instead of minutes, uses almost no memory and keeps the recorder's full-quality frames instead of re-compressing them. */
export function canCopyVideo(p: ReturnType<typeof parseProbe>): boolean {
  return p.vcodec === "h264" && !!p.w && !!p.h && p.w <= 1920 && p.h <= 1920 && (p.fps === undefined || (p.fps >= 20 && p.fps <= 61));
}
export function copyArgs(input: string, output: string, audio = AUDIO_CHAIN): string[] {
  return ["-y", "-hide_banner", "-loglevel", "error", "-threads", "1", "-i", input, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-af", audio, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", output];
}
async function probe(bin: string, file: string): Promise<ReturnType<typeof parseProbe>> {
  return new Promise((resolve) => {
    let err = ""; const p = spawn(bin, ["-hide_banner", "-i", file], { stdio: ["ignore", "ignore", "pipe"] });
    const t = setTimeout(() => { p.kill("SIGKILL"); resolve({}); }, 15_000);
    p.stderr.on("data", (d) => { err += String(d).slice(0, 6000); }); p.on("error", () => { clearTimeout(t); resolve({}); });
    p.on("close", () => { clearTimeout(t); resolve(parseProbe(err)); });
  });
}
function run(bin: string, args: string[], ms: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] }); let err = "";
    const t = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("ffmpeg timed out")); }, ms);
    p.stderr.on("data", (d) => { err = (err + String(d)).slice(-16_000); });
    p.on("error", (e) => { clearTimeout(t); reject(e); });
    p.on("close", (c) => { clearTimeout(t); c === 0 ? resolve(err) : reject(new Error(err.trim().slice(-300) || `ffmpeg exited ${c}`)); });
  });
}
const STUDIO_EQ = 'highpass=f=55,acompressor=threshold=-18dB:ratio=1.4:attack=10:release=180';
const STUDIO_LEVEL = 'loudnorm=I=-14:TP=-1.5:LRA=9';
export function studioAudioFilter(log: string): string {
  const match = /\{\s*"input_i"[\s\S]*?\}/.exec(log);
  if (match) {
    try {
      const values = JSON.parse(match[0]);
      const mapping = { measured_I: 'input_i', measured_TP: 'input_tp', measured_LRA: 'input_lra', measured_thresh: 'input_thresh', offset: 'target_offset' };
      const numbers = Object.entries(mapping).map(([key, src]) => [key, Number(values[src])] as const);
      if (numbers.every(([, value]) => Number.isFinite(value))) {
        return STUDIO_EQ + ',' + STUDIO_LEVEL + ':linear=true:' + numbers.map(([key, value]) => key + '=' + value).join(':');
      }
    } catch { /* Use dynamic normalization if measurement is unavailable. */ }
  }
  return STUDIO_EQ + ',' + STUDIO_LEVEL;
}
/** Copy compatible picture streams to preserve detail. Re-encode only when needed. */
async function convert(inp: string, out: string, ms: number, studio = false): Promise<void> {
  const bin = await ffmpegPath();
  const info = await probe(bin, inp);
  let audio = AUDIO_CHAIN;
  if (studio && info.acodec) {
    const log = await run(bin, ['-hide_banner', '-nostats', '-v', 'info', '-threads', '1', '-i', inp, '-vn', '-af',
      STUDIO_EQ + ',' + STUDIO_LEVEL + ':print_format=json', '-f', 'null', '-'], 40_000).catch(() => '');
    audio = studioAudioFilter(log);
  }
  if (canCopyVideo(info)) { try { await run(bin, copyArgs(inp, out, audio), ms); return; } catch { await unlink(out).catch(() => {}); } }
  await run(bin, ffmpegArgs(inp, out, undefined, pickWidth(), audio), ms);
}

/** Only one conversion at a time, so two recordings can never double the memory use. */
let encodeQueue: Promise<unknown> = Promise.resolve();
let mediaCount = 0;
export function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  if (mediaCount >= 2) return Promise.reject(new Error('Video processing is busy. Keep your original recording and try again in a moment.'));
  mediaCount++;
  const result = encodeQueue.then(async () => {
    setMediaActive(true);
    try {
      await trimIdlePineWorkers();
      const memory = containerMemory();
      if (memory && memory.limit <= 768 && memory.free < 145) {
        throw new Error('Video processing is paused while the server is busy. Your original recording is still available.');
      }
      return await fn();
    } finally {
      mediaCount--;
      setMediaActive(false);
    }
  });
  encodeQueue = result.catch(() => undefined);
  return result;
}

async function ffmpegPath(): Promise<string> {
  try { const m: any = await import("ffmpeg-static"); const p = m.default || m; if (typeof p === "string" && p) return p; } catch { /* use PATH */ }
  return "ffmpeg";
}

export async function finishVideo(data: Buffer, ext = "webm"): Promise<Buffer> {
  return oneAtATime(() => finishVideoNow(data, ext));
}
async function finishVideoNow(data: Buffer, ext: string): Promise<Buffer> {
  const id = randomUUID(); const inp = join(tmpdir(), `pp-in-${id}.${ext === "mp4" ? "mp4" : "webm"}`); const out = join(tmpdir(), `pp-out-${id}.mp4`);
  await writeFile(inp, data);
  try { await convert(inp, out, 240_000); return await readFile(out); }
  finally { unlink(inp).catch(() => {}); unlink(out).catch(() => {}); }
}

/** Same conversion working on files (no big buffers in memory). */
export async function finishFile(inp: string, out: string, studio = false): Promise<void> {
  return oneAtATime(() => convert(inp, out, studio ? 480_000 : 600_000, studio));
}
