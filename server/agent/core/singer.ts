import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { arrange, render, wav, midi, checkMidi, normaliseComposition, planFromMood, type Composition, type Note } from './musicMaker.js';

/**
 * SINGER — a song with a sung vocal, made on the CPU with free tools.
 *   composition + melody (Music Maker) → lyrics (model, or the person's own words) → each word spoken by espeak-ng with
 *   a flattened pitch → its pitch measured → shifted to the melody note and stretched to the note length (FFmpeg
 *   rubberband, formants preserved) → placed on the beat → mixed over the instrumental.
 * Then the vocal is measured again: the sung pitch of every word is compared with its target note.
 * Honest label: the voice is a ROBOTIC synthetic voice. It is in tune and on time, but it does not sound human.
 */
const SR = 44100; const VSR = 22050;
const run = (cmd: string, args: string[], ms = 30_000) => new Promise<{ ok: boolean; err: string }>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 8 << 20 }, (e, _o, se) => res({ ok: !e, err: String(se || e?.message || '') })); } catch (e: any) { res({ ok: false, err: String(e?.message || e) }); } });
const has = async (b: string) => (await run('which', [b], 5000)).ok;
const ARABIC = /[؀-ۿ]/;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function readWav(b: Buffer): { sr: number; x: Float32Array } {
  let o = 12, sr = 22050, bits = 16, ch = 1; let data: Buffer | null = null;
  while (o + 8 <= b.length) { const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4); if (id === 'fmt ') { ch = b.readUInt16LE(o + 10); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); } if (id === 'data') { data = b.subarray(o + 8, o + 8 + Math.min(len, b.length - o - 8)); break; } o += 8 + len + (len % 2); }
  if (!data || bits !== 16) return { sr, x: new Float32Array(0) }; const n = Math.floor(data.length / (2 * ch)); const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2 * ch) / 32768; return { sr, x };
}
/** Median fundamental frequency of the voiced parts (normalised autocorrelation, 70–500 Hz). */
export function medianF0(x: Float32Array, sr: number, from = 0, to = x.length): number {
  const win = Math.round(sr * 0.04), hop = Math.round(sr * 0.01), lo = Math.floor(sr / 500), hi = Math.ceil(sr / 70); const f: number[] = [];
  let peak = 0; for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(x[i]));
  for (let s = from; s + win + hi < to; s += hop) {
    let e = 0; for (let i = 0; i < win; i++) e += x[s + i] * x[s + i]; if (e / win < (peak * 0.12) ** 2) continue;
    const r = new Float32Array(hi + 2); let best = 0; for (let lag = lo; lag <= hi; lag++) { let c = 0, e2 = 0; for (let i = 0; i < win; i++) { c += x[s + i] * x[s + i + lag]; e2 += x[s + i + lag] * x[s + i + lag]; } r[lag] = c / Math.sqrt(e * e2 + 1e-12); if (r[lag] > best) best = r[lag]; }
    if (best <= 0.6) continue;
    // the true period is the FIRST strong peak; later peaks at 2T, 3T, 4T can score just as high and would read an octave low
    let lag = 0; for (let l = lo + 1; l < hi; l++) if (r[l] >= 0.88 * best && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { lag = l; break; }
    if (!lag) continue; const den = r[lag - 1] - 2 * r[lag] + r[lag + 1]; const frac = den ? 0.5 * (r[lag - 1] - r[lag + 1]) / den : 0; f.push(sr / (lag + Math.max(-0.5, Math.min(0.5, frac))));
  }
  if (!f.length) return 0; f.sort((a, b) => a - b); return f[Math.floor(f.length / 2)];
}
const syllables = (w: string) => ARABIC.test(w) ? Math.max(1, Math.round(w.length / 3)) : Math.max(1, (w.toLowerCase().replace(/e\b/, '').match(/[aeiouy]+/g) || []).length);

// ---------- lyrics ----------
const LYRICS_SCHEMA: Schema = { type: 'object', required: ['title', 'lines'], properties: { title: { type: 'string', maxLength: 80 }, lines: { type: 'array', maxItems: 24, items: { type: 'string', maxLength: 80 } } } };
export function lyricsFromText(text: string): string[] {
  const body = (text.split(/[:：]/).slice(1).join(' ').trim() || text).replace(/^(please\s+)?(make|create|compose|write|sing|generate)\s+(me\s+)?(an?\s+)?(short\s+)?(song|track|jingle|anthem)\s*(about|on|for|with lyrics)?\s*/i, '').trim();
  const lines = body.split(/[\n.!?؟۔,]+/).map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines : [body || 'Prime'];
}

/** A short title from the request: "make a song about trading discipline: …" → "Trading discipline". */
export function songTitle(text: string): string { const t = text.split(/[:：]/)[0].replace(/^(please\s+)?((make|create|compose|write|sing|generate)\s+)?(me\s+)?(an?\s+)?(short\s+)?(song|track|jingle|anthem)\s*(about|on|for)?\s*/i, '').trim(); return (t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Prime song').slice(0, 60); }
export interface SongResult { comp: Composition; engine: string; lyrics: string[]; wav: Buffer; vocalWav: Buffer; targets: Array<{ word: string; t: number; d: number; hz: number }>; mp3?: Buffer; midi: Buffer; lrc: string; seconds: number; sung: number; checks: Array<{ name: string; ok: boolean; detail: string }>; voice: string }
export async function makeSong(request: string, o: { router?: ModelRouter | null; seconds?: number; onStep?: (n: string, d: string) => void } = {}): Promise<SongResult> {
  const say = o.onStep || (() => undefined); const req = request.trim().slice(0, 3000); if (req.length < 3) throw new Error('Describe the song.');
  const tts = (await has('espeak-ng')) ? 'espeak-ng' : (await has('espeak')) ? 'espeak' : null; if (!tts) throw new Error('No speech engine is installed on this server, so there is no voice to sing with. The production image includes espeak-ng.');
  if (!(await has('ffmpeg'))) throw new Error('FFmpeg is not installed on this host.');
  const seconds = Math.max(15, Math.min(120, o.seconds ?? 40)); let comp: Composition | undefined; let engine = ''; let lyrics: string[] = [];
  const hasModel = !!o.router && o.router.candidates({ prompt: req }).length > 0;
  if (hasModel) { try { const r = await o.router!.route({ prompt: `Song request: ${req}\nLength about ${seconds} seconds.`, schema: LYRICS_SCHEMA, difficulty: 'normal', system: 'Write original, singable song lyrics: short lines (3–7 words), simple words, a repeated chorus, in the language of the request. No copyrighted lyrics, no imitation of a real artist. Output JSON {"title","lines":[...]}.' }); const j = r.json as any; lyrics = (j.lines || []).map((l: string) => String(l).trim()).filter(Boolean); engine = `lyrics by ${r.model}`; comp = planFromMood(`${req} ${j.title || ''}`, seconds); comp.title = String(j.title || comp.title).slice(0, 80); } catch (e: any) { engine = `your own words (the AI model did not answer: ${String(e?.message || e).slice(0, 80)})`; } }
  if (!comp) { comp = planFromMood(req, seconds); comp.title = songTitle(req); }
  if (!lyrics.length) { lyrics = lyricsFromText(req); engine = engine || 'your own words (no AI model configured)'; }
  comp = normaliseComposition({ ...comp, instruments: { ...comp.instruments, lead: true }, sections: comp.sections.map((s) => ({ ...s, energy: s.name === 'intro' || s.name === 'outro' ? s.energy : Math.max(0.5, s.energy) })) }, seconds);
  const { notes, seconds: len } = arrange(comp); const lead = notes.filter((n) => n.inst === 'lead').sort((a, b) => a.t - b.t);
  if (!lead.length) throw new Error('The arrangement has no melody to sing.');
  say('Compose', `${comp.bpm} BPM ${comp.mode}, ${lead.length} melody notes, ${lyrics.length} lyric lines (${engine})`);
  // vocal range: move the melody to a comfortable range for the synthetic voice (around G2–G3 … C4)
  const med = [...lead.map((n) => n.m)].sort((a, b) => a - b)[Math.floor(lead.length / 2)]; const shift = 12 * Math.round((53 - med) / 12);
  // words onto notes, line after line, repeating the lyrics to fill the melody; long words take two notes
  const words = lyrics.join(' ¶ ').split(/\s+/).filter(Boolean); const plan: Array<{ word: string; t: number; d: number; m: number; lineStart: boolean }> = []; let wi = 0, newLine = true;
  for (let k = 0; k < lead.length && words.length;) { let w = words[wi % words.length]; wi++; if (w === '¶') { newLine = true; continue; } let d = lead[k].d; let span = 1; if (syllables(w) >= 3 && d < 0.35 && k + 1 < lead.length && lead[k + 1].t - (lead[k].t + lead[k].d) < 0.1) { d = lead[k + 1].t + lead[k + 1].d - lead[k].t; span = 2; } plan.push({ word: w.replace(/[^\p{L}\p{N}'’-]/gu, '') || w, t: lead[k].t, d, m: lead[k].m + shift, lineStart: newLine }); newLine = false; k += span; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sing-')); const vocal = new Float32Array(Math.ceil(len * SR)); const results: Array<{ word: string; target: number; got: number; cents: number; ok: boolean }> = [];
  const rubber = await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=d=0.2', '-af', 'rubberband=pitch=1.1', '-f', 'null', '-'], 15_000);
  try {
    say('Sing', `${plan.length} words with ${tts}${rubber.ok ? ' + rubberband pitch correction' : ' + resample pitch correction'}`);
    for (let i = 0; i < plan.length; i++) {
      const p = plan[i]; const raw = path.join(dir, `w${i}.wav`), out = path.join(dir, `s${i}.wav`); const lang = ARABIC.test(p.word) ? 'ur' : 'en-us';
      const ssml = `<speak><prosody range="x-low" rate="slow">${p.word.replace(/[<&>]/g, '')}</prosody></speak>`;
      if (!(await run(tts, ['-v', lang, '-m', '-w', raw, ssml], 15_000)).ok || !fs.existsSync(raw)) continue;
      const w0 = readWav(fs.readFileSync(raw)); let a = 0, b = w0.x.length; while (a < b && Math.abs(w0.x[a]) < 0.01) a++; while (b > a && Math.abs(w0.x[b - 1]) < 0.01) b--; if (b - a < w0.sr * 0.05) continue;
      const f0 = medianF0(w0.x, w0.sr, a, b) || 100; const target = hz(p.m); const ratio = target / f0; const srcDur = (b - a) / w0.sr; const want = Math.max(0.12, p.d * 0.94); const tempo = Math.max(0.35, Math.min(3, srcDur / want));
      const trim = `atrim=start=${(a / w0.sr).toFixed(4)}:end=${(b / w0.sr).toFixed(4)},asetpts=PTS-STARTPTS`;
      const filt = rubber.ok ? `${trim},rubberband=pitch=${ratio.toFixed(5)}:tempo=${tempo.toFixed(5)}:formant=preserved:pitchq=quality,aresample=${SR}` : `${trim},asetrate=${Math.round(w0.sr * ratio)},aresample=${w0.sr},atempo=${Math.min(2, Math.max(0.5, tempo / ratio)).toFixed(5)},aresample=${SR}`;
      if (!(await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-af', filt, '-ac', '1', '-c:a', 'pcm_s16le', out], 20_000)).ok) continue;
      const s = readWav(fs.readFileSync(out)).x; const start = Math.round(p.t * SR); const fade = Math.round(0.012 * SR);
      let pk = 0; for (const v of s) pk = Math.max(pk, Math.abs(v)); const g = pk ? 0.9 / pk : 1;
      for (let k = 0; k < s.length && start + k < vocal.length; k++) { const env = Math.min(1, k / fade, (s.length - k) / fade); vocal[start + k] += s[k] * g * env; }
      const got = medianF0(s, SR); const cents = got ? 1200 * Math.log2(got / target) : 9999; results.push({ word: p.word, target, got, cents, ok: Math.abs(cents) <= 50 });
      if (i % 8 === 7) await new Promise((r) => setImmediate(r));
    }
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* none */ } }
  if (!results.length) throw new Error('The voice could not sing any word (speech synthesis failed on this server).');
  // keep the lead synth quietly doubling the tune so the melody stays clear under a robotic voice
  const inst: Note[] = notes.map((n) => (n.inst === 'lead' ? { ...n, v: n.v * 0.3 } : n));
  say('Mix', 'vocal over the instrumental, reverb, limiter, loudness');
  const { L, R } = await render(inst, len, vocal); const w = wav(L, R); const m = midi(notes, comp.bpm);
  const lrc = plan.reduce((acc: string[], p) => { const ts = `[${String(Math.floor(p.t / 60)).padStart(2, '0')}:${(p.t % 60).toFixed(2).padStart(5, '0')}]`; if (p.lineStart || !acc.length) acc.push(`${ts}${p.word}`); else acc[acc.length - 1] += ` ${p.word}`; return acc; }, [`[ti:${comp.title}]`, '[by:Prime Agent]']).join('\n') + '\n';
  let mp3: Buffer | undefined; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'song-'));
  try { const wf = path.join(tmp, 'a.wav'), mf = path.join(tmp, 'a.mp3'); fs.writeFileSync(wf, w); if ((await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', wf, '-c:a', 'libmp3lame', '-q:a', '2', '-metadata', `title=${comp.title}`, '-metadata', 'artist=Prime Agent', mf], 120_000)).ok) mp3 = fs.readFileSync(mf); } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* none */ } }
  let peak = 0, sq = 0; for (let i = 0; i < L.length; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sq += L[i] * L[i]; } const rmsDb = 20 * Math.log10(Math.sqrt(sq / L.length) || 1e-9);
  const inTune = results.filter((r) => r.ok).length; const medCents = [...results.map((r) => Math.abs(r.cents))].sort((a, b) => a - b)[Math.floor(results.length / 2)];
  let vs = 0, vn = 0; for (let i = 0; i < vocal.length; i++) if (vocal[i] !== 0) { vs += vocal[i] * vocal[i]; vn++; } const vocalDb = 20 * Math.log10(Math.sqrt(vs / (vn || 1)) || 1e-9);
  const mc = checkMidi(m);
  const checks = [
    { name: 'words sung in tune (within ±50 cents of the note)', ok: inTune / results.length >= 0.8, detail: `${inTune} of ${results.length} words in tune; median error ${Math.round(medCents)} cents` },
    { name: 'every planned word was sung', ok: results.length >= plan.length * 0.95, detail: `${results.length} of ${plan.length} words` },
    { name: 'vocal is clearly present', ok: vocalDb > -24, detail: `vocal level ${vocalDb.toFixed(1)} dBFS where it sings` },
    { name: 'mix level and no clipping', ok: rmsDb > -26 && rmsDb < -10 && peak < 0.99, detail: `RMS ${rmsDb.toFixed(1)} dBFS, peak ${peak.toFixed(3)}` },
    { name: 'MIDI and MP3 written', ok: mc.ok && !!mp3, detail: `${mc.tracks} MIDI tracks, MP3 ${mp3 ? `${mp3.length} bytes` : 'missing'}` },
  ];
  const vw = wav(vocal.map((v) => Math.max(-1, Math.min(1, v * 0.8))), vocal.map((v) => Math.max(-1, Math.min(1, v * 0.8))));
  return { comp, engine, lyrics, wav: w, vocalWav: vw, targets: plan.map((p) => ({ word: p.word, t: p.t, d: p.d, hz: hz(p.m) })), mp3, midi: m, lrc, seconds: len, sung: results.length, checks, voice: `${tts} (robotic synthetic voice)` };
}
