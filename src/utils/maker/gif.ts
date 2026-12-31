/**
 * Animated GIF, written here so that nothing has to be installed and no server is needed.
 * One palette for the whole animation (no flicker), a fine ordered pattern against colour bands, and unchanged pixels are left out.
 */
export interface GifFrame { data: Uint8Array | Uint8ClampedArray }

/** Median cut over a 15-bit colour count. Returns at most `max` colours. */
export function palette(frames: GifFrame[], max = 255): number[][] {
  const count = new Uint32Array(32768); const step = Math.max(1, Math.floor(frames.reduce((s, f) => s + f.data.length / 4, 0) / 400_000));
  for (const f of frames) for (let i = 0; i < f.data.length; i += 4 * step) count[((f.data[i] >> 3) << 10) | ((f.data[i + 1] >> 3) << 5) | (f.data[i + 2] >> 3)]++;
  const all: number[] = []; for (let i = 0; i < 32768; i++) if (count[i]) all.push(i);
  const part = (c: number, k: number) => (c >> (10 - 5 * k)) & 31;
  const box = (list: number[]) => { let n = 0; const lo = [31, 31, 31], hi = [0, 0, 0]; for (const c of list) { n += count[c]; for (let k = 0; k < 3; k++) { const v = part(c, k); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } } const size = hi.map((h, k) => h - lo[k]); const axis = size.indexOf(Math.max(...size)); return { list, n, axis, size: size[axis] }; };
  const boxes = [box(all)];
  while (boxes.length < max) {
    let pick = -1, best = 0; boxes.forEach((b, i) => { const s = b.list.length > 1 ? b.size * Math.sqrt(b.n) : 0; if (s > best) { best = s; pick = i; } }); if (pick < 0) break;
    const b = boxes[pick]; b.list.sort((x, y) => part(x, b.axis) - part(y, b.axis)); let sum = 0, cut = 1; for (let i = 0; i < b.list.length - 1; i++) { sum += count[b.list[i]]; cut = i + 1; if (sum >= b.n / 2) break; }
    boxes.splice(pick, 1, box(b.list.slice(0, cut)), box(b.list.slice(cut)));
  }
  return boxes.map((b) => [0, 1, 2].map((k) => { let s = 0; for (const c of b.list) s += part(c, k) * count[c]; return Math.min(255, Math.round((s / Math.max(1, b.n)) * 8.226)); }));
}

/** The compression every GIF uses. `bits` is the size of one colour number. */
export function lzw(pixels: Uint8Array, bits: number): Uint8Array {
  const out: number[] = []; let block: number[] = [], hold = 0, held = 0; const clear = 1 << bits, end = clear + 1; let size = bits + 1, next = end + 1; let table = new Map<number, number>();
  const byte = (b: number) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } };
  const code = (c: number) => { hold |= c << held; held += size; while (held >= 8) { byte(hold & 255); hold >>>= 8; held -= 8; } };
  code(clear); let cur = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const p = pixels[i], k = cur * 4096 + p, hit = table.get(k); if (hit !== undefined) { cur = hit; continue; }
    code(cur); if (next < 4096) { if (next === 1 << size) size++; table.set(k, next++); } else { code(clear); table = new Map(); size = bits + 1; next = end + 1; }
    cur = p;
  }
  code(cur); if (next === 1 << size && size < 12) size++; code(end); if (held > 0) byte(hold & 255); if (block.length) out.push(block.length, ...block); out.push(0); return Uint8Array.from(out);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export class GifMaker {
  private frames: GifFrame[] = [];
  constructor(readonly width: number, readonly height: number, readonly fps: number) { if (width * height * 4 <= 0 || width > 1200 || height > 1200) throw new Error('A GIF can be at most 1200 pixels wide and high.'); }
  add(data: Uint8Array | Uint8ClampedArray) { if (data.length !== this.width * this.height * 4) throw new Error('A frame of the GIF has the wrong size.'); this.frames.push({ data }); }
  get count() { return this.frames.length; }
  /** `rest` gives the page a moment between frames, so it never freezes. */
  async finish(rest: () => Promise<void> = async () => undefined): Promise<Uint8Array> {
    const { width: w, height: h, frames } = this; if (!frames.length) throw new Error('The GIF has no frames.');
    const pal = palette(frames.length > 12 ? frames.filter((_, i) => i % Math.ceil(frames.length / 12) === 0) : frames); const near = new Int16Array(32768).fill(-1); const parts: Uint8Array[] = []; const put = (...b: number[]) => parts.push(Uint8Array.from(b)); const two = (n: number) => [n & 255, (n >> 8) & 255];
    const find = (r: number, g: number, b: number) => { const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3); if (near[k] >= 0) return near[k]; let best = 0, d = 1e9; for (let i = 0; i < pal.length; i++) { const p = pal[i], x = p[0] - r, y = p[1] - g, z = p[2] - b, s = 2 * x * x + 4 * y * y + 3 * z * z; if (s < d) { d = s; best = i; } } near[k] = best; return best; };
    put(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...two(w), ...two(h), 0xf7, 0, 0); const table = new Uint8Array(768); pal.forEach((c, i) => table.set(c, i * 3)); parts.push(table); put(0x21, 0xff, 0x0b, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    const spread = pal.length > 200 ? 10 : 4; let before: Uint8Array | null = null; let shown = 0;
    for (let f = 0; f < frames.length; f++) {
      const d = frames[f].data, now = new Uint8Array(w * h), send = new Uint8Array(w * h); const v = (x: number) => (x < 0 ? 0 : x > 255 ? 255 : x | 0);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const q = i * 4, t = BAYER[((y & 3) << 2) | (x & 3)] * spread; now[i] = find(v(d[q] + t), v(d[q + 1] + t), v(d[q + 2] + t)); send[i] = before && before[i] === now[i] ? 255 : now[i]; }
      const until = Math.round(((f + 1) * 100) / this.fps), delay = Math.max(2, until - shown); shown += delay; // times add up exactly, so the animation is as long as it was drawn
      put(0x21, 0xf9, 4, before ? 0x05 : 0x04, ...two(delay), before ? 255 : 0, 0); put(0x2c, 0, 0, 0, 0, ...two(w), ...two(h), 0, 8); parts.push(lzw(send, 8)); before = now; await rest();
    }
    put(0x3b); const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
  }
}
