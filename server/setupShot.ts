/**
 * Capture the same Vela renderer as Premium Trading and the same alert card
 * as Live Chat. Both images use the event and candles recorded by the scanner.
 */
import fs from 'fs';
import path from 'path';
import type { SetupImageInput } from './setupChart.js';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Page } from 'playwright-core';
import { TradeChatCard } from '../src/components/alerts/TradeChatCard.js';
import type { LevelEvent } from './sbt/levelEvents.js';

type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };
const CANDIDATES = [process.env.CHROMIUM_PATH || '', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const chromePath = () => CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
const velaFile = () => path.join(process.cwd(), 'node_modules/@luxalgo/vela/dist/vela.global.min.js');
export const shotAvailable = () => Boolean(chromePath()) && fs.existsSync(velaFile());

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

const PAGE = (s: SetupImageInput, stamp: string, fmt: (n?: number) => string) => {
  const buy = s.side > 0; const accent = buy ? '#22c55e' : '#ef4444';
  const act = s.kind === 'ACTIVATED';
  const status = { ACTIVATED: 'confirmed', READY: 'model ready', APPROACHING: 'approaching', TOUCHED: 'reached · forming candle' };
  const sub = `H1 · Level ${s.level ?? ''} ${status[s.kind]}`;
  const models = (s.models || []).map((m) => `<span class="chip">${esc(m)}</span>`).join('');
  const cells: [string, string][] = act
    ? [['Entry (next H1 open)', `~${fmt(s.price)}`], ['Stop loss', fmt(s.stop)], ['Take profit (1:2)', fmt(s.target)], ['Level zone', `${fmt(s.zoneBottom)} – ${fmt(s.zoneTop)}`]]
    : [['Level zone', `${fmt(s.zoneBottom)} – ${fmt(s.zoneTop)}`], ['Status', 'Awaiting a confirmed H1 close']];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1280px;height:820px;background:#0b1220;color:#e2e8f0;font-family:"DejaVu Sans",Arial,sans-serif;overflow:hidden}
.top{height:74px;display:flex;align-items:center;gap:16px;padding:0 24px;background:#0f172a;border-bottom:1px solid #1e293b}
.pill{background:${accent};color:#0b1220;font-weight:800;font-size:22px;padding:8px 20px;border-radius:9px}
.sym{font-size:34px;font-weight:800;color:#f8fafc}.sub{font-size:20px;color:#94a3b8}
.chip{display:inline-block;background:#1e293b;border:1px solid #334155;color:#fde68a;font-size:16px;font-weight:700;padding:5px 11px;border-radius:7px;margin-right:6px}
.right{margin-left:auto;text-align:right}.brand{color:#fbbf24;font-weight:800;font-size:19px;letter-spacing:.5px}.time{color:#64748b;font-size:15px;margin-top:3px}
#c{width:1280px;height:660px}
.bot{height:86px;display:flex;background:#0f172a;border-top:1px solid #1e293b}
.cell{flex:1;padding:12px 24px}.cell small{display:block;color:#64748b;font-size:14px;text-transform:uppercase}.cell b{font-size:25px;color:#f1f5f9}
.foot{position:absolute;left:24px;bottom:4px;color:#475569;font-size:12px}
</style></head><body>
<div class="top"><div class="pill">${buy ? 'BUY' : 'SELL'}</div><div class="sym">${esc(s.display)}</div><div class="sub">${esc(sub)}</div><div>${models}</div>
<div class="right"><div class="brand">${esc(s.feed?.replace('FOREXCOM:', 'FOREX.com · ').replace('BINANCE:', 'Binance · ') || 'PRIME PIP SBT')}</div><div class="time">${esc(stamp)}</div></div></div>
<div id="c"></div>
<div class="bot">${cells.map(([k, v]) => `<div class="cell"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
<div class="foot">primepipfx.site · Educational content, not financial advice. Trading carries risk.</div>
</body></html>`;
};

let chain: Promise<unknown> = Promise.resolve();
function capture(work: (page: Page) => Promise<Buffer>) {
  const run = async () => {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: chromePath() || undefined, headless: true, timeout: 15_000, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-extensions', '--no-zygote', '--mute-audio', '--hide-scrollbars'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(15_000);
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([work(page), new Promise<never>((_, reject) => {
          watchdog = setTimeout(() => reject(new Error('Screenshot timed out')), 20_000);
        })]);
      } finally { clearTimeout(watchdog); }
    } finally { await browser.close().catch(() => null); }
  };
  const shot = chain.then(run).catch((e: Error) => { console.warn('[WhatsApp] screenshot failed:', e.message); return null; });
  chain = shot;
  return shot;
}

export function renderSetupShot(s: SetupImageInput, bars: Bar[], stamp: string, fmt: (n?: number) => string): Promise<Buffer | null> {
  if (bars.length < 10) return Promise.resolve(null);
  return capture(async page => {
    await page.setContent(PAGE(s, stamp, fmt));
    await page.addScriptTag({ path: velaFile() });
    await page.evaluate(async ({ bars, setup }) => {
      const vela = (globalThis as any).Vela;
      const chart = new vela.Vela('#c', {
        data: bars, symbol: setup.feed || setup.symbol, timeframe: '60', theme: 'dark', persist: false,
        timezone: 'Asia/Karachi', live: false, drawings: { toolbar: false }, volume: false,
        topbar: { left: ['symbol', 'timeframes', 'style'], right: [] },
      });
      await chart.ready();
      const first = bars[Math.max(0, bars.length - 24)].time;
      const time = bars.at(-1)!.time;
      const accent = setup.side > 0 ? '#34d399' : '#fb7185';
      if (Number.isFinite(setup.zoneTop) && Number.isFinite(setup.zoneBottom)) {
        chart.drawings.add('box', { paneId: 'price', anchors: [{ time: first, price: setup.zoneTop }, { time, price: setup.zoneBottom }],
          style: { lineColor: accent, lineWidth: 2, fillColor: `${accent}30` } });
      }
      for (const [value, color, label] of [[setup.price, '#facc15', 'Signal'], [setup.stop, '#fb7185', 'Stop loss'], [setup.target, '#34d399', 'Take profit']] as const) {
        if (!Number.isFinite(value)) continue;
        chart.drawings.add('hline', { paneId: 'price', anchors: [{ time, price: value }], style: { lineColor: color, lineWidth: 2 },
          text: { value: label, color, size: 14, bold: true } });
      }
      chart.setVisibleRange({ from: bars[Math.max(0, bars.length - 56)].time, to: time + 4 * 3_600_000 });
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, { bars, setup: s });
    return await page.screenshot({ type: 'jpeg', quality: 92 });
  });
}

export function renderLiveChatShot(event: LevelEvent): Promise<Buffer | null> {
  const card = renderToStaticMarkup(React.createElement(TradeChatCard, { event }));
  return capture(async page => {
    await page.setViewportSize({ width: 600, height: 500 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#020617"><div style="padding:20px;width:560px">${card}</div></body></html>`);
    return await page.locator('article').screenshot({ type: 'png' });
  });
}
