/** Video effects library ("skills"): cinematic colour grade, film grain, vignette, light leaks, glitch cuts, camera shake, holographic HUD,
 *  gold dust, parallax glow, lens flare. All are drawn on the recorder's canvas with plain 2D drawing (no download, no cost) and are cheap
 *  enough to keep the frame rate steady. The recorder picks a different set of skills for every take. */
export type SkillId = 'leak' | 'glitch' | 'shake' | 'hud' | 'dust' | 'flare' | 'parallax' | 'scan' | 'chroma' | 'punch' | 'bloom' | 'bars' | 'speed' | 'sparks';
export const GRADES = [
  { name: 'Teal & orange grade', a: 'rgba(0,150,170,.16)', b: 'rgba(255,120,40,.14)' },
  { name: 'Gold HDR grade', a: 'rgba(255,190,60,.12)', b: 'rgba(120,60,0,.14)' },
  { name: 'Cool steel grade', a: 'rgba(60,120,255,.14)', b: 'rgba(0,0,40,.18)' },
  { name: 'Warm cinema grade', a: 'rgba(255,160,90,.12)', b: 'rgba(60,0,80,.16)' },
  { name: 'Emerald night grade', a: 'rgba(16,185,129,.14)', b: 'rgba(0,30,40,.20)' },
  { name: 'Royal violet grade', a: 'rgba(139,92,246,.15)', b: 'rgba(20,0,60,.18)' },
  { name: 'Sunset fire grade', a: 'rgba(251,113,60,.15)', b: 'rgba(120,10,40,.16)' },
  { name: 'Clean bright grade', a: 'rgba(255,255,255,.10)', b: 'rgba(80,140,255,.08)' },
];
export const SKILL_NAMES: Record<SkillId, string> = { leak: 'Light leaks', glitch: 'Glitch cuts', shake: 'Camera shake on impacts', hud: 'Holographic HUD', dust: 'Gold dust particles', flare: 'Cinematic lens flare', parallax: 'Parallax glow depth', scan: 'Scan-line reveal', chroma: 'Chromatic edge split', punch: 'Zoom punch on every cut', bloom: 'Highlight bloom', bars: 'Cinematic letterbox open', speed: 'Speed lines on transitions', sparks: 'Gold sparks burst' };
export const ALL_SKILLS: SkillId[] = ['leak', 'glitch', 'shake', 'hud', 'dust', 'flare', 'parallax', 'scan', 'chroma', 'punch', 'bloom', 'bars', 'speed', 'sparks'];
const ALL = ALL_SKILLS;

/** What the owner chose in the Edit Suite. Anything left on "auto" is picked by the agent for each take. */
export interface EditStyle { grade: number | 'auto'; skills: SkillId[] | 'auto'; intensity: number; grain: boolean; vignette: boolean; music: number; }
export const DEFAULT_EDIT: EditStyle = { grade: 'auto', skills: 'auto', intensity: 1, grain: true, vignette: true, music: 1 };
const EDIT_KEY = 'ppfx_edit_style';
export function readEdit(): EditStyle {
  try { const j = JSON.parse(localStorage.getItem(EDIT_KEY) || 'null'); if (!j) return { ...DEFAULT_EDIT };
    return { grade: typeof j.grade === 'number' && j.grade >= 0 && j.grade < GRADES.length ? j.grade : 'auto', skills: Array.isArray(j.skills) ? j.skills.filter((x: string) => (ALL as string[]).includes(x)) : 'auto',
      intensity: Math.min(1.6, Math.max(0.3, Number(j.intensity) || 1)), grain: j.grain !== false, vignette: j.vignette !== false, music: Math.min(1.5, Math.max(0, j.music === 0 ? 0 : Number(j.music) || 1)) };
  } catch { return { ...DEFAULT_EDIT }; }
}
export function saveEdit(e: EditStyle) { try { localStorage.setItem(EDIT_KEY, JSON.stringify(e)); } catch { /* storage unavailable */ } }

/** Eight of the fourteen skills (or exactly the ones the owner switched on), a different mix every take; colour grade, grain and vignette follow the Edit Suite. */
export function pickSkills(take: number, edit: EditStyle = readEdit()): { grade: (typeof GRADES)[number]; skills: SkillId[]; labels: string[]; edit: EditStyle } {
  const grade = GRADES[typeof edit.grade === 'number' ? edit.grade : take % GRADES.length];
  let uniq: SkillId[];
  if (edit.skills !== 'auto') uniq = [...new Set(edit.skills)];
  else { const start = (take * 5) % ALL.length; uniq = []; for (let k = 0; k < ALL.length && uniq.length < 8; k++) { const s = ALL[(start + k * 3 + (k > 4 ? 1 : 0)) % ALL.length]; if (!uniq.includes(s)) uniq.push(s); } for (const s of ALL) { if (uniq.length >= 8) break; if (!uniq.includes(s)) uniq.push(s); } }
  return { grade, skills: uniq, edit, labels: [grade.name, ...(edit.grain ? ['Film grain'] : []), ...(edit.vignette ? ['Vignette'] : []), ...uniq.map((s) => SKILL_NAMES[s])] };
}

export interface FxState { W: number; H: number; U: number; accent: string; t: number; since: number; i: number; kind: string; box: { x: number; y: number; w: number; h: number }; v: CanvasImageSource; shot: { x: number; y: number; w: number; h: number }; take: number; prog?: number; skills: SkillId[]; grade: (typeof GRADES)[number]; edit?: EditStyle }

let grain: CanvasPattern | null = null;
function grainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grain) return grain; try { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const d = g.createImageData(128, 128); for (let k = 0; k < d.data.length; k += 4) { const n = Math.random() * 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = n; d.data[k + 3] = 255; } g.putImageData(d, 0, 0); grain = ctx.createPattern(c, 'repeat'); } catch { grain = null; } return grain;
}
const dust = Array.from({ length: 46 }, (_, k) => ({ x: (k * 97 % 100) / 100, y: (k * 53 % 100) / 100, s: 0.5 + (k % 5) * 0.35, v: 0.012 + (k % 7) * 0.006, p: k * 1.7 }));
const has = (st: FxState, s: SkillId) => st.skills.includes(s);
const inten = (st: FxState) => st.edit?.intensity ?? 1;
let bloomCv: HTMLCanvasElement | null = null;

/** Extra size of the screen on a cut: the "zoom punch" skill makes every transition hit harder, scaled by the intensity slider. */
export function fxPunch(st: FxState): number { const k = Math.max(0, 1 - st.since / 0.45); return 1 + (has(st, 'punch') ? 0.11 : 0.06) * inten(st) * k * k; }

/** Behind the screen: parallax glow orbs and gold dust drifting at different speeds. */
export function fxBack(ctx: CanvasRenderingContext2D, st: FxState) {
  ctx.save();
  if (has(st, 'parallax')) { ctx.globalCompositeOperation = 'screen'; for (let k = 0; k < 3; k++) { const r = (260 + k * 120) * st.U; const x = st.W * (0.2 + 0.3 * k) + Math.sin(st.t * (0.3 + k * 0.17) + k) * 120 * st.U * (k + 1); const y = st.H * (0.25 + 0.25 * k) + Math.cos(st.t * (0.25 + k * 0.11)) * 90 * st.U * (k + 1); const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, st.accent + '30'); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); } }
  if (has(st, 'dust')) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = st.accent; for (const d of dust) { const y = ((d.y - st.t * d.v) % 1 + 1) % 1; const x = (d.x + Math.sin(st.t * 0.6 + d.p) * 0.02 + 1) % 1; ctx.globalAlpha = 0.25 + 0.25 * Math.sin(st.t * 2 + d.p); ctx.beginPath(); ctx.arc(x * st.W, y * st.H, d.s * 2.2 * st.U, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
}

/** Shake offset for the first moments of each cut (impact), zero otherwise. */
export function fxShake(st: FxState): { x: number; y: number } {
  if (!has(st, 'shake') || st.since > 0.28 || st.i === 0) return { x: 0, y: 0 }; const k = (1 - st.since / 0.28) ** 2 * 9 * st.U; return { x: Math.sin(st.t * 91) * k, y: Math.cos(st.t * 77) * k };
}

/** Inside the screen clip: colour grade, light leak, glitch slices, scan line, HUD, grain. */
export function fxScreen(ctx: CanvasRenderingContext2D, st: FxState) {
  const { x, y, w, h } = st.box; ctx.save();
  // cinematic colour grade (soft light, so the app stays readable)
  ctx.globalCompositeOperation = 'soft-light'; const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, st.grade.a); g.addColorStop(1, st.grade.b); ctx.fillStyle = g; ctx.globalAlpha = Math.min(1, inten(st)); ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  if (has(st, 'bloom')) { try { bloomCv ||= document.createElement('canvas'); bloomCv.width = 96; bloomCv.height = Math.max(24, Math.round(96 * h / w)); const bx = bloomCv.getContext('2d')!; bx.drawImage(st.v, st.shot.x, st.shot.y, st.shot.w, st.shot.h, 0, 0, bloomCv.width, bloomCv.height); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.16 * inten(st); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bloomCv, x, y, w, h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } catch { /* effects never stop a recording */ } }
  if (has(st, 'chroma') && st.since < 0.4 && st.i > 0) { const a = 1 - st.since / 0.4; const o = 7 * st.U * a * inten(st); ctx.globalCompositeOperation = 'lighten'; ctx.globalAlpha = 0.28 * a; ctx.drawImage(st.v, st.shot.x, st.shot.y, st.shot.w, st.shot.h, x - o, y, w, h); ctx.drawImage(st.v, st.shot.x, st.shot.y, st.shot.w, st.shot.h, x + o, y, w, h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  if (has(st, 'leak')) { const ph = (st.t * 0.22 + st.take * 0.31) % 1; const lx = x + w * ph; const gr = ctx.createRadialGradient(lx, y + h * 0.2, 0, lx, y + h * 0.2, w * 0.45); gr.addColorStop(0, 'rgba(255,170,60,.22)'); gr.addColorStop(1, 'transparent'); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); }
  ctx.globalCompositeOperation = 'source-over';
  if (has(st, 'glitch') && st.since < 0.2 && st.i > 0) { const a = 1 - st.since / 0.2; for (let k = 0; k < 4; k++) { const by = Math.random() * 0.85; const bh = 0.03 + Math.random() * 0.07; const off = (Math.random() - 0.5) * w * 0.12 * a; ctx.drawImage(st.v, st.shot.x, st.shot.y + st.shot.h * by, st.shot.w, st.shot.h * bh, x + off, y + h * by, w, h * bh); } ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.25 * a; ctx.fillStyle = '#ff2a6d'; ctx.fillRect(x - 6 * st.U, y, w, h); ctx.fillStyle = '#05d9e8'; ctx.fillRect(x + 6 * st.U, y, w, h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  if (has(st, 'scan')) { const sy = y + ((st.t * 0.35) % 1) * h; const sg = ctx.createLinearGradient(0, sy - 40 * st.U, 0, sy + 40 * st.U); sg.addColorStop(0, 'transparent'); sg.addColorStop(0.5, st.accent + '38'); sg.addColorStop(1, 'transparent'); ctx.fillStyle = sg; ctx.fillRect(x, sy - 40 * st.U, w, 80 * st.U); }
  if (has(st, 'hud')) { const L = 46 * st.U; ctx.strokeStyle = st.accent; ctx.lineWidth = 4 * st.U; ctx.globalAlpha = 0.85; for (const [cx, cy, dx, dy] of [[x + 14 * st.U, y + 14 * st.U, 1, 1], [x + w - 14 * st.U, y + 14 * st.U, -1, 1], [x + 14 * st.U, y + h - 14 * st.U, 1, -1], [x + w - 14 * st.U, y + h - 14 * st.U, -1, -1]] as number[][]) { ctx.beginPath(); ctx.moveTo(cx, cy + dy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx * L, cy); ctx.stroke(); } ctx.globalAlpha = 0.7; ctx.fillStyle = st.accent; ctx.font = `700 ${16 * st.U}px monospace`; ctx.textBaseline = 'top'; ctx.fillText(`REC ● ${st.t.toFixed(1).padStart(5, '0')}s  ·  PRIMEPIPFX LIVE`, x + 28 * st.U, y + 24 * st.U); ctx.globalAlpha = 1; }
  const gp = st.edit?.grain === false ? null : grainPattern(ctx); if (gp) { ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.08; ctx.save(); ctx.translate(Math.random() * 128, Math.random() * 128); ctx.fillStyle = gp; ctx.fillRect(x - 128, y - 128, w + 256, h + 256); ctx.restore(); }
  ctx.restore();
}

/** Over the whole frame: vignette, and a cinematic lens flare that sweeps across the opening and the ending. */
export function fxFront(ctx: CanvasRenderingContext2D, st: FxState) {
  ctx.save(); const { W, H } = st; if (st.edit?.vignette !== false) { const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'transparent'); vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.7, 0.45 * inten(st))})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); }
  if (has(st, 'bars') && st.kind === 'intro' && st.since < 1.3) { const p = st.since / 1.3; const bh = H * 0.11 * (1 - p) * (1 - p); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); }
  if (has(st, 'speed') && st.since < 0.38 && st.i > 0) { const a = 1 - st.since / 0.38; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; for (let k = 0; k < 22; k++) { const ang = (k / 22) * Math.PI * 2 + st.i * 0.7; const r0 = Math.min(W, H) * (0.38 + 0.08 * ((k * 7) % 5) / 5); const r1 = r0 + (90 + ((k * 13) % 7) * 26) * st.U * (0.4 + a); ctx.globalAlpha = 0.5 * a * Math.min(1, inten(st)); ctx.lineWidth = (2 + (k % 3)) * st.U; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(ang) * r0, H / 2 + Math.sin(ang) * r0); ctx.lineTo(W / 2 + Math.cos(ang) * r1, H / 2 + Math.sin(ang) * r1); ctx.stroke(); } ctx.globalAlpha = 1; }
  if (has(st, 'sparks') && st.since < 0.9 && st.i > 0) { const p = st.since / 0.9; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = st.accent; for (let k = 0; k < 34; k++) { const ang = ((k * 137.5 + st.i * 41) % 360) * Math.PI / 180; const sp = (180 + ((k * 29) % 11) * 38) * st.U; const d = sp * (1 - (1 - p) * (1 - p)); const sx = st.box.x + st.box.w / 2 + Math.cos(ang) * d; const sy = st.box.y + st.box.h / 2 + Math.sin(ang) * d + 120 * st.U * p * p; ctx.globalAlpha = (1 - p) * 0.9 * Math.min(1, inten(st)); ctx.beginPath(); ctx.arc(sx, sy, (1.5 + (k % 4)) * st.U * (1 - p * 0.6), 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  if (has(st, 'flare') && (st.kind === 'intro' || st.kind === 'outro') && st.since < 1.6) { const p = st.since / 1.6; const fx = W * (-0.1 + 1.2 * p); const fy = H * 0.3; const a = Math.sin(Math.PI * p); ctx.globalCompositeOperation = 'screen'; const rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, 220 * st.U); rg.addColorStop(0, `rgba(255,240,200,${0.8 * a})`); rg.addColorStop(0.3, `rgba(255,170,60,${0.35 * a})`); rg.addColorStop(1, 'transparent'); ctx.fillStyle = rg; ctx.fillRect(fx - 240 * st.U, fy - 240 * st.U, 480 * st.U, 480 * st.U); ctx.globalAlpha = 0.55 * a; ctx.fillStyle = 'rgba(255,220,150,1)'; ctx.fillRect(0, fy - 2 * st.U, W, 4 * st.U); for (let k = 1; k <= 3; k++) { ctx.globalAlpha = 0.25 * a; ctx.fillStyle = k % 2 ? '#7dd3fc' : '#fda4af'; ctx.beginPath(); ctx.arc(fx + (W / 2 - fx) * k * 0.5, fy + (H / 2 - fy) * k * 0.5, (30 + k * 14) * st.U, 0, Math.PI * 2); ctx.fill(); } }
  // retention overlay used by every short-form platform: a thin progress bar (viewers stay when they can see the end) and a pulsing dot on the opening second
  if (typeof st.prog === 'number') { const bh = Math.max(4, Math.round(8 * st.U)); const y = Math.round(H * 0.035); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(W * 0.06, y, W * 0.88, bh); ctx.fillStyle = st.accent; ctx.fillRect(W * 0.06, y, W * 0.88 * Math.min(1, Math.max(0, st.prog)), bh); }
  if (st.i === 0 && st.since < 1.2) { const a = 0.5 * (1 - st.since / 1.2); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
