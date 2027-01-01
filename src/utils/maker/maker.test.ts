import { describe, expect, it } from 'vitest';
import { GifMaker, lzw, palette } from './gif';
import { writeMp4, vpcC } from './mp4';
import { hear, writeWav } from './wav';
import { checkBytes, csvRows, type MadeFile } from './check';
import { forgetPause, oneScene, pictureProblem, PUBLIC_PAUSE, takePicture } from './pictures';
import { better, goodEnough } from './creator';
import { speechParts } from './desk';

const file = (name: string, data: string | Uint8Array): MadeFile => ({ name, type: '', data: typeof data === 'string' ? new TextEncoder().encode(data) : data });
/** Reads the compressed pixels of a GIF back, the way every viewer does. */
function unlzw(b: Uint8Array, bits: number) { const d: number[] = []; for (let i = 0; b[i]; i += b[i] + 1) d.push(...b.subarray(i + 1, i + 1 + b[i])); const clear = 1 << bits; let size = bits + 1, hold = 0, held = 0, at = 0, t: number[][] = [], prev: number[] | null = null; const out: number[] = []; const reset = () => { t = Array.from({ length: clear }, (_, i) => [i]); t.push([], []); size = bits + 1; prev = null; }; reset();
  for (;;) { while (held < size) { if (at >= d.length) return out; hold |= d[at++] << held; held += 8; } const c = hold & ((1 << size) - 1); hold >>>= size; held -= size; if (c === clear) { reset(); continue; } if (c === clear + 1) return out; const e: number[] = c < t.length ? t[c] : [...prev!, prev![0]]; for (const x of e) out.push(x); if (prev && t.length < 4096) { t.push([...prev, e[0]]); if (t.length === 1 << size && size < 12) size++; } prev = e; } }

describe('GIF', () => {
  it('can be read back exactly, also when the table runs full', () => { let s = 7; const px = Uint8Array.from({ length: 60_000 }, (_, i) => { s = (s * 1103515245 + 12345) >>> 0; return i % 3 ? (s >> 16) & 255 : 9; }); expect(unlzw(lzw(px, 8), 8)).toEqual([...px]); });
  it('keeps few colours as they are', () => { const d = new Uint8Array(4 * 100); for (let i = 0; i < 100; i++) d.set(i < 50 ? [255, 255, 255, 255] : [8, 16, 200, 255], i * 4); const p = palette([{ data: d }]); expect(p).toHaveLength(2); expect(p.some((c) => c[0] > 250 && c[1] > 250)).toBe(true); });
  it('writes a file whose times add up to the wanted length', async () => { const g = new GifMaker(8, 8, 15); for (let k = 0; k < 30; k++) g.add(new Uint8Array(8 * 8 * 4).fill(k * 8)); const b = await g.finish(); let t = 0; for (let i = 0; i < b.length - 8; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4) t += b[i + 4] | (b[i + 5] << 8); expect(t).toBe(200); expect(checkBytes(file('a.gif', b))).toMatchObject({ ok: true }); expect(b[b.length - 1]).toBe(0x3b); });
  it('refuses a frame of another size', () => expect(() => new GifMaker(8, 8, 10).add(new Uint8Array(5))).toThrow());
});
describe('MP4', () => {
  const sample = (n: number, key = true, duration = 33_333) => ({ data: new Uint8Array(n).fill(n), key, duration });
  it('puts the index in front and points at the right bytes', () => {
    const v = { codec: 'vp09' as const, width: 64, height: 64, config: vpcC(), samples: Array.from({ length: 40 }, (_, i) => sample(10 + i, i % 20 === 0)) }, a = { codec: 'Opus' as const, rate: 48_000, channels: 2, config: new Uint8Array(0), samples: Array.from({ length: 66 }, () => sample(7, true, 20_000)) };
    const b = writeMp4(v, a), s = Buffer.from(b); expect(s.toString('latin1', 4, 8)).toBe('ftyp'); expect(s.indexOf('moov')).toBeLessThan(s.indexOf('mdat')); const co: number[] = []; for (let i = s.indexOf('stco'); i > 0; i = s.indexOf('stco', i + 4)) co.push(s.readUInt32BE(i + 12)); expect(co).toHaveLength(2); expect(b[co[0]]).toBe(10); expect(b[co[1]]).toBe(7); expect(co[0]).toBe(s.indexOf('mdat') + 4); expect(checkBytes(file('a.mp4', b)).ok).toBe(true);
  });
  it('says so when there is nothing in it', () => expect(() => writeMp4(null, null)).toThrow('no pictures'));
});
describe('sound', () => {
  const tone = Float32Array.from({ length: 4410 }, (_, i) => 0.2 * Math.sin(i / 10));
  it('brings quiet work to a normal loudness without clipping', () => { const w = writeWav([tone], 44100), v = new DataView(w.buffer); let peak = 0; for (let i = 44; i < w.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true))); expect(peak).toBeGreaterThan(28_000); expect(peak).toBeLessThan(29_300); expect(checkBytes(file('a.wav', w)).ok).toBe(true); });
  it('hears silence', () => { expect(hear([new Float32Array(44100)], 44100)).toMatchObject({ peak: 0, heard: 0, seconds: 1 }); expect(hear([tone], 44100).heard).toBe(1); });
});
describe('files are what their names say', () => {
  it.each([['a.json', '{"a":1}', true], ['a.json', '{a:1', false], ['a.csv', 'a,b\n1,"2,3"\n', true], ['a.csv', 'a,b\n1\n', false], ['a.png', 'not a picture', false], ['a.exe', 'MZ', false], ['a.vcf', 'BEGIN:VCARD\r\nFN:X\r\nEND:VCARD', true], ['a.txt', '  ', false],
    ['a.ics', 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nDTSTART:20270104T120000Z\nEND:VEVENT\nEND:VCALENDAR', true], ['a.ics', 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:x\nEND:VEVENT\nEND:VCALENDAR', false]])('%s %s', (n, d, ok) => expect(checkBytes(file(n, d)).ok).toBe(ok));
  it('reads tables with quotes and semicolons', () => expect(csvRows('a;b\n"x;y";"say ""hi"""')).toEqual([['a', 'b'], ['x;y', 'say "hi"']]));
});
describe('photo-quality pictures', () => {
  const jpg = () => new Response(new Uint8Array(5000), { headers: { 'content-type': 'image/jpeg' } }), none = () => new Response('{}', { status: 404 });
  it('asks the owner’s own service first', async () => { forgetPause(); const asked: string[] = []; const p = await takePicture('a tree', 1024, 1024, { fetch: (async (u: string) => { asked.push(u); return jpg(); }) as any }); expect(p.from).toBe('own'); expect(asked).toEqual(['/api/agent/core/create/picture']); });
  it('keeps the pause of the public service and follows its "try later"', async () => { forgetPause(); let t = 0; const waits: number[] = []; let n = 0; const o = { now: () => t, wait: async (ms: number) => { waits.push(ms); t += ms; }, fetch: (async (u: string) => (u.startsWith('/api') ? none() : ++n === 2 ? new Response('', { status: 402, headers: { 'retry-after': '20' } }) : jpg())) as any }; expect((await takePicture('a tree', 1920, 1080, o)).from).toBe('public'); await takePicture('a house', 512, 512, o); expect(waits).toEqual([PUBLIC_PAUSE, 21_000]); });
  it('asks for one scene instead of a comic page', () => { const r = oneScene('Comic book style panel of a calm trader at a desk, comic art.'); expect(r).not.toMatch(/comic|panel/i); expect(r).toMatch(/calm trader at a desk[\s\S]*One single scene/); expect(oneScene('a gold coin on velvet')).toBe('a gold coin on velvet'); expect(oneScene('a control panel in a cockpit')).toContain('scene in a cockpit'); });
  it('refuses what is never made here', async () => { expect(pictureProblem('a nude woman')).toMatch(/does not make/); await expect(takePicture('nsfw', 512, 512)).rejects.toThrow(/does not make/); expect(pictureProblem('a gold mine at sunset')).toBe(''); });
});
describe('choosing and speaking', () => {
  const v = (left: string[], score: number | null, files = [1]) => ({ left, files, look: score === null ? null : { score, fits: true, problems: [] } });
  it('a version that works beats a prettier one with mistakes', () => { expect(better(v([], 5), v(['x'], 9))).toBe(true); expect(better(v(['x'], 9), v([], 5))).toBe(false); expect(better(v([], 6), v([], 8))).toBe(false); expect(better(v([], null, []), v(['x'], null))).toBe(false); });
  it('the first version is held to a higher mark than a polished one', () => { expect([goodEnough(8, 0), goodEnough(9, 0), goodEnough(8, 1), goodEnough(7, 1)]).toEqual([false, true, true, false]); });
  it('long texts are spoken in parts that lose nothing', () => { const t = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(' '); const p = speechParts(t, 200); expect(p.every((x) => x.length <= 200)).toBe(true); expect(p.join(' ')).toBe(t); expect(speechParts('word '.repeat(100).trim(), 50).join(' ')).toBe('word '.repeat(100).trim()); });
});
