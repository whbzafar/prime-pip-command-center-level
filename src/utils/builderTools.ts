import {checkFile} from './projectFiles'
/**
 * Builder + trading + memory tools for Prime Agent (owner and students).
 * build_indicator / build_bot: rule → real backtest → Pine (TradingView) + MQL5 (MT5) code, shown live in the
 * Build Studio with the trades on the chart. build_app: any HTML tool/app with Preview / Code.
 * place_trade: never places anything itself — it shows a ticket the user must confirm (their own MT5 bridge).
 */
import { buildEvent, tradeEvent, mt5Event, type BuildDetail, type BuildFile } from '../components/agent/BuildStage';
import { openStage } from '../components/agent/ChartStage';
import { agentApi } from './agentCloud';
import { fetchBars, normSymbol, normTf } from './marketFeed';
import { applyPrimeChart, drawOnPrimeCanvas } from './primeTerminalActions';

export const RULE_CONDS = 'price_above_ema{period}, price_below_ema{period}, ema_cross_up{fast,slow}, ema_cross_down{fast,slow}, rsi_below{period,level}, rsi_above{period,level}, breakout_high{lookback}, breakout_low{lookback}, atr_above_avg{period,mult}, hours_utc{from,to}, liquidity_sweep_low{swing,lookback}, liquidity_sweep_high{swing,lookback}, bos_up{swing}, bos_down{swing}, choch_up{swing}, choch_down{swing}, fvg_retest_bull{maxAge}, fvg_retest_bear{maxAge}, ob_retest_bull{swing,maxAge}, ob_retest_bear{swing,maxAge}, macd_cross_up{fast,slow,signal}, macd_cross_down{fast,slow,signal}, bb_below_lower{period,mult}, bb_above_upper{period,mult}, adx_above{period,level}, stoch_below{period,level}, stoch_above{period,level}, engulfing_bull{}, engulfing_bear{}, pinbar_bull{ratio}, pinbar_bear{ratio}';
const S = { type: 'STRING' } as const;
const RULE_HELP = `rule_json = JSON string {"name": short name, "direction": "long"|"short", "entry": [conditions, ALL must be true], "stop": {"atrPeriod": 14, "atrMult": 1.5}, "targetR": 2, "maxBars": 48}. Each condition is {"type": <name>, ...params}, e.g. {"type":"ema_cross_up","fast":9,"slow":21} or {"type":"rsi_below","period":14,"level":30}. Available: ${RULE_CONDS}. For a two-sided idea build the long side (say the short side is the mirror).`;

export const BUILDER_TOOL_DECLS = [
  {name:'show_diagram', description:'Render an expandable visual explanation or illustrative candle sequence directly in chat. Include the taught rules in the brief.',parameters:{type:'OBJECT',properties:{brief:S},required:['brief']}},
  { name: 'member_catalog', description: 'Read the signed-in member’s verified subscription and terminal feature catalog. Use for questions about their plan, the modules they can use, or subscription expiry.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'edit_pro_chart', description: "Use for an explicit request to open a chart with a built-in indicator or mark a specified price. Works in the terminal's Pro Chart. An external TradingView tab has its own controls.", parameters: { type: 'OBJECT', properties: { symbol: S, indicator: { type: 'STRING', enum: ['rsi', 'ema', 'sma', 'macd', 'bollinger'] }, price: { type: 'NUMBER' } }, required: ['symbol'] } },
  { name: 'draw_freehand', description: 'Add an editable shape or text label to the real Freehand Canvas when the user asks you to draw there.', parameters: { type: 'OBJECT', properties: { shape: { type: 'STRING', enum: ['line', 'arrow', 'rectangle', 'circle', 'text'] }, text: S }, required: ['shape'] } },
  { name: 'compare_backtests', description: `Compare one strategy across up to three market symbols and two timeframes. Report actual data coverage, costs, win rates, drawdown, loss exit reasons, and out-of-sample results. ${RULE_HELP}`, parameters: { type: 'OBJECT', properties: { rule_json: S, symbols: { type: 'ARRAY', items: S }, timeframes: { type: 'ARRAY', items: { type: 'STRING', enum: ['m5', 'm15', 'm30', 'h1', 'h4', 'd1', 'w1'] } }, cost_per_trade_r: { type: 'NUMBER' } }, required: ['rule_json', 'symbols', 'timeframes'] } },
  { name: 'build_indicator', description: `Build a custom trading indicator/strategy from the user's idea, LIVE on screen: it is backtested on real candles, its signals are drawn on the chart, and TradingView Pine Script + MT5 code are generated with Preview/Code and one-click "Apply on TradingView" / "Apply on MT5". ${RULE_HELP}`, parameters: { type: 'OBJECT', properties: { rule_json: S, symbol: S, timeframe: S }, required: ['rule_json'] } },
  { name: 'build_bot', description: `Build an automated MT5 trading bot (Expert Advisor) from the user's idea: same live build as build_indicator (backtest on real candles + chart), then the MQL5 EA is installed into their MT5 through their MT5 Bridge (compiled automatically) or downloaded. ${RULE_HELP}`, parameters: { type: 'OBJECT', properties: { rule_json: S, symbol: S, timeframe: S }, required: ['rule_json'] } },
  { name: 'build_app', description: 'Build a webpage, calculator, dashboard, or browser game as one complete HTML file with inline CSS and JS, under 120KB. Build Studio previews it offline and shows its code. To revise it, call again with the full updated file.', parameters: { type: 'OBJECT', properties: { title: S, html: S }, required: ['title', 'html'] } },
  { name: 'write_code', description: 'Show code the user asked for (Pine Script, MQL5, Python, JavaScript...) in the Build Studio code view with Copy / Download (and Apply on TradingView for Pine, Apply on MT5 for MQL5). Use for custom code that is not a rule-based indicator, e.g. a drawing tool, a visual-only indicator, a utility script.', parameters: { type: 'OBJECT', properties: { title: S, filename: S, language: { type: 'STRING', enum: ['pine', 'mql5', 'python', 'js', 'html', 'text'] }, code: S }, required: ['title', 'filename', 'language', 'code'] } },
  { name: 'place_trade', description: 'Prepare a trade on the user\'s OWN MT5 account (through their MT5 Bridge). It shows a ticket on screen that THEY must confirm; nothing is sent without their click. Always include a stop loss. Only use when they clearly ask to place/execute a trade.', parameters: { type: 'OBJECT', properties: { symbol: S, side: { type: 'STRING', enum: ['buy', 'sell'] }, lots: { type: 'NUMBER' }, stop_loss: { type: 'NUMBER' }, take_profit: { type: 'NUMBER' }, reason: S }, required: ['symbol', 'side', 'lots', 'stop_loss'] } },
  { name: 'mt5_account', description: 'Read the user\'s own MT5 account through their bridge: balance, equity, open positions. Use for "my balance", "my open trades".', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'connect_mt5', description: 'Open the MT5 connection panel so the user can link their own MetaTrader 5 (one small program on their PC). Needed before installing bots or placing trades.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'remember', description: 'Save a lasting fact about this user to their personal memory (their level, goals, pairs they trade, preferred timeframe, risk %, language, what they are learning). Only things they said; one fact per call.', parameters: { type: 'OBJECT', properties: { fact: S }, required: ['fact'] } },
];

const fmtR = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(2)}R`;

async function buildRule(args: any, kind: 'indicator' | 'bot', log: (t: string) => void) {
  const id = Math.random().toString(36).slice(2);
  const d: BuildDetail = { id, title: 'Building…', kind, steps: [], files: [] };
  const step = (text: string, state: 'run' | 'ok' | 'fail' = 'run') => { const last = d.steps[d.steps.length - 1]; if (last && last.state === 'run' && state !== 'run') last.state = state === 'fail' ? 'fail' : 'ok'; if (state === 'run' || !last) d.steps.push({ text, state }); buildEvent({ ...d, steps: [...d.steps] }); };
  let rule: any; try { rule = typeof args.rule_json === 'string' ? JSON.parse(args.rule_json) : args.rule_json; } catch { return { error: 'rule_json is not valid JSON — rebuild it.' }; }
  d.title = `${kind === 'bot' ? 'MT5 bot' : 'Indicator'} · ${rule?.name || 'custom'}`;
  step('Designing the rule from your idea');
  const sym = normSymbol(args.symbol || 'XAUUSD') || 'XAUUSD'; const tf = normTf(args.timeframe || 'h1');
  let v: any;
  try { v = await agentApi('/validate', { rule }); } catch (e: any) { step('Rule needs details', 'fail'); return { error: 'The rule is incomplete', questions: e?.data?.questions || [e.message] }; }
  if (v.questions?.length) { step('Rule needs details', 'fail'); return { error: 'The rule is incomplete', questions: v.questions }; }
  step(`Loading real ${sym} ${tf.toUpperCase()} candles`);
  const { bars, src } = await fetchBars(sym, tf, 3000);
  step(`Backtesting on ${bars.length} candles`);
  const bt = await agentApi('/backtest', { rule: v.rule || rule, candles: bars.map((b) => ({ timestamp: b.time * 1000, open: b.open, high: b.high, low: b.low, close: b.close })) });
  const rep = bt.report; const all = rep.all || {};
  step('Writing TradingView Pine Script + MT5 code');
  const [pine, mq] = await Promise.all([agentApi('/export', { rule: bt.rule, target: 'pine' }), agentApi('/export', { rule: bt.rule, target: 'mql5' })]);
  const files: BuildFile[] = kind === 'bot' ? [{ name: mq.filename, lang: 'mql5', content: mq.code }, { name: pine.filename, lang: 'pine', content: pine.code }] : [{ name: pine.filename, lang: 'pine', content: pine.code }, { name: mq.filename, lang: 'mql5', content: mq.code }];
  d.files = files;
  const trades = (rep.trades || []) as any[];
  const summary = [
    `${trades.length} trades on ${sym} ${tf.toUpperCase()} (${new Date(rep.from).toISOString().slice(0, 10)} → ${new Date(rep.to).toISOString().slice(0, 10)})`,
    all.trades ? `Win rate ${all.winRate ?? 0}% · average ${fmtR(all.avgR ?? 0)} per trade · total ${fmtR(all.totalR ?? 0)}` : 'Not enough trades to judge',
    all.maxDrawdownR !== undefined ? `Max drawdown ${Number(all.maxDrawdownR).toFixed(1)}R · profit factor ${all.profitFactor ? Number(all.profitFactor).toFixed(2) : '—'}` : '',
    `Verdict: ${rep.verdict?.text || rep.verdict?.level || '—'}`,
  ].filter(Boolean);
  step(kind === 'bot' ? 'Ready — press "Apply on MT5"' : 'Ready — press "Apply on TradingView" or "Apply on MT5"', 'ok');
  d.steps[d.steps.length - 1].state = 'ok';
  buildEvent({ ...d, summary, view: 'code', steps: [...d.steps] });
  // the signals on the chart
  const hits = trades.slice(-150).map((t) => ({ index: 0, time: Math.floor(t.entryTime / 1000), key: (t.direction === 'short' ? 'bear_engulfing' : 'bull_engulfing') as any, name: `${t.direction === 'short' ? 'SELL' : 'BUY'} ${fmtR(t.r)}`, bias: (t.direction === 'short' ? 'bear' : 'bull') as any, price: t.entry }));
  openStage({ symbol: sym, tf, bars, src, hits, patterns: null, title: `${d.title} · signals`, customMarkers: true } as any);
  log(`🛠 Built ${d.title}: ${trades.length} trades, verdict ${rep.verdict?.level}`);
  return { built: d.title, onScreen: 'Build Studio shows the code (Pine + MQL5) with Apply buttons; the chart shows every signal', symbol: sym, timeframe: tf, stats: { trades: trades.length, ...all }, outOfSample: rep.outOfSample, verdict: rep.verdict, next: kind === 'bot' ? 'Tell them to press "Apply on MT5" (installs and compiles through their MT5 Bridge) and test on a demo account first.' : 'Tell them to press "Apply on TradingView" (code is copied, paste in Pine Editor → Add to chart) or "Apply on MT5".' };
}

export async function runBuilderTool(name: string, args: any, log: (t: string) => void): Promise<any> {
  if (name === 'member_catalog') {
    const { plan, features } = await agentApi('/catalog');
    return { plan, features: features || [] };
  }
  if (name === 'edit_pro_chart') return applyPrimeChart(String(args.symbol || ''), args.indicator, args.price);
  if (name === 'draw_freehand') return drawOnPrimeCanvas(String(args.shape || ''), args.text);
  if (name === 'compare_backtests') {
    const symbols = [...new Set<string>((Array.isArray(args.symbols) ? args.symbols : []).map(normSymbol).filter(Boolean))];
    const timeframes = [...new Set<string>(Array.isArray(args.timeframes) ? args.timeframes : [])]
      .filter((tf) => /^(m5|m15|m30|h1|h4|d1|w1)$/.test(tf)).map(normTf);
    if (!symbols.length || symbols.length > 3 || !timeframes.length || timeframes.length > 2) return { error: 'Choose one to three supported markets and one or two timeframes.' };
    const cost = args.cost_per_trade_r ?? 0;
    if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0 || cost > 1) return { error: 'Use a trading cost between 0 and 1R.' };
    const { rule } = await agentApi('/validate', { rule: JSON.parse(args.rule_json) });
    if (!rule) return { error: 'The strategy rule did not validate.' };
    const results = [];
    for (const symbol of symbols) {
      for (const timeframe of timeframes) {
        log(`Backtesting ${symbol} ${timeframe.toUpperCase()}`);
        try {
          const { bars, src } = await fetchBars(symbol, timeframe, 3000);
          const candles = bars.slice(0, -1).map((bar) => ({ ...bar, timestamp: bar.time * 1000 }));
          if (candles.length < 50) throw new Error('Fewer than 50 usable candles.');
          const { report } = await agentApi('/backtest', { rule, candles, costPerTradeR: cost });
          const lossExits: Record<string, number> = {};
          for (const trade of report.trades) if (trade.r < 0) lossExits[trade.reason] = (lossExits[trade.reason] || 0) + 1;
          results.push({ symbol, timeframe, source: src, bars: candles.length, from: new Date(report.from).toISOString(), to: new Date(report.to).toISOString(), stats: report.all, outOfSample: report.outOfSample, lossExits });
        } catch (error) {
          results.push({ symbol, timeframe, error: error instanceof Error ? error.message : 'Backtest failed.' });
        }
      }
    }
    return { costPerTradeR: cost, results, method: 'Prime historical simulator. Loss exits describe how simulated trades ended. Coverage is the actual data returned for each market.' };
  }
  if (name === 'build_indicator') return buildRule(args, 'indicator', log);
  if (name === 'build_bot') return buildRule(args, 'bot', log);
  if (name === 'build_app') {
    const html = String(args.html || ''); if (html.length < 40) return { error: 'The HTML is empty — write the full file.' };
    try{
      checkFile(html)
      if(!/<\/html\s*>\s*$/i.test(html)||!/<body\b/i.test(html))throw Error('Finish the HTML document including body and closing HTML tag.')
      if(/<(?:img|video|audio|source)\b[^>]*\ssrc\s*=\s*["']?(?!data:|blob:)(?:https?:|\/)/i.test(html))throw Error('Use embedded images and media. Remote assets are blocked in Preview.')
    }catch(e:any){return {error:e.message,retry:'Repair the issue and submit the entire corrected document.'}}
    const title = String(args.title || 'App').slice(0, 80);
    buildEvent({ id: `app-${title}`, title: `App · ${title}`, kind: 'app', steps: [{ text: 'Wrote the app', state: 'ok' }, { text: 'Prepared offline preview', state: 'ok' }], files: [{ name: `${title.replace(/[^A-Za-z0-9]+/g, '_') || 'app'}.html`, lang: 'html', content: html }], preview: html, view: 'preview' });
    log(`🛠 App "${title}" prepared for preview`);
    return { built: title, onScreen: 'Sent to Build Studio for preview and download. Runtime behavior has not been tested.' };
  }
  if (name === 'write_code') {
    const lang = (['pine', 'mql5', 'python', 'js', 'html', 'text'].includes(args.language) ? args.language : 'text') as BuildFile['lang'];
    const code = String(args.code || ''); if (code.length < 10) return { error: 'empty code' };
    buildEvent({ id: `code-${args.filename}`, title: String(args.title || args.filename), kind: 'code', steps: [{ text: 'Code written', state: 'ok' }], files: [{ name: String(args.filename || 'code.txt'), lang, content: code }], preview: lang === 'html' ? code : undefined, view: lang === 'html' ? 'preview' : 'code' });
    log(`🛠 ${args.filename} is on screen`);
    return { shown: true, note: lang === 'pine' ? 'They can press Apply on TradingView' : lang === 'mql5' ? 'They can press Apply on MT5' : 'They can copy or download it' };
  }
  if (name === 'place_trade') {
    const symbol = String(args.symbol || '').toUpperCase().replace(/[^A-Z0-9._#-]/g, ''); const lots = Number(args.lots); const sl = Number(args.stop_loss); const tp = Number(args.take_profit ?? 0);
    if (!['buy','sell'].includes(args.side) || !symbol || symbol !== String(args.symbol).toUpperCase() || symbol.length > 20 || !(lots >= .01 && lots <= 100) || !Number.isFinite(sl) || !(sl > 0) || !Number.isFinite(tp) || tp < 0 || (tp && (args.side === 'buy' ? tp <= sl : tp >= sl))) return { error: 'Check symbol, side, lots (0.01–100), stop and target. A buy target must exceed the stop, and a sell target must be below it.' };
    let connected = false; try { connected = !!(await agentApi('/bridge/status')).connected; } catch { /* */ }
    tradeEvent({ id: Math.random().toString(36).slice(2), symbol, side: args.side === 'sell' ? 'sell' : 'buy', lots, sl, tp, reason: args.reason });
    log(`🧾 Trade ticket shown: ${args.side} ${lots} ${symbol}`);
    return connected ? { status: 'ticket on screen — waiting for the user to press Confirm. Nothing is placed until they do.' } : { status: 'ticket on screen, but their MT5 is not connected yet — tell them to press "MT5 setup" on the ticket (or say "connect MT5") first.' };
  }
  if (name === 'mt5_account') {
    try { const s = await agentApi('/bridge/status'); if (!s.connected) return { connected: false, note: 'Their MT5 bridge is not running. Offer connect_mt5.' }; return { connected: true, account: s.account, openPositions: s.positions }; } catch (e: any) { return { error: e.message }; }
  }
  if (name === 'connect_mt5') { mt5Event(); log('🔌 MT5 connection panel opened'); return { opened: 'MT5 connection panel is on screen: they press Pair, download the small bridge program, run it next to MT5.' }; }
  if (name === 'remember') { try { const j = await agentApi('/me/memory', { op: 'add', text: String(args.fact || '') }); window.dispatchEvent(new CustomEvent('ppfx-memories', { detail: j.memories })); return { saved: true }; } catch (e: any) { return { error: e.message }; } }
  return { error: `unknown tool ${name}` };
}
