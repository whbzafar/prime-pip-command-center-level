/**
 * Pure helpers for screen understanding without a heavy model: cheap change detection decides WHEN a frame is worth
 * analysing, and the changed region decides WHERE to look. Runs in the browser and on the server (no DOM / Node APIs).
 */
export interface Gray { w: number; h: number; d: Uint8Array }

/** RGBA pixels -> small grayscale grid (box average). */
export function downsampleGray(rgba: ArrayLike<number>, w: number, h: number, gw = 32, gh = 18): Gray {
  const d = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x0 = Math.floor((gx * w) / gw), x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / gw));
    const y0 = Math.floor((gy * h) / gh), y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / gh));
    let s = 0, n = 0;
    for (let y = y0; y < y1; y += Math.max(1, (y1 - y0) >> 2)) for (let x = x0; x < x1; x += Math.max(1, (x1 - x0) >> 2)) { const i = (y * w + x) * 4; s += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]; n++; }
    d[gy * gw + gx] = n ? Math.round(s / n) : 0;
  }
  return { w: gw, h: gh, d };
}

export interface Change { score: number; cells: number; bbox: { x: number; y: number; w: number; h: number } | null }
/** score = fraction of cells whose brightness moved by more than `cellDelta`; bbox = box (in grid cells) around them. */
export function change(a: Gray | null, b: Gray, cellDelta = 18): Change {
  if (!a || a.w !== b.w || a.h !== b.h) return { score: 1, cells: b.d.length, bbox: { x: 0, y: 0, w: b.w, h: b.h } };
  let cells = 0, x0 = b.w, y0 = b.h, x1 = -1, y1 = -1;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (Math.abs(a.d[y * b.w + x] - b.d[y * b.w + x]) > cellDelta) { cells++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { score: cells / b.d.length, cells, bbox: cells ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
}

/**
 * Adaptive sampler: looks often while things change, backs off while the screen is still, and only asks for a keyframe
 * when a meaningful change has settled (so a half-drawn candle or a cursor move is not a keyframe).
 */
export class AdaptiveSampler {
  private last: Gray | null = null; private lastKey: Gray | null = null; private pending = false; private still = 0; private interval: number;
  constructor(private opt = { minMs: 400, maxMs: 3000, trigger: 0.04, settle: 0.01 }) { this.interval = opt.minMs; }
  get nextDelayMs() { return this.interval; }
  /** Returns true when the frame should be sent as a keyframe now. */
  push(g: Gray): boolean {
    const vsLast = change(this.last, g).score; this.last = g;
    if (!this.lastKey) { this.lastKey = g; this.interval = this.opt.minMs; return true; } // first frame is always a keyframe
    const vsKey = change(this.lastKey, g).score;
    if (vsKey >= this.opt.trigger) this.pending = true;
    if (vsLast <= this.opt.settle) { this.still++; this.interval = Math.min(this.opt.maxMs, this.opt.minMs * (1 + this.still)); } else { this.still = 0; this.interval = this.opt.minMs; }
    if (this.pending && vsLast <= this.opt.settle) { this.pending = false; this.lastKey = g; return true; }
    return false;
  }
}
