/** Capture the private SBT drawing output with the same renderer as Premium Trading. */
import fs from 'fs';
import os from 'node:os';
import path from 'path';
import type { Page } from 'playwright-core';
import { trimIdlePineWorkers } from './pine/pineRunner.js';
import { containerMemory } from './runtimeMemory.js';
import {confirmed,period,lines} from './sbt/position.js'
import type {LevelEvent} from './sbt/levelEvents.js'

type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };
const CANDIDATES = [process.env.CHROMIUM_PATH || '', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const chromePath = () => CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
const velaFile = () => path.join(process.cwd(), 'node_modules/@luxalgo/vela/dist/vela.global.min.js');
export const browserAvailable = () => Boolean(chromePath()) && fs.existsSync(velaFile());

let chain: Promise<unknown> = Promise.resolve();

function capture(work: (page: Page) => Promise<Buffer>) {
  const run = async () => {
    // The strategy and Chromium each have a separate heap on the Oracle VM.
    if ((containerMemory()?.free ?? os.freemem() / 2 ** 20) < 320) await trimIdlePineWorkers();
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: chromePath() || undefined, headless: true, timeout: 8_000, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-extensions', '--no-zygote', '--mute-audio', '--hide-scrollbars'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(10_000);
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([work(page), new Promise<never>((_, reject) => {
          watchdog = setTimeout(() => reject(new Error('Screenshot timed out')), 12_000);
        })]);
      } finally { clearTimeout(watchdog); }
    } finally { await browser.close().catch(() => null); }
  };
  const shot = chain.then(run);
  chain = shot.catch(() => undefined);
  return shot;
}


const chartPage = (feed: string,trade?:LevelEvent) => {
  const [exchange, symbol] = feed.split(':');
  if (!/^[A-Z0-9_.!-]+$/.test(symbol ?? '') || !['FOREXCOM', 'BINANCE'].includes(exchange)) throw new Error('Invalid chart feed');
  const source = exchange === 'FOREXCOM' ? 'FOREX.com' : 'Binance';
  return '<!doctype html><html><head><meta charset="utf-8"><style>'
    + 'html,body{width:100%;height:100%;margin:0;background:#fff;color:#0f172a;overflow:hidden;font:14px Arial,sans-serif}'
    + 'header{box-sizing:border-box;height:38px;display:flex;align-items:center;gap:13px;padding:0 13px;border-bottom:1px solid #e0e4ec}'
    + 'strong{font-size:15px}span{color:#52647a}b{color:#1e55cf;background:#e4edff;border-radius:4px;padding:5px 8px}'
    + '#chart{height:calc(100% - 38px);width:100%}'
    + '</style></head><body><header><strong>' + symbol + '</strong><b>'+(trade?.frame||'H1')+'</b><span>' + source
    + '</span>'+(trade?'<strong>'+(trade.side===1?'LONG':'SHORT')+' &nbsp; '+(trade.frame==='M5'?'H4 ':'')+'Level '+trade.level+'</strong><span style="color:#163a59;font-weight:bold">'+lines(trade)+'</span>':'')+'<span style="margin-left:auto" id="asof"></span></header><div id="chart"></div></body></html>';
};

const TRADE_TEXT = /\b(?:TP|SL)(?:\s*\d+)?\b|\b(?:take[ _-]*profit|stop[ _-]*loss|target|entry|exit|fills?|break[ _-]*even)\b|\b(?:BUY|SELL)\s+L[12]\b|PPFXOUT#/i;

export function cleanSetupModel(model: any) {
  const containsTradeText = (value: unknown) => TRADE_TEXT.test(JSON.stringify(value ?? ''));
  const filtered = { ...model, trades: [], priceLines: [] };
  for (const key of ['labels', 'boxes', 'lines', 'linefills', 'polylines', 'series', 'tables'] as const) {
    if (!Array.isArray(model[key])) continue;
    filtered[key] = model[key].filter((item: any) => !containsTradeText(
      [item.text, item.title, item.name, item.style?.text, item.cells, item.points?.slice?.(0, 1).map((point: any) => point?.text)],
    ));
  }
  return filtered;
}

export async function renderSetupShot(feed: string, bars: Bar[], rawModel: any, digits: number, deadline = Infinity,trade?:LevelEvent): Promise<Buffer> {
  if(trade&&(trade.feed!==feed||trade.digits!==digits||bars.at(-1)?.time!==trade.liveBar?.time||bars.at(-1)?.close!==trade.liveBar?.close||bars.at(-1)?.open!==trade.liveBar?.open||bars.at(-1)?.high!==trade.liveBar?.high||bars.at(-1)?.low!==trade.liveBar?.low))throw Error('Chart and alert differ')
  if (bars.length < 20 || !rawModel) throw new Error('SBT returned no usable chart model.');
  const model = cleanSetupModel(rawModel);
  if (!model.boxes?.length || !model.labels?.some((label:any)=>/^[123]$/.test(String(label.text).trim())))throw Error('This SBT chart has no level box or 1-2-3 marking to show.')
  if(trade&&(!confirmed(trade)||trade.time>Date.now()||bars.some((b,i)=>i>0&&b.time<=bars[i-1].time)))throw Error('Unverified trade levels')
  if(!browserAvailable())throw Error('Premium browser capture unavailable')
  return capture(async page => {
    if (Date.now() >= deadline) throw new Error('Alert expired before capture');
    page.on('pageerror', e=>console.warn('Chart renderer error',e.message.slice(0,100)))
    await page.setContent(chartPage(feed,trade));
    await page.addScriptTag({ path: velaFile() });
    await page.evaluate(async ({ bars, feed, model, digits,trade,step }) => {
      const vela = (globalThis as any).Vela;
      (globalThis as any).__velaDp = digits;
      const chart = new vela.Vela('#chart', {
        data: bars, symbol: feed, timeframe: trade?.frame==='M5'?'5':'60', theme: 'light', persist: false,
        timezone: 'Asia/Karachi', live: false, animations: false, drawings: { toolbar: true }, volume: false,
      });
      await chart.ready();
      chart.renderer.applyConfig({ grid: { vertLines: { visible: false }, horzLines: { visible: false } } });
      chart.registerEngine('ppfx-capture', {
        language: 'ppfx-capture',
        capabilities: { streaming: false, visibleRange: false },
        prepare: async () => ({ language: 'ppfx-capture', inputs: [], meta: { title: model.title || 'Prime Pip SBT Pro', shorttitle: model.shorttitle, overlay: true, precision: digits }, reactsToViewport: false, token: null }),
        execute: (_request: unknown, handlers: any) => {
          let stopped = false;
          queueMicrotask(() => {
            if (stopped) return;
            handlers.onModel({ ...model, id: 'sbt' });
            handlers.onDone?.();
          });
          return { stop() { stopped = true; }, update() {}, notifyBars() {}, setVisibleRange() {} };
        },
      });
      const indicator = chart.addIndicator('Prime Pip SBT Pro', { language: 'ppfx-capture', id: 'sbt' });
      await new Promise<void>((resolve, reject) => {
        indicator.on('ready', resolve);
        indicator.on('error', ({ error }: { error: Error }) => reject(error));
      });
      const t=bars.at(-1)!.time
      document.getElementById('asof')!.textContent='Candle open '+new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC'
      if(trade){
        const position=chart.drawings.add('position',{anchors:[
          {time:t,price:trade.price},{time:t+step*15,price:trade.stop},{time:t+step*15,price:trade.target}
        ],props:{showPrices:false,showLossSize:false,showText:true,showHeader:true}})
        if(!position||position.entryPrice!==trade.price||position.targetPrice!==trade.target||position.stopPrice!==trade.stop)throw Error('Position levels disagree')
      }
      chart.setVisibleRange({from:bars[Math.max(0,bars.length-72)].time,to:t+step*19})
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, { bars, feed, model, digits,trade,step:period(trade?.frame) });
    if (Date.now()>=deadline)throw Error('Alert expired during capture')
    if(!await page.locator('#chart canvas').count())throw Error('Missing Premium chart')
    return page.screenshot({ type: 'jpeg', quality: 94 });
  });
}
