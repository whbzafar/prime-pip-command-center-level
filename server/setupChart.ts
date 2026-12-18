/**
 * Server-side chart images, including the white H1 SBT capture used for WhatsApp notices.
 */
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import type { DrawingXLoc, IndicatorModel } from '@luxalgo/vela';
import { loadSbtBars } from './sbt/sbtScanner.js';
import { fmtP } from './sbt/levelEvents.js';
import { FONT_BOLD_B64, FONT_REG_B64 } from './setupFont.js';

export interface SetupImageInput {
  symbol: string; display: string; side: 1 | -1; level?: 1 | 2; kind: 'ACTIVATED' | 'READY' | 'APPROACHING' | 'TOUCHED';
  models?: string[]; price?: number; stop?: number; target?: number; zoneTop?: number; zoneBottom?: number;
  /** Close time of the newest candle (ms). */
  asOf: number; pip?: number; feed?: string;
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
  const bars = await loadSbtBars(symbol, 'h1', asOf + 1, count + 4);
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


const axisTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Render the same checked Pine drawing model when a browser capture is unavailable. */
import type {LevelEvent} from './sbt/levelEvents.js'
import {period} from './sbt/position.js'
export function renderSbtModelImage(feed: string, history: Bar[], model: IndicatorModel, digits: number,trade?:LevelEvent): Buffer {
  ensureFonts();
  const width = 1280, height = 820, left = 15, right = 1178, top = 82, bottom = 773;
  const chart = createCanvas(width, height);
  const ctx = chart.getContext('2d');
  const first = Math.max(0, history.length - 74);
  const bars = history.slice(first);
  const xStep = (right - left - (trade?235:0)) / (bars.length + 3);
  const indexAt = (time: number) => {
    let low = 0, high = history.length - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (history[mid].time < time) low = mid + 1;
      else high = mid;
    }
    const close = history[low];
    if (low > 0 && close.time > time) return low - (close.time - time) / (close.time - history[low - 1].time);
    return low + (time - close.time) / period(trade?.frame);
  };
  const anchor = model.anchorTime == null ? 0 : indexAt(model.anchorTime);
  const index = (value: number, xloc: DrawingXLoc = 'bar_time') => xloc === 'bar_time' ? indexAt(value) : anchor + value;
  const x = (value: number, xloc: DrawingXLoc = 'bar_time') => left + xStep * (0.5 + index(value, xloc) - first);
  const high = Math.max(trade?.stop??-Infinity,trade?.target??-Infinity,...bars.map(bar => bar.high));
  const low = Math.min(trade?.stop??Infinity,trade?.target??Infinity,...bars.map(bar => bar.low));
  const inset = Math.max((high - low) * 0.12, 10 ** -digits);
  const priceTop = high + inset, priceBottom = low - inset;
  const y = (price: number) => top + (bottom - top) * (priceTop - price) / (priceTop - priceBottom);
  const txt = (value: string, px: number, py: number, size: number, color = '#172235', bold = false, maxWidth?: number) => {
    if (!value || !Number.isFinite(px) || !Number.isFinite(py)) return;
    ctx.fillStyle = color;
    ctx.font = size + 'px ' + (bold ? 'PPBold' : 'PPReg') + ', sans-serif';
    if (maxWidth && maxWidth > 0) ctx.fillText(value, px, py, maxWidth);
    else ctx.fillText(value, px, py);
  };
  const line = (points: Array<[number, number]>, color: string, size = 1, style = 'solid') => {
    if (points.length < 2 || !points.every(pair => pair.every(Number.isFinite))) return;
    ctx.setLineDash(style === 'dashed' ? [6, 4] : style === 'dotted' ? [2, 3] : []);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const [broker, symbol] = feed.split(':');
  const last = bars.at(-1)!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e6edff';
  const offset = 35 + 13 * symbol.length;
  ctx.fillRect(offset, 9, 35, 25);
  txt(symbol, 15, 27, 17, '#111827', true);
  txt(trade?.frame||'1h', offset + 10, 27, 14, '#245ce5', true);
  txt(broker === 'BINANCE' ? 'Binance' : 'FOREX.com', offset + 47, 26, 15, '#52647a');
  line([[0, 44], [width, 44]], '#e0e4ec');
  txt(model.shorttitle || model.title, left, 71, 15, '#243247', true);

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  for (const box of model.boxes ?? []) {
    const x1 = x(box.left, box.xloc), x2 = x(box.right, box.xloc);
    const bx = box.extend === 'left' || box.extend === 'both' ? left : Math.min(x1, x2);
    const end = box.extend === 'right' || box.extend === 'both' ? right : Math.max(x1, x2);
    const by = y(Math.max(box.top, box.bottom)), h = Math.abs(y(box.top) - y(box.bottom));
    if (end <= left || bx >= right || by + h < top || by > bottom) continue;
    if (box.bgColor) { ctx.fillStyle = box.bgColor; ctx.fillRect(bx, by, end - bx, h); }
    if (box.borderColor) line([[bx, by], [end, by], [end, by + h], [bx, by + h], [bx, by]], box.borderColor, Math.max(1, box.borderWidth), box.borderStyle);
    const min = Math.max(left, bx) + 5, max = Math.min(right, end) - 4;
    txt(box.text ?? '', min, Math.min(bottom - 4, Math.max(top + 13, by + h / 2 + 5)), 13, box.textColor || '#344258', true, max - min);
  }
  for (const bar of bars) {
    const px = x(bar.time), color = bar.close >= bar.open ? '#089981' : '#f23645';
    const half = Math.max(1, xStep * 0.34);
    line([[px, y(bar.high)], [px, y(bar.low)]], color);
    ctx.fillStyle = color;
    ctx.fillRect(px - half, y(Math.max(bar.open, bar.close)), half * 2, Math.max(1, Math.abs(y(bar.open) - y(bar.close))));
  }
  for (const item of model.lines ?? []) {
    if (item.invisible) continue;
    const x1 = x(item.x1, item.xloc), x2 = x(item.x2, item.xloc);
    const y1 = y(item.y1), y2 = y(item.y2);
    const slope = x1 === x2 ? 0 : (y2 - y1) / (x2 - x1);
    const start = item.extend === 'left' || item.extend === 'both' ? left : x1;
    const end = item.extend === 'right' || item.extend === 'both' ? right : x2;
    line([[start, y1 + slope * (start - x1)], [end, y2 + slope * (end - x2)]], item.color || '#53637b', Math.max(1, item.width), item.style);
  }
  for (const shape of model.polylines ?? []) {
    const points: Array<[number, number]> = shape.points.map(point => [x(point.x, point.xloc), y(point.price)]);
    if (shape.closed && points.length) points.push(points[0]);
    if (shape.lineColor) line(points, shape.lineColor, Math.max(1, shape.lineWidth), shape.lineStyle);
  }
  for (const label of model.labels ?? []) {
    const candle = history[Math.round(index(label.x, label.xloc))];
    const price = label.yloc === 'abovebar' ? candle?.high : label.yloc === 'belowbar' ? candle?.low : label.y;
    if (!Number.isFinite(price)) continue;
    const px = x(label.x, label.xloc), py = y(price);
    if (!label.text || !Number.isFinite(px) || !Number.isFinite(py) || px < left - 10 || px > right + 10 || py < top || py > bottom) continue;
    const size = /^[123]$/.test(label.text.trim()) ? 17 : 13;
    const down = label.style.includes('down') || label.yloc === 'abovebar';
    const markerY = py + (down ? -8 : 18);
    ctx.font = size + 'px PPBold, sans-serif';
    const labelWidth = Math.min(ctx.measureText(label.text).width, 260);
    const bubble = label.style !== 'none' && label.style !== 'text_outline' && !label.noFill;
    if (bubble) {
      ctx.fillStyle = label.color || '#425066';
      ctx.fillRect(px - labelWidth / 2 - 5, markerY - size, labelWidth + 10, size + 5);
    }
    txt(label.text, px - labelWidth / 2, markerY, size, label.textColor || (bubble ? '#fff' : '#344258'), true, labelWidth);
  }
  line([[left, y(last.close)], [right, y(last.close)]], '#078d80', 1, 'dotted');

  const table = model.tables?.find(value => value.cells.length && value.cells.some(row => row.some(cell => cell?.text)));
  if (table) {
    const rows = table.cells.slice(0, 12);
    const columns = Math.min(4, Math.max(...rows.map(row => row.length)));
    const cellWidth = columns === 2 ? 134 : 90;
    const tableX = right - (trade?270:0) - columns * cellWidth - 8;
    rows.forEach((row, index) => row.slice(0, columns).forEach((cell, column) => {
      const px = tableX + column * cellWidth, py = top + 6 + index * 19;
      ctx.fillStyle = cell?.bgColor || table.bgColor || '#242e41';
      ctx.fillRect(px, py, cellWidth, 19);
      ctx.strokeStyle = table.borderColor || '#465267';
      ctx.strokeRect(px, py, cellWidth, 19);
      txt(cell?.text ?? '', px + 5, py + 13, 11, cell?.textColor || '#fff', cell?.bold, cellWidth - 10);
    }));
  }
  ctx.restore();
  if(trade){
    const start=right-245,end=right-7,entry=y(trade.price!)
    ctx.fillStyle='#fff'
    ctx.fillRect(start,top,245,bottom-top)
    txt((trade.side===1?'LONG':'SHORT')+'   /   1:2    '+trade.frame+'   /   '+(trade.frame==='M5'?'H4 ':'')+'L'+trade.level,360,27,17,'#192b42',true)
    txt(trade.contextLabel||'',765,27,14,'#475569',true,480)
    txt(trade.models?.join(' + ')||'SBT',360,69,15,'#344258',true,390)
    if(trade.breakeven)txt('Break-even at '+trade.breakeven.toFixed(digits),765,69,14,'#475569',true)
    for(const [v,color,shade] of [[trade.target!,'#00785e','#caf5e8'],[trade.stop!,'#be2942','#ffdde2']] as const){
      ctx.fillStyle=shade
      ctx.fillRect(start,entry,end-start,y(v)-entry)
      line([[start-25,y(v)],[end,y(v)]],color,2)
    }
    line([[start-25,entry],[end,entry]],'#1e293b',2)
    const levels=[[trade.target!,'TP','#00785e'],[trade.price!,'Entry','#243249'],[trade.stop!,'SL','#be2942']] as const
    const ordered=[...levels].sort((a,b)=>b[0]-a[0])
    ordered.forEach(([v,label,color],i)=>{
      const at=i===1?entry:i===0?Math.min(y(v),entry-34):Math.max(y(v),entry+34)
      ctx.fillStyle=color
      ctx.fillRect(start+42,at-14,186,28)
      txt(label+'  '+v.toFixed(digits),start+52,at+5,15,'#fff',true,165)
    })
  }
  line([[left, bottom], [right, bottom], [right, top]], '#d7deea');
  for (let i = 0; i <= 8; i++) {
    const tick = priceBottom + (priceTop - priceBottom) * i / 8;
    txt(tick.toFixed(digits), right + 10, y(tick) + 4, 13, '#475569');
  }
  ctx.fillStyle = '#078d80';
  ctx.fillRect(right, y(last.close) - 10, width - right - 5, 20);
  txt(last.close.toFixed(digits), right + 7, y(last.close) + 5, 13, '#fff', true, width - right - 12);
  for (const bar of bars.filter((_, i) => i % 12 === 0)) {
    txt(axisTime.format(bar.time).replace(',', ''), x(bar.time) - 7, bottom + 26, 12, '#475569');
  }
  return chart.toBuffer('image/jpeg', 92);
}
