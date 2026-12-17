import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { validateMemoryScript, evidenceFound, captionIsTheirs, softLevel, provenanceCounts, type MemoryScript } from './memoryScript.js';
import { MemoryVault } from './memoryVault.js';
import { draftFromText, nextQuestions, interview } from './memoryInterview.js';
import { cleanPhoto, cleanAudio, compositeFocus, sniffImage, makeFilm, zoompanExpr, softFilter, renderCards } from './memoryFilm.js';
import { chromiumPath } from './pdfEngine.js';

const STORY = 'My mother used to make tea in the courtyard of our house in Lahore every evening. I was about eight, in 1998. She said "come sit with me" and I could smell cardamom.';
const sh = (c: string, a: string[]) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };
const haveFfmpeg = sh('ffmpeg', ['-version']); const haveChrome = !!chromiumPath();
const syntheticPhoto = (color: string, w = 800, h = 600) => { const f = path.join(os.tmpdir(), `pp-test-${Math.random().toString(36).slice(2)}.png`); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=${w}x${h}:d=1`, '-frames:v', '1', f]); const b = fs.readFileSync(f); fs.unlinkSync(f); return b; };
const ctxOf = (text: string, photoIds: string[] = []) => ({ userText: text, photoIds });

describe('memory script validator', () => {
  it('keeps a detail as "you" only when its evidence is in the person\'s words', () => {
    const r = validateMemoryScript({ title: 't', details: [
      { id: 'a', text: 'Mother made tea', source: 'you', evidence: 'My mother used to make tea', confidence: 0.9 },
      { id: 'b', text: 'There was a blue door', source: 'you', evidence: 'a blue door with brass handle', confidence: 0.9 },
    ], scenes: [{ caption: 'My mother used to make tea', detailIds: ['a'] }] }, ctxOf(STORY));
    expect(r.ok).toBe(true); const d = r.script!.details; expect(d[0].source).toBe('you'); expect(d[1].source).toBe('suggested'); expect(d[1].confidence).toBeLessThanOrEqual(0.5);
    expect(r.notes.join(' ')).toMatch(/only a suggestion/);
  });
  it('drops or replaces captions that are not the person\'s words', () => {
    const r = validateMemoryScript({ details: [{ id: 'a', text: 'She made tea in the courtyard', source: 'you', evidence: 'make tea in the courtyard' }], scenes: [
      { id: 'x', caption: 'A grand palace with golden gates', detailIds: ['a'] }, { id: 'y', caption: 'A grand palace with golden gates', detailIds: [] }] }, ctxOf(STORY));
    expect(r.ok).toBe(true); expect(r.script!.scenes.length).toBe(1); expect(r.script!.scenes[0].caption).toBe('She made tea in the courtyard'); expect(r.notes.join(' ')).toMatch(/dropped|replaced/);
  });
  it('ignores photo ids that do not exist, clamps numbers and limits scenes', () => {
    const scenes = Array.from({ length: 20 }, (_, i) => ({ caption: 'My mother used to make tea', seconds: 99, confidence: 7, photoId: i === 0 ? 'ghost' : undefined, motion: 'spin' }));
    const r = validateMemoryScript({ scenes }, ctxOf(STORY, ['p1'])); expect(r.ok).toBe(true); const s = r.script!.scenes; expect(s.length).toBe(12); expect(s[0].photoId).toBeUndefined(); expect(s[0].seconds).toBe(12); expect(s[0].confidence).toBe(1); expect(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'still']).toContain(s[0].motion);
  });
  it('rejects a script with nothing to film and non-objects', () => { expect(validateMemoryScript({ scenes: [] }, ctxOf('x')).ok).toBe(false); expect(validateMemoryScript('hello', ctxOf('x')).ok).toBe(false); expect(validateMemoryScript(null, ctxOf('x')).ok).toBe(false); });
  it('lets the person confirm a suggestion by editing (human edit keeps their source, still caps suggested confidence)', () => {
    const r = validateMemoryScript({ details: [{ id: 'z', text: 'A blue door', source: 'you' }, { id: 'q', text: 'A garden', source: 'suggested', confidence: 0.9 }], scenes: [{ caption: 'A blue door', detailIds: ['z'] }] }, { ...ctxOf(STORY), humanEdit: true });
    expect(r.script!.details[0].source).toBe('you'); expect(r.script!.details[1].confidence).toBeLessThanOrEqual(0.5);
  });
  it('helpers: evidence, caption ownership, softness, counts', () => {
    expect(evidenceFound('make tea in the courtyard', STORY)).toBe(true); expect(evidenceFound('a purple elephant', STORY)).toBe(false); expect(evidenceFound('', STORY)).toBe(false);
    expect(captionIsTheirs('I could smell cardamom', STORY)).toBe(true); expect(captionIsTheirs('Golden palace with elephants', STORY)).toBe(false);
    expect([softLevel(0.9), softLevel(0.6), softLevel(0.2)]).toEqual([0, 1, 2]);
    const s = validateMemoryScript({ details: [{ id: 'a', text: 'tea', source: 'you', evidence: 'make tea' }, { id: 'b', text: 'door', source: 'suggested' }], scenes: [{ caption: 'make tea', detailIds: ['a'] }] }, ctxOf(STORY)).script!; expect(provenanceCounts(s)).toMatchObject({ fromYou: 1, suggestedLeftOut: 1 });
  });
  it('works for Urdu text', () => {
    const ur = 'میری امی شام کو آنگن میں چائے بناتی تھیں۔ مجھے الائچی کی خوشبو یاد ہے۔'; const r = validateMemoryScript({ details: [{ id: 'a', text: 'امی چائے بناتی تھیں', source: 'you', evidence: 'امی شام کو آنگن میں چائے بناتی تھیں' }], scenes: [{ caption: 'میری امی شام کو آنگن میں چائے بناتی تھیں', detailIds: ['a'] }] }, ctxOf(ur));
    expect(r.ok).toBe(true); expect(r.script!.details[0].source).toBe('you');
  });
});

describe('memory vault', () => {
  const mk = (o: any = {}) => new MemoryVault(fs.mkdtempSync(path.join(os.tmpdir(), 'pp-vault-')), { masterKey: Buffer.alloc(32, 7), ...o });
  it('encrypts at rest and decrypts back', () => {
    const v = mk(); const id = v.create('u1'); v.put('u1', id, 'photo1', Buffer.from('SECRET-PHOTO-BYTES')); expect(v.get('u1', id, 'photo1')!.toString()).toBe('SECRET-PHOTO-BYTES');
    const dir = (v as any).memDir('u1', id); const raw = fs.readFileSync(path.join(dir, 'photo1.enc')); expect(raw.includes(Buffer.from('SECRET'))).toBe(false); expect(v.get('u1', id, 'nope')).toBeNull();
  });
  it('detects tampering and refuses files moved between memories or people', () => {
    const v = mk(); const a = v.create('u1'), b = v.create('u1'); v.put('u1', a, 'x', Buffer.from('hello')); const da = (v as any).memDir('u1', a), db = (v as any).memDir('u1', b);
    fs.copyFileSync(path.join(da, 'x.enc'), path.join(db, 'x.enc')); expect(() => v.get('u1', b, 'x')).toThrow(/integrity/);
    const raw = fs.readFileSync(path.join(da, 'x.enc')); raw[raw.length - 1] ^= 1; fs.writeFileSync(path.join(da, 'x.enc'), raw); expect(() => v.get('u1', a, 'x')).toThrow(/integrity/);
    v.put('u1', a, 'y', Buffer.from('hi')); const u2dir = (v as any).userDir('u2'); fs.mkdirSync(path.join(u2dir, a), { recursive: true }); fs.copyFileSync(path.join(da, 'y.enc'), path.join(u2dir, a, 'y.enc')); expect(() => v.get('u2', a, 'y')).toThrow(/integrity/);
  });
  it('rejects unsafe names and ids', () => { const v = mk(); const id = v.create('u1'); expect(() => v.put('u1', id, '../evil', Buffer.from('x'))).toThrow(); expect(() => v.get('u1', '../../etc', 'x')).toThrow(); });
  it('expires unapproved drafts but keeps approved memories', () => {
    let now = 1_000_000; const v = mk({ now: () => now, draftTtlMs: 1000 }); const d = v.create('u1'), k = v.create('u1'); v.put('u1', d, 'a', Buffer.from('1')); v.put('u1', k, 'a', Buffer.from('2')); v.keep('u1', k);
    now += 5000; expect(v.sweep()).toBe(1); expect(v.exists('u1', d)).toBe(false); expect(v.exists('u1', k)).toBe(true); expect(v.list('u1').map((m) => m.id)).toEqual([k]);
  });
  it('deletes one or all, really removing files', () => {
    const v = mk(); const a = v.create('u1'), b = v.create('u1'); v.create('u2'); v.put('u1', a, 'x', Buffer.from('1')); const da = (v as any).memDir('u1', a);
    expect(v.remove('u1', a)).toBe(true); expect(fs.existsSync(da)).toBe(false); expect(v.remove('u1', a)).toBe(false); expect(v.removeAll('u1')).toBe(1); expect(v.list('u1')).toEqual([]); expect(v.list('u2').length).toBe(1); expect(v.exists('u1', b)).toBe(false);
  });
  it('enforces a per-person storage limit', () => { const v = mk({ maxUserBytes: 200 }); const id = v.create('u1'); expect(() => v.put('u1', id, 'big', Buffer.alloc(500))).toThrow(/full/); });
  it('a different master key cannot open the data', () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-vault-')); const v1 = new MemoryVault(dir, { masterKey: Buffer.alloc(32, 1) }); const id = v1.create('u'); v1.put('u', id, 'a', Buffer.from('x')); const v2 = new MemoryVault(dir, { masterKey: Buffer.alloc(32, 2) }); expect(() => v2.get('u', id, 'a')).toThrow(); });
});

describe('memory interview (no AI)', () => {
  it('drafts a script only from the person\'s own sentences', () => {
    const s = draftFromText({ story: STORY, answers: [], photos: [{ id: 'p1', label: 'Mother with tea' }] }, ['p1']);
    expect(s.scenes.length).toBeGreaterThan(0); expect(s.details.every((d) => d.source === 'you')).toBe(true); expect(s.people.some((p) => p.relation === 'mother')).toBe(true); expect(s.time?.text).toBe('1998'); expect(s.scenes[0].photoId).toBe('p1');
    for (const sc of s.scenes) expect(captionIsTheirs(sc.caption, STORY)).toBe(true);
  });
  it('asks about what is missing, in the right language, and never repeats a question', () => {
    const input = { story: 'My mother cooked.', answers: [], photos: [{ id: 'p1' }] }; const s = draftFromText(input, ['p1']); const q = nextQuestions(input, s); expect(q.length).toBeGreaterThan(0); expect(q.length).toBeLessThanOrEqual(5);
    const again = nextQuestions({ ...input, answers: q.map((x) => ({ q: x, a: 'ok' })) }, s); for (const x of q) expect(again).not.toContain(x);
    const ur = nextQuestions({ story: 'میری امی کھانا بناتی تھیں', answers: [], photos: [] }, draftFromText({ story: 'میری امی کھانا بناتی تھیں', answers: [], photos: [] }, [])); expect(ur.some((x) => /[؀-ۿ]/.test(x))).toBe(true);
  });
  it('private mode never calls the model; AI mode output is checked and falls back when it invents', async () => {
    let calls = 0; const bad: any = { route: async () => { calls++; return { model: 'm', json: { title: 'x', details: [{ id: 'a', text: 'invented', source: 'you', evidence: 'nothing like this' }], scenes: [{ caption: 'A palace with golden gates', detailIds: ['a'] }] } }; } };
    const priv = await interview({ story: STORY, answers: [], photos: [] }, bad, { useAi: false }); expect(calls).toBe(0); expect(priv.ai).toBe(false);
    const ai = await interview({ story: STORY, answers: [], photos: [] }, bad, { useAi: true, maxRepairs: 1 }); expect(calls).toBeGreaterThan(0); expect(ai.ai).toBe(false); expect(ai.script.scenes.every((s) => captionIsTheirs(s.caption, STORY))).toBe(true); expect(ai.notes.join(' ')).toMatch(/private rules/);
    const good: any = { route: async () => ({ model: 'm', json: { title: 'Tea', details: [{ id: 'a', text: 'Mother made tea', source: 'you', evidence: 'used to make tea', confidence: 0.8 }], scenes: [{ caption: 'My mother used to make tea in the courtyard', detailIds: ['a'] }], questions: ['What was her name?'] } }) };
    const ok = await interview({ story: STORY, answers: [], photos: [] }, good, { useAi: true }); expect(ok.ai).toBe(true); expect(ok.questions).toContain('What was her name?');
    const none = await interview({ story: STORY, answers: [], photos: [] }, null, { useAi: true }); expect(none.ai).toBe(false);
  });
});

describe('film pieces', () => {
  it('builds camera and softness filters', () => { expect(zoompanExpr('zoom-in', 100)).toContain('on/100'); expect(zoompanExpr('still', 100)).toContain("z='1.0'"); expect(softFilter(0, 1280)).toBe(''); expect(softFilter(2, 1280)).toContain('vignette'); });
  it('sniffs picture types by their bytes', () => { expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('jpg'); expect(sniffImage(Buffer.from('hello world, not a picture'))).toBeNull(); });
});

describe.skipIf(!haveFfmpeg)('photo cleaning', () => {
  it('re-encodes to JPEG without metadata and refuses non-pictures', async () => {
    const png = syntheticPhoto('0x3366aa', 900, 700); const r = await cleanPhoto(png); expect(sniffImage(r.jpg)).toBe('jpg'); expect(r.width).toBe(900);
    await expect(cleanPhoto(Buffer.from('<?php echo 1;'))).rejects.toThrow(/not a JPEG/);
    const withMeta = path.join(os.tmpdir(), `pp-meta-${Date.now()}.jpg`); const src = path.join(os.tmpdir(), `pp-src-${Date.now()}.png`); fs.writeFileSync(src, png);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-metadata', 'comment=GPS 31.5N 74.3E', '-metadata', 'artist=Someone', withMeta]); const out = await cleanPhoto(fs.readFileSync(withMeta)); expect(out.jpg.includes(Buffer.from('GPS 31.5'))).toBe(false); expect(out.jpg.includes(Buffer.from('Someone'))).toBe(false);
    fs.unlinkSync(src); fs.unlinkSync(withMeta);
  });
});

describe.skipIf(!haveFfmpeg || !haveChrome)('film render (real ffmpeg + Chromium)', () => {
  it('draws cards that fit, including Urdu', async () => {
    const out = await renderCards([{ kind: 'overlay', caption: 'میری امی شام کو آنگن میں چائے بناتی تھیں', mood: 'warm', lang: 'ur', soft: 2 }, { kind: 'text', caption: 'x '.repeat(180), mood: 'calm', lang: 'en' }], 640, 360);
    expect(out.length).toBe(2); expect(out[0].png.length).toBeGreaterThan(1000); expect(out[0].fits).toBe(true); expect(out[1].fits).toBe(true);
  }, 60_000);
  it('makes a real labelled film from synthetic photos, leaves out suggested-only scenes, and passes its own checks', async () => {
    const photos = new Map<string, Buffer>(); photos.set('p1', (await cleanPhoto(syntheticPhoto('0xaa5533', 800, 600))).jpg); photos.set('p2', (await cleanPhoto(syntheticPhoto('0x2255aa', 600, 900))).jpg);
    const v = validateMemoryScript({ title: 'Tea in the courtyard', mood: 'warm', place: { text: 'Lahore', confidence: 0.7 }, time: { text: '1998', confidence: 0.6 }, details: [
      { id: 'a', text: 'My mother used to make tea in the courtyard', source: 'you', evidence: 'My mother used to make tea', confidence: 0.9 },
      { id: 'b', text: 'I could smell cardamom', source: 'you', evidence: 'I could smell cardamom', confidence: 0.4 },
      { id: 'c', text: 'A blue door', source: 'suggested', confidence: 0.3 }], scenes: [
      { id: 's1', caption: 'My mother used to make tea in the courtyard', photoId: 'p1', seconds: 3, motion: 'zoom-in', detailIds: ['a'] },
      { id: 's2', caption: 'I could smell cardamom', photoId: 'p2', seconds: 3, motion: 'pan-left', detailIds: ['b'], confidence: 0.4 },
      { id: 's3', caption: 'I was about eight, in 1998', seconds: 3, motion: 'still', detailIds: [] },
      { id: 's4', caption: 'A blue door', seconds: 3, detailIds: ['c'] }] }, { ...ctxOf(STORY, ['p1', 'p2']), humanEdit: true });
    expect(v.ok).toBe(true); const lines: string[] = [];
    const f = await makeFilm(v.script as MemoryScript, photos, { width: 640, height: 360, say: (s) => lines.push(s) });
    expect(f.scenesUsed).toEqual(['s1', 's2', 's3']); expect(f.scenesSkipped.map((s) => s.id)).toEqual(['s4']); expect(f.mp4.subarray(4, 8).toString()).toBe('ftyp'); expect(f.seconds).toBeGreaterThan(14); expect(f.seconds).toBeLessThan(22);
    for (const c of f.checks) expect(c.ok, `${c.name}: ${c.detail}`).toBe(true); expect(f.srt).toContain('cardamom'); expect(f.thumb.length).toBeGreaterThan(500);
    expect(f.provenance.generatedFaces).toBe(false); expect(f.provenance.details.find((d: any) => d.id === 'c')).toMatchObject({ source: 'suggested, not from you', inFilm: false }); expect(f.provenance.scenes[1].shownAs).toBe('partly remembered'); expect(lines.length).toBeGreaterThan(2);
  }, 240_000);
  it('refuses to film when nothing is from the person', async () => {
    const v = validateMemoryScript({ details: [{ id: 'c', text: 'A blue door', source: 'suggested' }], scenes: [{ caption: 'A blue door', detailIds: ['c'] }] }, { ...ctxOf(STORY), humanEdit: true }); expect(v.ok).toBe(true);
    await expect(makeFilm(v.script as MemoryScript, new Map(), { width: 640, height: 360 })).rejects.toThrow(/No scene can be filmed/);
  }, 60_000);
});

describe('focus point', () => {
  it('maps a point on the photo onto the letterboxed composite and aims the camera there', () => {
    expect(compositeFocus(undefined, 800, 600, 1920, 1080)).toEqual({ x: 0.5, y: 0.5 });
    const c = compositeFocus({ x: 0, y: 0.5 }, 600, 900, 1920, 1080); expect(c.x).toBeCloseTo((1920 - 720) / 2 / 1920, 3); expect(c.y).toBeCloseTo(0.5, 3); // tall photo: left edge of the photo, not of the frame
    const full = compositeFocus({ x: 1, y: 1 }, 1920, 1080, 1920, 1080); expect(full).toEqual({ x: 1, y: 1 });
    expect(zoompanExpr('zoom-in', 100, 0.8, 0.3)).toContain('0.8000*iw'); expect(zoompanExpr('zoom-in', 100, 0.8, 0.3)).toContain('0.3000*ih'); expect(zoompanExpr('zoom-in', 100, 9, -3)).toContain('1.0000*iw');
  });
  it('keeps and clamps the focus in the script', () => {
    const r = validateMemoryScript({ scenes: [{ caption: 'My mother used to make tea', focus: { x: 3, y: -1 } }, { caption: 'My mother used to make tea', focus: { x: 'a' } }] }, ctxOf(STORY)); expect(r.script!.scenes[0].focus).toEqual({ x: 1, y: 0 }); expect(r.script!.scenes[1].focus).toBeUndefined();
  });
});

describe.skipIf(!haveFfmpeg || !haveChrome)('your own voice', () => {
  const tone = (secs: number) => { const f = path.join(os.tmpdir(), `pp-tone-${Math.random().toString(36).slice(2)}.webm`); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=330:duration=${secs}`, '-c:a', 'libopus', f]); const b = fs.readFileSync(f); fs.unlinkSync(f); return b; };
  it('cleans a recording to mono audio, caps it at 20 s, and refuses non-audio', async () => {
    const a = await cleanAudio(tone(2)); expect(a.seconds).toBeGreaterThan(1.5); expect(a.wav.subarray(0, 4).toString()).toBe('RIFF');
    const long = await cleanAudio(tone(30)); expect(long.seconds).toBeLessThanOrEqual(20.5);
    await expect(cleanAudio(Buffer.from('not audio '.repeat(200)))).rejects.toThrow(/no audio/); await expect(cleanAudio(Buffer.alloc(10))).rejects.toThrow(/empty/);
  }, 60_000);
  it('uses the recording as the scene voice, stretches the scene to fit, and says so in the provenance', async () => {
    const photos = new Map<string, Buffer>([['p1', (await cleanPhoto(syntheticPhoto('0xaa5533', 600, 900))).jpg]]); const voice = (await cleanAudio(tone(6))).wav;
    const v = validateMemoryScript({ title: 't', scenes: [{ id: 's1', caption: 'My mother used to make tea', photoId: 'p1', seconds: 3, focus: { x: 0.2, y: 0.4 } }, { id: 's2', caption: 'I was about eight', seconds: 3 }] }, ctxOf(STORY, ['p1']));
    const f = await makeFilm(v.script as MemoryScript, photos, { width: 640, height: 360, voices: new Map([['s1', voice]]) });
    for (const c of f.checks) expect(c.ok, `${c.name}: ${c.detail}`).toBe(true); expect(f.narrated).toBe(true); expect(f.provenance.ownVoiceScenes).toEqual(['s1']); expect(f.provenance.narration).toMatch(/your own recordings/);
    expect(f.provenance.scenes[0].seconds).toBeGreaterThanOrEqual(7); expect(f.provenance.scenes[0].voice).toBe('your recording'); expect(f.provenance.scenes[0].cameraAimedAt).toBe('a point you chose'); expect(f.provenance.scenes[1].voice).toBe('none');
  }, 240_000);
});
