/**
 * SETUP SCREENSHOT — the picture that goes to WhatsApp with every setup, taken from the SAME chart engine the Pro Chart
 * uses (KLineCharts) in a headless Chromium: candles, moving averages, volume and RSI, the Prime Pip SBT level zone,
 * entry / stop loss / take profit boxes, the model names and the signal marker. The browser lives only for the few seconds
 * a picture takes (one at a time), so the small server keeps its memory. If no Chromium is installed (for example on a
 * tiny standby host) the caller falls back to the plain drawn picture in setupChart.ts.
 */
import fs from 'fs';
import path from 'path';
import type { SetupImageInput } from './setupChart.js';
import { SETUP_PAGE_JS } from './setupPageJs.js';

type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };
const CANDIDATES = [process.env.CHROMIUM_PATH || '', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].filter(Boolean);
const chromePath = () => CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
export const shotAvailable = () => !!chromePath() && !!kcFile();
const kcFile = () => [path.join(process.cwd(), 'node_modules/klinecharts/dist/umd/klinecharts.min.js'), path.join(process.cwd(), '../node_modules/klinecharts/dist/umd/klinecharts.min.js')].find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

const PAGE = (s: SetupImageInput, stamp: string, fmt: (n?: number) => string) => {
  const buy = s.side > 0; const accent = buy ? '#22c55e' : '#ef4444';
  const act = s.kind === 'ACTIVATED';
  const sub = act ? `H1 · Level ${s.level ?? ''} activated` : `H1 · Level ${s.level ?? ''} model ready`;
  const models = (s.models || []).map((m) => `<span class="chip">${esc(m)}</span>`).join('');
  const cells: [string, string][] = act
    ? [['Entry (next H1 open)', `~${fmt(s.price)}`], ['Stop loss', fmt(s.stop)], ['Take profit (1:2)', fmt(s.target)], ['Level zone', `${fmt(s.zoneBottom)} – ${fmt(s.zoneTop)}`]]
    : [['Status', 'Model complete'], ['Level zone', `${fmt(s.zoneBottom)} – ${fmt(s.zoneTop)}`], ['Activates', 'when an H1 candle tests the zone']];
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
<div class="right"><div class="brand">PRIME PIP SBT INDICATOR</div><div class="time">${esc(stamp)}</div></div></div>
<div id="c"></div>
<div class="bot">${cells.map(([k, v]) => `<div class="cell"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
<div class="foot">primepipfx.site · Educational content, not financial advice. Trading carries risk.</div>
</body></html>`;
};

let chain: Promise<unknown> = Promise.resolve();
/** One picture at a time; returns null when it cannot be taken so the caller can use the drawn fallback. */
export function renderSetupShot(s: SetupImageInput, bars: Bar[], stamp: string, fmt: (n?: number) => string): Promise<Buffer | null> {
  const run = async (): Promise<Buffer | null> => {
    const exe = chromePath(); const kc = kcFile(); if (!exe || !kc || bars.length < 10) return null;
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: exe, headless: true, timeout: 30_000, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-extensions', '--no-zygote', '--mute-audio', '--hide-scrollbars', '--js-flags=--max-old-space-size=160'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });
      await page.setContent(PAGE(s, stamp, fmt), { waitUntil: 'load', timeout: 20_000 });
      await page.addScriptTag({ path: kc });
      const dec = (() => { const t = fmt(s.price ?? bars[bars.length - 1].close); const i = t.indexOf('.'); return i < 0 ? 2 : t.length - i - 1; })();
      await page.evaluate(`${SETUP_PAGE_JS}(${JSON.stringify({ bars, s, dec })})`);
      await page.waitForTimeout(500);
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      return buf as Buffer;
    } finally { await browser.close().catch(() => null); }
  };
  const p = chain.then(() => Promise.race([run(), new Promise<null>((r) => setTimeout(() => r(null), 60_000))])).catch((e) => { console.warn('[WhatsApp] screenshot failed:', (e as Error)?.message); return null; });
  chain = p.catch(() => null); return p as Promise<Buffer | null>;
}
