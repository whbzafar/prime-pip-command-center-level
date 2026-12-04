/**
 * SETUP CHART IMAGE — draws the picture that goes to WhatsApp with every trade setup:
 * the last H1 candles of the pair with the Prime Pip SBT levels applied (Level zone, entry, stop loss,
 * take profit, model names, signal marker). It is drawn on the server from the same candles the scanner
 * used, so no browser, no screenshot service and no cost are involved.
 */
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { CATALOG } from '../src/components/chartAnalysis/fullHistoryDatafeed';
import { loadBars } from './sbt/sbtScanner.js';
import { fmtP } from './sbt/levelEvents.js';
import { FONT_BOLD_B64, FONT_REG_B64 } from './setupFont.js';

export interface SetupImageInput {
  symbol: string; display: string; side: 1 | -1; level?: 1 | 2; kind: 'ACTIVATED' | 'READY';
  models?: string[]; price?: number; stop?: number; target?: number; zoneTop?: number; zoneBottom?: number;
  /** Close time of the newest candle (ms). */
  asOf: number; pip?: number;
}
type Bar = { time: number; open: number; high: number; low: number; close: number };

let fonts = false;
function ensureFonts() {
  if (fonts) return; fonts = true;
  try { GlobalFonts.register(Buffer.from(FONT_BOLD_B64, 'base64'), 'PPBold'); GlobalFonts.register(Buffer.from(FONT_REG_B64, 'base64'), 'PPReg'); } catch { /* system fonts are used */ }
}
const H1 = 3_600_000;
const PKT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const pktStamp = (t: number) => `${PKT.format(new Date(t)).replace(',', '')} PKT`;

export async function candlesFor(symbol: string, asOf: number, count = 72): Promise<Bar[]> {
  const e = CATALOG.find((c) => c.ticker === symbol); if (!e) return [];
  const bars = await loadBars(e, 'h1', asOf + 1, count + 4);
  return bars.filter((b) => b.time + H1 <= asOf + 1).slice(-count);
}

export async function renderSetupImage(s: SetupImageInput, barsIn?: Bar[]): Promise<Buffer> {
  ensureFonts();
  let bars = barsIn || []; if (!bars.length) { try { bars = await candlesFor(s.symbol, s.asOf); } catch { bars = []; } }
  const W = 1280, Hh = 860; const cv = createCanvas(W, Hh); const g = cv.getContext('2d');
  const buy = s.side > 0; const accent = buy ? '#22c55e' : '#ef4444'; const dark = '#0b1220';
  // background
  const bg = g.createLinearGradient(0, 0, 0, Hh); bg.addColorStop(0, '#0b1220'); bg.addColorStop(1, '#101a2e'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  const B = (px: number) => `700 ${px}px PPBold, DejaVu Sans, sans-serif`; const R = (px: number) => `400 ${px}px PPReg, DejaVu Sans, sans-serif`;

  // header
  g.fillStyle = accent; roundRect(g, 40, 28, 120, 46, 10); g.fill();
  g.fillStyle = dark; g.font = B(26); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(buy ? 'BUY' : 'SELL', 100, 52);
  g.textAlign = 'left'; g.fillStyle = '#f8fafc'; g.font = B(40); g.fillText(s.display, 178, 51);
  const nameW = g.measureText(s.display).width; g.font = R(24); g.fillStyle = '#94a3b8';
  const sub = s.kind === 'ACTIVATED' ? `H1  ·  Level ${s.level ?? ''} activated` : `H1  ·  Level ${s.level ?? ''} model ready`;
  g.fillText(sub, 178 + nameW + 22, 54);
  g.textAlign = 'right'; g.fillStyle = '#fbbf24'; g.font = B(24); g.fillText('PRIME PIP SBT INDICATOR', W - 40, 44); g.fillStyle = '#64748b'; g.font = R(18); g.fillText(`${pktStamp(s.asOf)}`, W - 40, 72); g.textAlign = 'left';
  const models = (s.models || []).join(' + ');
  if (models) { g.fillStyle = '#e2e8f0'; g.font = B(24); g.fillText(`Model: ${models}`, 40, 108); }

  // chart frame
  const cx0 = 40, cx1 = 1100, cy0 = 135, cy1 = 700; const cw = cx1 - cx0, ch = cy1 - cy0;
  g.fillStyle = 'rgba(15,23,42,0.85)'; roundRect(g, cx0 - 10, cy0 - 10, cw + 180, ch + 40, 14); g.fill();
  const n = bars.length; const slots = Math.max(n, 40) + 10; const step = cw / slots;
  const vals: number[] = []; for (const b of bars) vals.push(b.high, b.low);
  for (const v of [s.price, s.stop, s.target, s.zoneTop, s.zoneBottom]) if (Number.isFinite(v as number)) vals.push(v as number);
  if (!vals.length) { g.fillStyle = '#94a3b8'; g.font = R(26); g.fillText('Chart data is not available for this pair right now.', 80, 400); return cv.toBuffer('image/png'); }
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.07 || 1; lo -= pad; hi += pad;
  const Y = (p: number) => cy1 - ((p - lo) / (hi - lo)) * ch; const X = (i: number) => cx0 + i * step + step / 2;
  // grid + price axis
  g.strokeStyle = 'rgba(148,163,184,0.12)'; g.lineWidth = 1; g.fillStyle = '#64748b'; g.font = R(16);
  for (let k = 0; k <= 6; k++) { const p = lo + ((hi - lo) * k) / 6; const y = Y(p); g.beginPath(); g.moveTo(cx0, y); g.lineTo(cx1, y); g.stroke(); g.fillText(fmtP(p, s.pip), cx1 + 8, y + 5); }
  // time axis
  g.textAlign = 'center'; for (let i = 6; i < n; i += 12) { g.fillText(PKT.format(new Date(bars[i].time)).replace(',', ''), X(i), cy1 + 22); } g.textAlign = 'left';
  const sigIdx = n - 1;
  // level zone
  if (Number.isFinite(s.zoneTop as number) && Number.isFinite(s.zoneBottom as number)) {
    const zy0 = Y(s.zoneTop!), zy1 = Y(s.zoneBottom!); const zx0 = X(Math.max(0, n - 30));
    g.fillStyle = 'rgba(251,191,36,0.16)'; g.fillRect(zx0, zy0, cx1 - zx0, Math.max(3, zy1 - zy0));
    g.strokeStyle = 'rgba(251,191,36,0.8)'; g.lineWidth = 1.5; g.strokeRect(zx0, zy0, cx1 - zx0, Math.max(3, zy1 - zy0));
    g.fillStyle = '#fbbf24'; g.font = B(17); g.fillText(`LEVEL ${s.level ?? ''} ZONE`, zx0 + 8, Math.min(zy0, zy1) - 8);
  }
  // risk / reward boxes
  if (s.kind === 'ACTIVATED' && Number.isFinite(s.price as number) && Number.isFinite(s.stop as number) && Number.isFinite(s.target as number)) {
    const x0 = X(sigIdx), ye = Y(s.price!), ys = Y(s.stop!), yt = Y(s.target!);
    g.fillStyle = 'rgba(34,197,94,0.14)'; g.fillRect(x0, Math.min(ye, yt), cx1 - x0, Math.abs(yt - ye));
    g.fillStyle = 'rgba(239,68,68,0.14)'; g.fillRect(x0, Math.min(ye, ys), cx1 - x0, Math.abs(ys - ye));
    const line = (y: number, col: string, dash: number[]) => { g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash); g.beginPath(); g.moveTo(x0, y); g.lineTo(cx1, y); g.stroke(); g.setLineDash([]); };
    line(ye, '#e2e8f0', [8, 5]); line(ys, '#ef4444', [3, 4]); line(yt, '#22c55e', [3, 4]);
    const tag = (y: number, text: string, col: string) => { g.fillStyle = col; roundRect(g, cx1 + 4, y - 12, 150, 24, 5); g.fill(); g.fillStyle = dark; g.font = B(15); g.fillText(text, cx1 + 10, y + 1); };
    tag(ye, `ENTRY ${fmtP(s.price, s.pip)}`, '#e2e8f0'); tag(ys, `SL ${fmtP(s.stop, s.pip)}`, '#fca5a5'); tag(yt, `TP ${fmtP(s.target, s.pip)}`, '#86efac');
  }
  // candles
  for (let i = 0; i < n; i++) {
    const b = bars[i]; const up = b.close >= b.open; const col = up ? '#26a69a' : '#ef5350'; const x = X(i);
    g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, Y(b.high)); g.lineTo(x, Y(b.low)); g.stroke();
    g.fillStyle = col; const y0 = Y(Math.max(b.open, b.close)), y1 = Y(Math.min(b.open, b.close)); g.fillRect(x - step * 0.34, y0, step * 0.68, Math.max(2, y1 - y0));
  }
  // signal marker
  if (n) {
    const b = bars[sigIdx]; const x = X(sigIdx); const my = buy ? Y(b.low) + 26 : Y(b.high) - 26;
    g.fillStyle = accent; g.beginPath(); if (buy) { g.moveTo(x, my - 18); g.lineTo(x - 13, my + 6); g.lineTo(x + 13, my + 6); } else { g.moveTo(x, my + 18); g.lineTo(x - 13, my - 6); g.lineTo(x + 13, my - 6); } g.closePath(); g.fill();
    g.font = B(15); g.textAlign = 'center'; g.fillStyle = '#f8fafc'; g.fillText(s.kind === 'ACTIVATED' ? `L${s.level ?? ''} SIGNAL` : `L${s.level ?? ''} READY`, x, buy ? my + 24 : my - 26); g.textAlign = 'left';
  }
  // info strip
  const rows: [string, string][] = s.kind === 'ACTIVATED'
    ? [['Entry (next H1 open)', `~${fmtP(s.price, s.pip)}`], ['Stop loss', fmtP(s.stop, s.pip)], ['Take profit', `${fmtP(s.target, s.pip)}  (1:2)`], ['Zone', `${fmtP(s.zoneBottom, s.pip)} - ${fmtP(s.zoneTop, s.pip)}`]]
    : [['Status', 'Model complete'], ['Zone', `${fmtP(s.zoneBottom, s.pip)} - ${fmtP(s.zoneTop, s.pip)}`], ['Activates', 'when an H1 candle tests the zone']];
  const colW = (W - 80) / rows.length; rows.forEach(([k, v], i) => { const x = 40 + i * colW; g.fillStyle = '#64748b'; g.font = R(18); g.fillText(k.toUpperCase(), x, 745); g.fillStyle = '#f1f5f9'; g.font = B(26); g.fillText(v, x, 780); });
  g.fillStyle = '#475569'; g.font = R(16); g.fillText('primepipfx.site  ·  Educational content, not financial advice. Trading carries risk.', 40, 833);
  return cv.toBuffer('image/png');
}

function roundRect(g: any, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
