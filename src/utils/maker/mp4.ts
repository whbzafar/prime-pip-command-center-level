/**
 * Puts encoded pictures and sound into an MP4 file that phones, YouTube, TikTok and WhatsApp accept. The browser's own encoder does the
 * hard part (H.264 and AAC where it has them); this file writes the container around it, with the index in front so it plays at once.
 */
export interface Sample { data: Uint8Array; /** Microseconds. */ duration: number; key: boolean }
export interface VideoTrack { codec: 'avc1' | 'vp09'; width: number; height: number; /** avcC or vpcC content. */ config: Uint8Array; samples: Sample[] }
export interface AudioTrack { codec: 'mp4a' | 'Opus'; rate: number; channels: number; config: Uint8Array; samples: Sample[] }

const cat = (parts: (Uint8Array | number[])[]) => { const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const u16 = (n: number) => [(n >> 8) & 255, n & 255]; const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; const txt = (s: string) => [...s].map((c) => c.charCodeAt(0));
const box = (type: string, ...parts: (Uint8Array | number[])[]) => { const body = cat(parts); return cat([u32(body.length + 8), txt(type), body]); };
const full = (type: string, version: number, flags: number, ...parts: (Uint8Array | number[])[]) => box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32); const MOVIE = 1000;

/** Which parameters a VP9 stream has; used only where the browser cannot write H.264. */
export const vpcC = () => Uint8Array.from([1, 0, 0, 0, 0, 10, 0x82, 1, 1, 1, 0, 0]);
const descriptor = (tag: number, body: number[]): number[] => [tag, 0x80, 0x80, 0x80, body.length, ...body];

function table(samples: Sample[], scale: number) {
  const ticks: number[] = []; let time = 0, done = 0; for (const s of samples) { time += s.duration; const end = Math.round((time * scale) / 1e6); ticks.push(Math.max(1, end - done)); done += ticks[ticks.length - 1]; }
  const runs: number[][] = []; for (const t of ticks) { const l = runs[runs.length - 1]; if (l && l[1] === t) l[0]++; else runs.push([1, t]); } return { runs, total: done };
}

export function writeMp4(video: VideoTrack | null, audio: AudioTrack | null): Uint8Array {
  const tracks = [video && { kind: 'v' as const, t: video, scale: 90_000 }, audio && { kind: 'a' as const, t: audio, scale: audio.rate }].filter((x): x is NonNullable<typeof x> => !!x && x.t.samples.length > 0); if (!tracks.length) throw new Error('The video has no pictures.');
  // Pictures and sound lie next to each other in pieces of about half a second.
  const pieces: { track: number; from: number; to: number; at: number }[] = []; const next = tracks.map(() => ({ i: 0, time: 0 }));
  for (;;) { let k = -1; next.forEach((n, i) => { if (n.i < tracks[i].t.samples.length && (k < 0 || n.time < next[k].time)) k = i; }); if (k < 0) break; const n = next[k], s = tracks[k].t.samples, from = n.i, stop = n.time + 500_000; while (n.i < s.length && n.time < stop) n.time += s[n.i++].duration; pieces.push({ track: k, from, to: n.i, at: 0 }); }
  const build = (base: number) => {
    let at = base; for (const p of pieces) { p.at = at; for (let i = p.from; i < p.to; i++) at += tracks[p.track].t.samples[i].data.length; }
    const traks = tracks.map((x, k) => {
      const { runs, total } = table(x.t.samples, x.scale); const long = Math.round((total * MOVIE) / x.scale); const mine = pieces.filter((p) => p.track === k); const v = x.kind === 'v' ? (x.t as VideoTrack) : null, a = v ? null : (x.t as AudioTrack);
      const entry = v ? box(v.codec, [0, 0, 0, 0, 0, 0, 0, 1], new Uint8Array(16), u16(v.width), u16(v.height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255], v.codec === 'avc1' ? box('avcC', v.config) : box('vpcC', v.config))
        : box(a!.codec, [0, 0, 0, 0, 0, 0, 0, 1], new Uint8Array(8), u16(a!.channels), u16(16), u32(0), u32(a!.rate * 65536), a!.codec === 'mp4a' ? full('esds', 0, 0, descriptor(3, [0, 1, 0, ...descriptor(4, [0x40, 0x15, 0, 0, 0, ...u32(192_000), ...u32(128_000), ...descriptor(5, [...a!.config])]), ...descriptor(6, [2])])) : box('dOps', opusBox(a!)));
      const keys = x.t.samples.flatMap((s, i) => (s.key ? [i + 1] : [])); const chunks: number[][] = []; mine.forEach((p, i) => { const n = p.to - p.from; if (!chunks.length || chunks[chunks.length - 1][1] !== n) chunks.push([i + 1, n, 1]); });
      return box('trak', full('tkhd', 0, 3, u32(0), u32(0), u32(k + 1), u32(0), u32(long), new Uint8Array(8), u16(0), u16(0), u16(v ? 0 : 0x100), u16(0), MATRIX, u32(v ? v.width * 65536 : 0), u32(v ? v.height * 65536 : 0)),
        box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(x.scale), u32(total), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), txt(v ? 'vide' : 'soun'), new Uint8Array(12), txt(v ? 'Video' : 'Sound'), [0]),
          box('minf', v ? full('vmhd', 0, 1, new Uint8Array(8)) : full('smhd', 0, 0, new Uint8Array(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
            box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(runs.length), runs.flat().flatMap(u32)), ...(v && keys.length < x.t.samples.length ? [full('stss', 0, 0, u32(keys.length), keys.flatMap(u32))] : []),
              full('stsc', 0, 0, u32(chunks.length), chunks.flat().flatMap(u32)), full('stsz', 0, 0, u32(0), u32(x.t.samples.length), x.t.samples.flatMap((s) => u32(s.data.length))), full('stco', 0, 0, u32(mine.length), mine.flatMap((p) => u32(p.at)))))));
    });
    const longest = Math.max(...tracks.map((x) => Math.round((table(x.t.samples, x.scale).total * MOVIE) / x.scale)));
    return box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(MOVIE), u32(longest), u32(0x10000), u16(0x100), new Uint8Array(10), MATRIX, new Uint8Array(24), u32(tracks.length + 1)), ...traks);
  };
  const head = box('ftyp', txt('isom'), u32(512), txt('isomiso2'), txt(video?.codec === 'avc1' ? 'avc1' : 'iso6'), txt('mp41')); const size = pieces.reduce((s, p) => { for (let i = p.from; i < p.to; i++) s += tracks[p.track].t.samples[i].data.length; return s; }, 0);
  const moov = build(head.length + build(0).length + 8); return cat([head, moov, u32(size + 8), txt('mdat'), ...pieces.flatMap((p) => tracks[p.track].t.samples.slice(p.from, p.to).map((s) => s.data))]);
}
/** The browser gives the Ogg header of Opus; MP4 wants the same numbers the other way round. */
function opusBox(a: AudioTrack): number[] { const c = a.config; const pre = c.length >= 12 ? c[10] | (c[11] << 8) : 312; return [0, a.channels, ...u16(pre), ...u32(a.rate), 0, 0, 0]; }

/** Encodes frame by frame. Waits when the encoder falls behind, so memory stays small. */
export class VideoMaker {
  private enc: VideoEncoder; private samples: Sample[] = []; private config: Uint8Array | null = null; private bad: unknown = null; private codec: 'avc1' | 'vp09';
  private constructor(readonly width: number, readonly height: number, readonly fps: number, private setup: VideoEncoderConfig) {
    this.codec = setup.codec.startsWith('avc1') ? 'avc1' : 'vp09'; const one = Math.round(1e6 / fps);
    this.enc = new VideoEncoder({ output: (c, m) => { const d = m?.decoderConfig?.description; if (d && !this.config) this.config = d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array((d as DataView).buffer.slice((d as DataView).byteOffset, (d as DataView).byteOffset + (d as DataView).byteLength)); const data = new Uint8Array(c.byteLength); c.copyTo(data); this.samples.push({ data, duration: one, key: c.type === 'key' }); }, error: (e) => { this.bad = e; } }); this.enc.configure(setup);
  }
  static async open(width: number, height: number, fps: number): Promise<VideoMaker> {
    if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot make video files. Use the newest Chrome or Edge.');
    const bitrate = Math.round(Math.max(1.2e6, Math.min(12e6, width * height * fps * 0.13)));
    for (const codec of [width * height > 1280 * 720 ? 'avc1.640033' : 'avc1.640028', 'avc1.42003e', 'avc1.42001f', 'vp09.00.40.08']) { const c: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, latencyMode: 'realtime', ...(codec.startsWith('avc1') ? { avc: { format: 'avc' as const } } : {}) }; if ((await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) return new VideoMaker(width, height, fps, c); }
    throw new Error('This browser has no video encoder for this size.');
  }
  async add(picture: CanvasImageSource, i: number) { if (this.bad) throw this.bad; const f = new VideoFrame(picture, { timestamp: Math.round((i * 1e6) / this.fps), duration: Math.round(1e6 / this.fps) }); this.enc.encode(f, { keyFrame: i % (this.fps * 2) === 0 }); f.close(); while (this.enc.encodeQueueSize > 6) { await pause(); if (this.bad) throw this.bad; } }
  async finish(sound?: { channels: Float32Array[]; rate: number }): Promise<Uint8Array> { await this.enc.flush(); if (this.bad) throw this.bad; this.enc.close(); const audio = sound ? await encodeSound(sound) : null; return writeMp4({ codec: this.codec, width: this.width, height: this.height, config: this.codec === 'avc1' ? this.config! : vpcC(), samples: this.samples }, audio); }
  stop() { if (this.enc.state !== 'closed') this.enc.close(); }
}
/** A pause that a hidden tab does not slow down. */
export const pause = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });

async function resample(s: { channels: Float32Array[]; rate: number }, rate: number) { const len = s.channels[0].length, ac = new OfflineAudioContext(s.channels.length, Math.max(1, Math.round((len * rate) / s.rate)), rate); const b = ac.createBuffer(s.channels.length, len, s.rate); s.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.start(); const r = await ac.startRendering(); return { rate, channels: s.channels.map((_, i) => r.getChannelData(i)) }; }

export async function encodeSound(given: { channels: Float32Array[]; rate: number }): Promise<AudioTrack> {
  if (typeof AudioEncoder === 'undefined') throw new Error('This browser cannot write sound into a video. Use the newest Chrome or Edge.'); let s = given; const n = Math.min(2, s.channels.length);
  for (const [codec, rate] of [['mp4a.40.2', s.rate], ['mp4a.40.2', 48_000], ['opus', 48_000]] as const) {
    const setup = { codec, sampleRate: rate, numberOfChannels: n, bitrate: 160_000 }; if (!(await AudioEncoder.isConfigSupported(setup).catch(() => null))?.supported) continue; if (rate !== s.rate) s = await resample(s, rate);
    const samples: Sample[] = []; let config = new Uint8Array(0), bad: unknown = null; const one = codec === 'opus' ? 20_000 : (1024 * 1e6) / rate;
    const enc = new AudioEncoder({ output: (c, m) => { const d = m?.decoderConfig?.description; if (d && !config.length) config = new Uint8Array(d instanceof ArrayBuffer ? d.slice(0) : (d as DataView).buffer.slice((d as DataView).byteOffset, (d as DataView).byteOffset + (d as DataView).byteLength)); const data = new Uint8Array(c.byteLength); c.copyTo(data); samples.push({ data, duration: one, key: true }); }, error: (e) => { bad = e; } });
    enc.configure(setup); const total = s.channels[0].length, size = 9600;
    for (let at = 0; at < total; at += size) { const len = Math.min(size, total - at); const data = new Float32Array(len * n); for (let c = 0; c < n; c++) data.set(s.channels[c].subarray(at, at + len), c * len); const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: len, numberOfChannels: n, timestamp: Math.round((at * 1e6) / rate), data }); enc.encode(a); a.close(); if (enc.encodeQueueSize > 20) await pause(); }
    await enc.flush(); enc.close(); if (bad) throw bad; return { codec: codec === 'opus' ? 'Opus' : 'mp4a', rate, channels: n, config, samples };
  }
  throw new Error('This browser has no encoder for the sound of the video.');
}
