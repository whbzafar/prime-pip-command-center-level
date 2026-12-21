/**
 * Broker candles from TradingView's public chart feed (anonymous, same feed their website charts use), served to the
 * app's own chart so the TradingView option can show any broker's prices AND keep every marking (auto-saved per student).
 */
import WebSocket from "ws";
import type { Express, RequestHandler } from "express";

const frame = (o: unknown) => { const s = JSON.stringify(o); return `~m~${s.length}~m~${s}`; };
const rnd = () => Math.random().toString(36).slice(2, 14);
export type TvBar = { time: number; open: number; high: number; low: number; close: number; volume: number };
const TF = new Set(["1", "3", "5", "15", "30", "60", "120", "240", "D", "W", "M"]);

const HISTORY_TIMEOUT = 8_000;
const QUOTE_TIMEOUT = 5_000;
const TV_SOCKET = "wss://data.tradingview.com/socket.io/websocket";
const TV_HEADERS = { Origin: "https://www.tradingview.com", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };

function readRow(v: unknown): TvBar | null {
  if (!Array.isArray(v)) return null;
  const [time, open, high, low, close, volume] = v;
  if (![time, open, high, low, close].every(Number.isFinite)) return null;
  return { time: time * 1000, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 };
}

function frames(ws: WebSocket, raw: WebSocket.RawData) {
  const updates: any[] = [];
  for (const part of String(raw).split(/~m~\d+~m~/)) {
    if (!part) continue;
    if (/^~h~\d+$/.test(part)) {
      if (ws.readyState === WebSocket.OPEN) ws.send(`~m~${part.length}~m~${part}`);
      continue;
    }
    try { updates.push(JSON.parse(part)); } catch { /* ignore incomplete frame */ }
  }
  return updates;
}

function chartSeries(ws: WebSocket, cs: string, symbol: string, tf: string, count: number) {
  ws.send(frame({ m: 'chart_create_session', p: [cs, ''] }));
  ws.send(frame({
    m: 'resolve_symbol',
    p: [cs, 'sds_sym_1', '=' + JSON.stringify({ symbol, adjustment: 'splits', session: 'extended' })],
  }));
  ws.send(frame({ m: 'create_series', p: [cs, 'sds_1', 's1', 'sds_sym_1', tf, count, ''] }));
}

export function tvBars(symbol: string, tf: string, count: number, timeoutMs = HISTORY_TIMEOUT): Promise<TvBar[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(TV_SOCKET, { headers: TV_HEADERS });
    const cs = `cs_${rnd()}`;
    const candles = new Map<number, TvBar>();
    let done = false;
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ws.close();
      if (error) reject(error);
      else resolve([...candles.values()].sort((a, b) => a.time - b.time).slice(-count));
    };
    const failUnlessPartial = (error: string) => finish(candles.size ? undefined : new Error(error));
    const timer = setTimeout(() => failUnlessPartial("TradingView feed timed out"), timeoutMs);
    ws.on("open", () => {
      ws.send(frame({ m: 'set_auth_token', p: ['unauthorized_user_token'] }));
      chartSeries(ws, cs, symbol, tf, count);
    });
    ws.on("error", () => failUnlessPartial("TradingView connection failed"));
    ws.on("close", () => failUnlessPartial("TradingView connection closed before candles arrived"));
    ws.on("message", (raw) => {
      for (const j of frames(ws, raw)) {
        if (done) break;
        if (j?.m === "symbol_error") finish(new Error("TradingView does not have this symbol"));
        if (j?.m === "series_error" || j?.m === "critical_error") failUnlessPartial("TradingView could not load this feed");
        if (j?.m === "timescale_update" || j?.m === "du") {
          const rows = j.p?.[1]?.sds_1?.s;
          if (!Array.isArray(rows)) continue;
          for (const row of rows) {
            const bar = readRow(row?.v);
            if (bar) candles.set(bar.time, bar);
          }
        }
        if (j?.m === "series_completed") failUnlessPartial("No candles returned for this broker and timeframe");
      }
    });
  });
}

interface HistoryRequest {
  symbol: string;
  timeframe: string;
  count: number;
  bars: Map<number, TvBar>;
  timer: ReturnType<typeof setTimeout>;
  resolve: (bars: TvBar[]) => void;
  reject: (error: Error) => void;
}

const MAX_HISTORY_SESSIONS = 8;
let historySocket: WebSocket | undefined;
let historyIdle: ReturnType<typeof setTimeout> | undefined;
const historyRequests = new Map<string, HistoryRequest>();

/** Keep one broker feed connection open across chart and higher-timeframe requests. */
function reuseHistorySocket(symbol: string, timeframe: string, count: number, timeoutMs: number): Promise<TvBar[]> {
  clearTimeout(historyIdle);
  if (historyRequests.size >= MAX_HISTORY_SESSIONS) return tvBars(symbol, timeframe, count, timeoutMs);

  if (!historySocket) {
    const socket = new WebSocket(TV_SOCKET, { headers: TV_HEADERS, handshakeTimeout: 4000 });
    historySocket = socket;
    const disconnect = () => {
      if (historySocket !== socket) return;
      historySocket = undefined;
      clearTimeout(historyIdle);
      for (const [id, request] of historyRequests) {
        settleHistory(id, request.bars.size ? undefined : new Error('TradingView history connection ended'));
      }
    };
    socket.on('open', () => {
      if (historySocket !== socket) return;
      socket.send(frame({ m: 'set_auth_token', p: ['unauthorized_user_token'] }));
      for (const [id, request] of historyRequests) chartSeries(socket, id, request.symbol, request.timeframe, request.count);
    });
    socket.on('error', () => { disconnect(); socket.terminate(); });
    socket.on('close', disconnect);
    socket.on('message', raw => {
      if (historySocket !== socket) return;
      for (const update of frames(socket, raw)) {
        const id = update.p?.[0];
        const req = historyRequests.get(id);
        if (!req) continue;
        switch (update.m) {
          case 'timescale_update':
          case 'du': {
            const rows = update.p?.[1]?.sds_1?.s;
            if (!Array.isArray(rows)) break;
            for (const row of rows) {
              const bar = readRow(row?.v);
              if (bar) req.bars.set(bar.time, bar);
            }
            if (req.bars.size >= req.count) settleHistory(id);
            break;
          }
          case 'symbol_error': settleHistory(id, new Error('TradingView does not have this symbol')); break;
          case 'series_error':
          case 'critical_error': settleHistory(id, req.bars.size ? undefined : new Error('TradingView could not load this feed')); break;
          case 'series_completed': settleHistory(id, req.bars.size ? undefined : new Error('No candles returned for this broker and timeframe')); break;
        }
      }
    });
  }

  const socket = historySocket;
  return new Promise((resolve, reject) => {
    const id = `cs_${rnd()}`;
    const bars = new Map<number, TvBar>();
    const timer = setTimeout(() => settleHistory(id, bars.size ? undefined : new Error('TradingView feed timed out')), timeoutMs);
    historyRequests.set(id, { symbol, timeframe, count, bars, timer, resolve, reject });
    if (socket.readyState === WebSocket.OPEN) chartSeries(socket, id, symbol, timeframe, count);
  });
}

function settleHistory(id: string, error?: Error) {
  const request = historyRequests.get(id);
  if (!request) return;
  clearTimeout(request.timer);
  historyRequests.delete(id);
  const socket = historySocket;
  if (socket?.readyState === WebSocket.OPEN) socket.send(frame({ m: 'chart_delete_session', p: [id] }));
  if (!historyRequests.size && socket) {
    historyIdle = setTimeout(() => {
      if (historySocket === socket) historySocket = undefined;
      socket.close();
    }, 30_000);
    historyIdle.unref?.();
  }
  if (error) request.reject(error);
  else request.resolve([...request.bars.values()].sort((a, b) => a.time - b.time).slice(-request.count));
}

/** Multiplex the monitored H1 instruments with reconnects and bounded sockets. */
export function followTvH1(symbols: string[], onBars: (symbol: string, bars: TvBar[]) => void): () => void {
  let stopped = false;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const connect = () => {
    const ws = new WebSocket(TV_SOCKET, { headers: TV_HEADERS, handshakeTimeout: 8000 });
    socket = ws;
    const sessions = new Map(symbols.map(symbol => [`cs_${rnd()}`, symbol]));
    ws.on('open', () => {
      ws.send(frame({ m: 'set_auth_token', p: ['unauthorized_user_token'] }));
      for (const [session, symbol] of sessions) chartSeries(ws, session, symbol, '60', 3);
    });
    ws.on('message', (raw) => {
      for (const update of frames(ws, raw)) {
        if (update?.m !== 'timescale_update' && update?.m !== 'du') continue;
        const symbol = sessions.get(update.p?.[0]);
        const rows = update.p?.[1]?.sds_1?.s;
        if (!symbol || !Array.isArray(rows)) continue;
        const bars = rows.map(row => readRow(row?.v)).filter((bar): bar is TvBar => bar !== null);
        if (bars.length) {
          failures = 0;
          onBars(symbol, bars);
        }
      }
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      if (stopped) return;
      retry = setTimeout(connect, Math.min(60_000, 2000 * 2 ** failures++));
      retry.unref?.();
    });
  };
  connect();
  return () => { stopped = true; clearTimeout(retry); socket?.terminate(); };
}
const cache = new Map<string, { at: number; bars: TvBar[] }>();
const inflight = new Map<string, Promise<TvBar[]>>();
export async function cachedTvBars(symbol: string, tf: string, count: number, ttl = count <= 5 ? 4_000 : 120_000): Promise<TvBar[]> {
  const key = `${symbol}|${tf}|${count}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.bars;
  if (count > 5 && count < 5000) {
    const prefix = symbol + "|" + tf + "|";
    let best: { at: number; bars: TvBar[] } | undefined;
    for (const [candidate, entry] of cache) {
      if (candidate.startsWith(prefix) && entry.bars.length >= count && Date.now() - entry.at < ttl && (!best || entry.at > best.at)) best = entry;
    }
    if (best) return best.bars.slice(-count);
    for (const [candidate, task] of inflight) {
      if (!candidate.startsWith(prefix) || Number(candidate.slice(prefix.length)) <= count) continue;
      const rows = await task.catch(() => null);
      if (rows && rows.length >= count) return rows.slice(-count);
      break;
    }
  }
  let pending = inflight.get(key);
  if (!pending) {
    const timeout = count <= 5 ? QUOTE_TIMEOUT : HISTORY_TIMEOUT;
    const started = Date.now();
    pending = reuseHistorySocket(symbol, tf, count, timeout).catch(error => {
      const remaining = timeout - (Date.now() - started);
      if (remaining < 900 || !/history connection ended/i.test(String(error?.message))) throw error;
      return tvBars(symbol, tf, count, remaining);
    }).then(bars => {
      cache.set(key, { at: Date.now(), bars });
      if (cache.size > 300) cache.delete(cache.keys().next().value!);
      return bars;
    }).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}
export function registerTvFeedRoutes(app: Express, requireMember: RequestHandler) {
  app.get("/api/tv/bars", requireMember, async (req, res) => {
    const symbol = String(req.query.symbol || "").toUpperCase(); const tf = String(req.query.tf || "60");
    const count = Math.max(2, Math.min(5000, Math.trunc(Number(req.query.count)) || 1500));
    if (!/^[A-Z0-9_.:!&-]{1,40}$/.test(symbol) || !TF.has(tf)) return res.status(400).json({ ok: false, error: "Bad symbol or timeframe" });
    try {
      const started = Date.now();
      const primary = cachedTvBars(symbol, tf, count);
      if (count === 1200 && req.query.context === 'sbt') {
        for (const frame of ['W','D','240']) {
          if (frame !== tf) void cachedTvBars(symbol, frame, 1500).catch(() => {});
        }
      }
      const bars = await primary;
      res.setHeader('Server-Timing', `feed;dur=${Date.now() - started}`);
      res.json({ ok:true, bars:req.query.format === 'rows'
        ? bars.map(b => [b.time,b.open,b.high,b.low,b.close,b.volume]) : bars });
    } catch (e: any) { res.status(503).json({ ok: false, error: String(e?.message || "TradingView feed unavailable") }); }
  });
}
