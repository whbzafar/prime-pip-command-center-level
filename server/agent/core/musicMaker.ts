import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';

/**
 * MUSIC MAKER — original instrumental music on the CPU, written and performed here, sample by sample.
 *   plan (model, or rules from the mood words) → harmony from Roman-numeral chords → a seeded motif-based melody that
 *   lands on chord tones → bass, pad, Karplus–Strong plucked strings, drums with fills → stereo mix, reverb send,
 *   soft limiter, loudness normalisation → WAV + MP3 + a standard MIDI file of every part.
 *   Checked: length, not silent, no clipping, stereo, MIDI structure, MP3 decodes to the right length.
 * Instrumental only: singing voices need a vocal synthesis model, which this does not include.
 */
export interface Section { name: string; bars: number; chords: string[]; energy: number }
export interface Composition { title: string; bpm: number; key: number; mode: 'major' | 'minor'; sections: Section[]; instruments: { pad: boolean; bass: boolean; lead: boolean; pluck: boolean; drums: boolean }; mood: string }
export interface MusicResult { comp: Composition; engine: string; wav: Buffer; mp3?: Buffer; midi: Buffer; seconds: number; checks: Array<{ name: string; ok: boolean; detail: string }> }
export interface Note { t: number; d: number; m: number; v: number; inst: 'pad' | 'bass' | 'lead' | 'pluck' | 'kick' | 'snare' | 'hat' }

const SR = 44100; const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7);

// ---------- planning ----------
export function normaliseComposition(p: any, seconds: number): Composition {
  const mode: 'major' | 'minor' = p?.mode === 'minor' ? 'minor' : 'major'; const bpm = Math.round(clamp(Number(p?.bpm) || 100, 60, 180)); const key = Math.round(clamp(Number(p?.key) || 57, 45, 62));
  let sections: Section[] = (Array.isArray(p?.sections) ? p.sections : []).slice(0, 8).map((s: any) => ({ name: String(s?.name || 'part').slice(0, 20), bars: Math.round(clamp(Number(s?.bars) || 4, 1, 32)), chords: (Array.isArray(s?.chords) ? s.chords : []).map((c: any) => String(c).trim()).filter((c: string) => /^(b?)(vii|iii|ii|iv|vi|v|i)(7|°|o)?$/i.test(c)).slice(0, 16), energy: clamp(Number(s?.energy) ?? 0.5, 0, 1) })).filter((s: Section) => s.chords.length);
  if (!sections.length) sections = [{ name: 'main', bars: 8, chords: mode === 'major' ? ['I', 'V', 'vi', 'IV'] : ['i', 'VI', 'III', 'VII'], energy: 0.6 }];
  const barSec = (60 / bpm) * 4; const want = Math.max(1, Math.round(clamp(seconds, 10, 180) / barSec)); const have = sections.reduce((a, s) => a + s.bars, 0); const k = want / have;
  sections.forEach((s) => { s.bars = Math.max(1, Math.round(s.bars * k)); }); let diff = want - sections.reduce((a, s) => a + s.bars, 0); for (let i = sections.length - 1; diff !== 0 && i >= 0; i--) { const d = diff > 0 ? 1 : Math.max(-(sections[i].bars - 1), -1); sections[i].bars += d; diff -= d; if (i === 0 && diff !== 0) i = sections.length; }
  const ins = p?.instruments || {}; const on = (k2: string, def: boolean) => (typeof ins[k2] === 'boolean' ? ins[k2] : def);
  return { title: String(p?.title || 'Untitled').slice(0, 80), bpm, key, mode, sections, instruments: { pad: on('pad', true), bass: on('bass', true), lead: on('lead', true), pluck: on('pluck', true), drums: on('drums', true) }, mood: String(p?.mood || '').slice(0, 40) };
}
export function planFromMood(text: string, seconds = 45): Composition {
  const t = text.toLowerCase(); const sad = /\b(sad|melanchol|emotional|dark|night|rain|lonely|calm|chill|lofi|lo-fi|ambient|relax|meditat|sleep)\b/.test(t); const epic = /\b(epic|cinematic|trailer|powerful|intense|battle|hype)\b/.test(t); const happy = /\b(happy|upbeat|joy|fun|bright|summer|dance|motivat|success|win|energetic|corporate)\b/.test(t);
  const chill = /\b(lofi|lo-fi|chill|relax|calm|ambient|meditat|sleep|study)\b/.test(t);
  const mode = sad || epic ? 'minor' : 'major'; const bpm = chill ? 78 : epic ? 96 : happy ? 120 : sad ? 72 : 104;
  const verse = mode === 'major' ? ['I', 'V', 'vi', 'IV'] : ['i', 'VI', 'III', 'VII']; const chorus = mode === 'major' ? ['IV', 'V', 'iii', 'vi'] : ['VI', 'VII', 'i', 'i'];
  return normaliseComposition({ title: text.replace(/^(make|create|compose|generate)\s+(me\s+)?(an?\s+)?/i, '').slice(0, 60) || 'Prime track', bpm, key: mode === 'minor' ? 57 : 60, mode, mood: chill ? 'chill' : epic ? 'epic' : sad ? 'calm' : happy ? 'upbeat' : 'neutral',
    sections: [{ name: 'intro', bars: 2, chords: verse, energy: 0.25 }, { name: 'verse', bars: 4, chords: verse, energy: chill ? 0.4 : 0.5 }, { name: 'chorus', bars: 4, chords: chorus, energy: chill ? 0.55 : epic ? 0.95 : 0.85 }, { name: 'outro', bars: 2, chords: verse, energy: 0.2 }],
    instruments: { pad: true, bass: true, lead: !chill || true, pluck: true, drums: !/\b(ambient|sleep|meditat)\b/.test(t) } }, seconds);
}

// ---------- arrangement ----------
function chordNotes(c: Composition, roman: string, octave = 0): number[] {
  const m = roman.match(/^(b?)(vii|iii|ii|iv|vi|v|i)(7|°|o)?$/i)!; const deg = ROMAN[m[2].toLowerCase()] - 1; const sc = SCALES[c.mode]; const flat = m[1] ? -1 : 0;
  const tone = (d: number) => c.key + octave * 12 + sc[d % 7] + 12 * Math.floor(d / 7) + flat; const ns = [tone(deg), tone(deg + 2), tone(deg + 4)]; if (m[3] === '7') ns.push(tone(deg + 6)); return ns;
}
export function arrange(c: Composition): { notes: Note[]; seconds: number } {
  const r = rng(hash(c.title + c.bpm + c.mode)); const beat = 60 / c.bpm; const bar = beat * 4; const notes: Note[] = []; const sc = SCALES[c.mode]; let t0 = 0;
  const cells = [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 1, 1], [0.75, 0.25, 1, 0.5, 0.5, 1], [2, 1, 1]];
  const motif = Array.from({ length: 2 }, () => { const cell = cells[Math.floor(r() * cells.length)]; return cell.map((d) => ({ d, step: Math.floor(r() * 5) - 2 })); });
  const scaleNote = (base: number, degShift: number) => { let d = sc.findIndex((x) => x === ((base - c.key) % 12 + 12) % 12); if (d < 0) d = 0; const o = Math.floor((base - c.key) / 12); const n = d + degShift; return c.key + 12 * (o + Math.floor(n / 7)) + sc[((n % 7) + 7) % 7]; };
  for (const [si, s] of c.sections.entries()) {
    const e = s.energy;
    for (let b = 0; b < s.bars; b++) {
      const chord = s.chords[b % s.chords.length]; const tri = chordNotes(c, chord); const bt = t0 + b * bar; const lastBar = b === s.bars - 1;
      if (c.instruments.pad) for (const n of tri) notes.push({ t: bt, d: bar * 1.02, m: n, v: 0.22 + 0.18 * e, inst: 'pad' });
      if (c.instruments.bass) { const root = tri[0] - 24; const pat = e > 0.7 ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : e > 0.4 ? [0, 1.5, 2, 3] : [0, 2]; pat.forEach((p, k) => notes.push({ t: bt + p * beat, d: beat * (e > 0.7 ? 0.45 : 0.9), m: root + (e > 0.7 && k % 4 === 3 ? 12 : 0), v: 0.75, inst: 'bass' })); }
      if (c.instruments.pluck && e > 0.3) { const arp = [tri[0], tri[1], tri[2], tri[1] + 12, tri[2], tri[1]]; const step = e > 0.75 ? 0.25 : 0.5; for (let k = 0; k < 4 / step; k++) notes.push({ t: bt + k * step * beat, d: beat, m: arp[k % arp.length] + 12, v: 0.32 + 0.2 * e * (k % 2 ? 0.6 : 1), inst: 'pluck' }); }
      if (c.instruments.lead && e >= 0.45 && s.name !== 'intro' && s.name !== 'outro') {
        const phrase = motif[b % 2]; let p = bt; let cur = tri[(b + si) % 3] + 12; const cadence = lastBar && b % 2 === 1;
        phrase.forEach((x, k) => { if (k === 0) cur = tri[0] + 12 + (si % 2 ? 7 : 0) > c.key + 26 ? tri[0] + 12 : tri[0] + 12; else cur = scaleNote(cur, x.step); const strong = Math.abs(((p - bt) / beat) % 2) < 0.01; if (strong) { const ct = [tri[0] + 12, tri[1] + 12, tri[2] + 12]; cur = ct.reduce((a, q) => (Math.abs(q - cur) < Math.abs(a - cur) ? q : a), ct[0]); } if (cadence && k === phrase.length - 1) cur = c.key + 12; cur = clamp(cur, c.key + 7, c.key + 28); notes.push({ t: p, d: x.d * beat * 0.92, m: cur, v: 0.5 + 0.2 * e, inst: 'lead' }); p += x.d * beat; });
      }
      if (c.instruments.drums && e > 0.2) {
        for (let k = 0; k < 4; k++) { if (k === 0 || k === 2 || (e > 0.8 && k === 3 && b % 2)) notes.push({ t: bt + k * beat, d: 0.3, m: 36, v: 0.95, inst: 'kick' }); if (e > 0.35 && (k === 1 || k === 3)) notes.push({ t: bt + k * beat, d: 0.2, m: 38, v: 0.7, inst: 'snare' }); }
        const hs = e > 0.75 ? 0.25 : 0.5; for (let k = 0; k < 4 / hs; k++) notes.push({ t: bt + k * hs * beat, d: 0.05, m: 42, v: (k % 2 ? 0.25 : 0.4) * (0.6 + 0.4 * e), inst: 'hat' });
        if (lastBar && e > 0.4 && si < c.sections.length - 1) for (let k = 0; k < 4; k++) notes.push({ t: bt + 3 * beat + k * beat / 4, d: 0.15, m: 38, v: 0.45 + 0.1 * k, inst: 'snare' });
      }
    }
    t0 += s.bars * bar;
  }
  const end = t0 + 1.5; const last = c.sections[c.sections.length - 1]; const fin = chordNotes(c, last.chords[0]); if (c.instruments.pad) fin.forEach((n) => notes.push({ t: t0, d: 1.4, m: n, v: 0.25, inst: 'pad' }));
  return { notes, seconds: Math.round(end * 100) / 100 };
}

// ---------- synthesis ----------
const TABLE = 2048; const mk = (f: (ph: number) => number) => { const a = new Float32Array(TABLE + 1); for (let i = 0; i <= TABLE; i++) a[i] = f(i / TABLE); return a; };
const SAW = mk((p) => { let s = 0; for (let n = 1; n <= 14; n++) s += Math.sin(2 * Math.PI * n * p) / n; return s * 0.55; }); const TRI = mk((p) => { let s = 0; for (let n = 1; n <= 9; n += 2) s += ((n % 4 === 1 ? 1 : -1) * Math.sin(2 * Math.PI * n * p)) / (n * n); return s * 0.81; }); const SIN = mk((p) => Math.sin(2 * Math.PI * p));
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const look = (tab: Float32Array, ph: number) => { const x = (ph - Math.floor(ph)) * TABLE; const i = x | 0; const f = x - i; return tab[i] + (tab[i + 1] - tab[i]) * f; };
const PAN: Record<Note['inst'], number> = { pad: 0, bass: 0, lead: 0.12, pluck: -0.25, kick: 0, snare: 0.05, hat: 0.3 }; const SEND: Record<Note['inst'], number> = { pad: 0.45, bass: 0.02, lead: 0.3, pluck: 0.35, kick: 0.03, snare: 0.2, hat: 0.08 };
function voice(n: Note, L: Float32Array, R: Float32Array, RL: Float32Array, noise: () => number, idx: number) {
  const s0 = Math.floor(n.t * SR); const len = Math.floor((n.d + (n.inst === 'pad' ? 0.9 : n.inst === 'lead' ? 0.25 : n.inst === 'pluck' ? 1.2 : 0.05)) * SR); const f = hz(n.m); const gl = Math.cos((PAN[n.inst] + 1) * Math.PI / 4) * n.v, gr = Math.sin((PAN[n.inst] + 1) * Math.PI / 4) * n.v; const send = SEND[n.inst];
  let ks: Float32Array | null = null; let kp = 0; if (n.inst === 'pluck') { const p = Math.max(2, Math.round(SR / f)); ks = new Float32Array(p); for (let i = 0; i < p; i++) ks[i] = noise() * 2 - 1; }
  let hp = 0, last = 0; const det = idx % 2 ? 1.004 : 0.996;
  for (let i = 0; i < len && s0 + i < L.length; i++) {
    const t = i / SR; let x = 0;
    switch (n.inst) {
      case 'pad': { const a = Math.min(1, t / 0.45) * (t > n.d ? Math.exp(-(t - n.d) / 0.35) : 1); x = a * 0.33 * (look(SAW, f * t) + look(SAW, f * det * t) + 0.6 * look(TRI, f * 0.5 * t)) * 0.5; break; }
      case 'bass': { const a = Math.min(1, t / 0.008) * (t > n.d ? Math.exp(-(t - n.d) / 0.03) : Math.exp(-t / 1.2)); x = a * (look(SIN, f * t) + 0.25 * look(TRI, f * t)); break; }
      case 'lead': { const vib = 1 + (t > 0.15 ? 0.004 * Math.sin(2 * Math.PI * 5.2 * t) : 0); const a = Math.min(1, t / 0.02) * (t > n.d ? Math.exp(-(t - n.d) / 0.08) : 0.85 + 0.15 * Math.exp(-t / 0.3)); x = a * 0.6 * (look(TRI, f * vib * t) + 0.18 * look(SAW, f * vib * t)); break; }
      case 'pluck': { const y = ks![kp]; const nx = ks![(kp + 1) % ks!.length]; ks![kp] = 0.4985 * (y + nx); kp = (kp + 1) % ks!.length; x = y * 0.7; break; }
      case 'kick': { const fr = 45 + 75 * Math.exp(-t / 0.03); hp += fr / SR; x = Math.exp(-t / 0.28) * Math.sin(2 * Math.PI * hp) + (t < 0.004 ? (noise() - 0.5) * 0.6 : 0); break; }
      case 'snare': { const nz = noise() * 2 - 1; const h = nz - last; last = nz; x = Math.exp(-t / 0.12) * (0.45 * h + 0.4 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.05)); break; }
      case 'hat': { const nz = noise() * 2 - 1; const h = nz - last; last = nz; x = Math.exp(-t / 0.03) * h * 0.3; break; }
    }
    L[s0 + i] += x * gl; R[s0 + i] += x * gr; if (send) RL[s0 + i] += x * send * n.v;
  }
}
function reverb(inp: Float32Array, seed: number): Float32Array { const out = new Float32Array(inp.length); const combs = [1557, 1617, 1491, 1422].map((d) => ({ b: new Float32Array(d + seed), i: 0, s: 0 })); const aps = [225, 556].map((d) => ({ b: new Float32Array(d + seed), i: 0 }));
  for (let n = 0; n < inp.length; n++) { let y = 0; for (const c of combs) { const o = c.b[c.i]; c.s = o * 0.8 + c.s * 0.2; c.b[c.i] = inp[n] + c.s * 0.78; c.i = (c.i + 1) % c.b.length; y += o; } y *= 0.25; for (const a of aps) { const o = a.b[a.i]; const v = y + o * 0.5; a.b[a.i] = v; a.i = (a.i + 1) % a.b.length; y = o - v * 0.5; } out[n] = y; } return out; }
const tick = () => new Promise<void>((r) => setImmediate(r));
/** Renders and masters the mix. An optional mono vocal (44.1 kHz) is placed in the centre with a little reverb. */
export async function render(notes: Note[], seconds: number, vocal?: Float32Array): Promise<{ L: Float32Array; R: Float32Array }> {
  const n = Math.ceil(seconds * SR); const L = new Float32Array(n), R = new Float32Array(n), RS = new Float32Array(n); const noise = rng(12345);
  for (let i = 0; i < notes.length; i++) { voice(notes[i], L, R, RS, noise, i); if (i % 120 === 119) await tick(); }
  if (vocal) for (let i = 0; i < Math.min(n, vocal.length); i++) { L[i] += vocal[i] * 0.71; R[i] += vocal[i] * 0.71; RS[i] += vocal[i] * 0.22; }
  await tick(); const wl = reverb(RS, 0); await tick(); const wr = reverb(RS, 23); await tick();
  let sq = 0; for (let i = 0; i < n; i++) { L[i] = L[i] + wl[i] * 0.9; R[i] = R[i] + wr[i] * 0.9; sq += L[i] * L[i] + R[i] * R[i]; }
  // gentle master low-pass (one pole, about 11 kHz) so cymbals and noise do not sound harsh
  const a = Math.exp(-2 * Math.PI * 11000 / SR); let pl = 0, pr = 0; sq = 0; for (let i = 0; i < n; i++) { pl = (1 - a) * L[i] + a * pl; pr = (1 - a) * R[i] + a * pr; L[i] = pl; R[i] = pr; sq += pl * pl + pr * pr; }
  const rms = Math.sqrt(sq / (2 * n)) || 1; const g = 0.16 / rms; const fadeIn = Math.floor(0.02 * SR), fadeOut = Math.floor(1.2 * SR);
  for (let i = 0; i < n; i++) { const env = Math.min(1, i / fadeIn) * Math.min(1, (n - i) / fadeOut); L[i] = Math.tanh(L[i] * g * 1.15) * 0.93 * env; R[i] = Math.tanh(R[i] * g * 1.15) * 0.93 * env; }
  return { L, R };
}
export function wav(L: Float32Array, R: Float32Array): Buffer { const n = L.length; const b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); } return b; }

// ---------- MIDI ----------
export function midi(notes: Note[], bpm: number): Buffer {
  const PPQ = 480; const tps = (bpm / 60) * PPQ; const vlq = (v: number) => { const o = [v & 0x7f]; while ((v >>= 7)) o.unshift((v & 0x7f) | 0x80); return o; };
  const track = (evs: Array<{ t: number; b: number[] }>, name: string) => { evs.sort((a, b) => a.t - b.t || (a.b[0] & 0xf0) - (b.b[0] & 0xf0)); const out: number[] = [0, 0xff, 0x03, name.length, ...Buffer.from(name)]; let last = 0; for (const e of evs) { out.push(...vlq(Math.max(0, e.t - last)), ...e.b); last = e.t; } out.push(0, 0xff, 0x2f, 0); const h = Buffer.alloc(8); h.write('MTrk', 0); h.writeUInt32BE(out.length, 4); return Buffer.concat([h, Buffer.from(out)]); };
  const tempo = Math.round(60_000_000 / bpm); const t0 = track([{ t: 0, b: [0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] }, { t: 0, b: [0xff, 0x58, 0x04, 4, 2, 24, 8] }], 'Prime Agent');
  const parts: Array<[string, Note['inst'][], number, number]> = [['Lead', ['lead'], 0, 81], ['Pluck', ['pluck'], 1, 25], ['Pad', ['pad'], 2, 89], ['Bass', ['bass'], 3, 39], ['Drums', ['kick', 'snare', 'hat'], 9, 0]];
  const tracks = parts.map(([name, ins, ch, prog]) => { const evs: Array<{ t: number; b: number[] }> = ch === 9 ? [] : [{ t: 0, b: [0xc0 | ch, prog] }]; for (const n of notes.filter((x) => ins.includes(x.inst))) { const a = Math.round(n.t * tps), z = Math.max(a + 1, Math.round((n.t + n.d) * tps)); const vel = clamp(Math.round(n.v * 127), 1, 127); evs.push({ t: a, b: [0x90 | ch, n.m, vel] }, { t: z, b: [0x80 | ch, n.m, 0] }); } return track(evs, name); });
  const hd = Buffer.alloc(14); hd.write('MThd', 0); hd.writeUInt32BE(6, 4); hd.writeUInt16BE(1, 8); hd.writeUInt16BE(tracks.length + 1, 10); hd.writeUInt16BE(PPQ, 12); return Buffer.concat([hd, t0, ...tracks]);
}
export function checkMidi(b: Buffer) { try { if (b.toString('ascii', 0, 4) !== 'MThd') return { ok: false, tracks: 0, notes: 0 }; const nt = b.readUInt16BE(10); let o = 14, notes = 0; for (let i = 0; i < nt; i++) { if (b.toString('ascii', o, o + 4) !== 'MTrk') return { ok: false, tracks: i, notes }; const len = b.readUInt32BE(o + 4); const body = b.subarray(o + 8, o + 8 + len); for (let k = 0; k < body.length - 2; k++) if ((body[k] & 0xf0) === 0x90 && body[k + 2] > 0 && body[k + 1] < 128) notes++; o += 8 + len; } return { ok: o === b.length, tracks: nt, notes }; } catch { return { ok: false, tracks: 0, notes: 0 }; } }

// ---------- end to end ----------
const run = (cmd: string, args: string[], ms = 60_000) => new Promise<{ ok: boolean; out: string; err: string }>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 16 << 20 }, (e, so, se) => res({ ok: !e, out: String(so || ''), err: String(se || '') })); } catch { res({ ok: false, out: '', err: 'spawn failed' }); } });
const SCHEMA: Schema = { type: 'object', required: ['title', 'bpm', 'key', 'mode', 'sections'], properties: { title: { type: 'string' }, bpm: { type: 'number' }, key: { type: 'number' }, mode: { type: 'string', enum: ['major', 'minor'] }, mood: { type: 'string' }, sections: { type: 'array', maxItems: 8, items: { type: 'object', required: ['name', 'bars', 'chords', 'energy'], properties: { name: { type: 'string' }, bars: { type: 'number' }, chords: { type: 'array', items: { type: 'string' } }, energy: { type: 'number' } } } }, instruments: { type: 'object', additional: true } } };
const SYSTEM = 'You are a film and media composer. Plan an original instrumental piece. Return JSON {"title","bpm" (60–180),"key" (MIDI root 45–62, e.g. 57 = A),"mode":"major"|"minor","mood","sections":[{"name","bars","chords" (diatonic Roman numerals like I, V, vi, IV, ii7; one per bar, repeating),"energy" (0–1)}],"instruments":{"pad","bass","lead","pluck","drums" as booleans}}. Shape the energy like a real arrangement (intro → build → peak → resolve). Never imitate a specific existing song.';
export async function makeMusic(request: string, o: { router?: ModelRouter | null; seconds?: number; onStep?: (n: string, d: string) => void } = {}): Promise<MusicResult> {
  const say = o.onStep || (() => undefined); const req = request.trim().slice(0, 2000); if (req.length < 2) throw new Error('Describe the music.'); const seconds = clamp(o.seconds ?? 45, 10, 180); let comp: Composition | null = null; let engine = '';
  if (o.router && o.router.candidates({ prompt: req }).length) { say('Compose', 'asking the model for a structure'); try { const r = await o.router.route({ prompt: `Length about ${seconds} seconds. ${req}`, system: SYSTEM, schema: SCHEMA, difficulty: 'normal' }); comp = normaliseComposition(r.json, seconds); engine = r.model; } catch (e: any) { engine = `rules from your words (the AI model did not answer: ${String(e?.message || e).slice(0, 80)})`; } }
  if (!comp) { comp = planFromMood(req, seconds); engine = engine || 'rules from your words (no AI model configured)'; say('Compose', `${comp.mood} ${comp.mode}, ${comp.bpm} BPM`); }
  const { notes, seconds: len } = arrange(comp); say('Arrange', `${notes.length} notes across ${comp.sections.map((s) => `${s.name} ${s.bars} bars`).join(', ')}`);
  const { L, R } = await render(notes, len); say('Perform and mix', `${len} s stereo at 44.1 kHz`); const w = wav(L, R); const m = midi(notes, comp.bpm);
  let peak = 0, sq = 0, diff = 0; for (let i = 0; i < L.length; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sq += L[i] * L[i]; diff += Math.abs(L[i] - R[i]); } const rmsDb = 20 * Math.log10(Math.sqrt(sq / L.length) || 1e-9);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mus-')); let mp3: Buffer | undefined; let mp3Dur = 0;
  try { const wf = path.join(dir, 'a.wav'), mf = path.join(dir, 'a.mp3'); fs.writeFileSync(wf, w); const e = await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', wf, '-c:a', 'libmp3lame', '-q:a', '2', '-metadata', `title=${comp.title}`, '-metadata', 'artist=Prime Agent', mf]); if (e.ok && fs.existsSync(mf)) { mp3 = fs.readFileSync(mf); mp3Dur = parseFloat((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mf])).out) || 0; } } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* none */ } }
  const mc = checkMidi(m);
  const checks = [
    { name: 'length matches the plan', ok: Math.abs(L.length / SR - len) < 0.05, detail: `${(L.length / SR).toFixed(2)} s` },
    { name: 'audible, well-levelled mix', ok: rmsDb > -26 && rmsDb < -10, detail: `RMS ${rmsDb.toFixed(1)} dBFS` },
    { name: 'no clipping', ok: peak < 0.99, detail: `peak ${peak.toFixed(3)}` },
    { name: 'real stereo image', ok: diff / L.length > 0.002, detail: `mean L–R difference ${(diff / L.length).toFixed(4)}` },
    { name: 'MIDI file is valid', ok: mc.ok && mc.notes > 10, detail: `${mc.tracks} tracks, ${mc.notes} notes` },
    { name: 'MP3 decodes to the same length', ok: !!mp3 && Math.abs(mp3Dur - len) < 0.2, detail: mp3 ? `${mp3Dur.toFixed(2)} s, ${mp3.length} bytes` : 'FFmpeg MP3 encoder not available (WAV delivered)' },
  ];
  return { comp, engine, wav: w, mp3, midi: m, seconds: len, checks };
}
