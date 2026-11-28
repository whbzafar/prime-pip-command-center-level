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

export function tvBars(symbol: string, tf: string, count: number, timeoutMs = 20_000): Promise<TvBar[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("wss://data.tradingview.com/socket.io/websocket", { headers: { Origin: "https://www.tradingview.com", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" } });
    const cs = `cs_${rnd()}`; let last: any[] = []; let done = false;
    const finish = (err: Error | null, bars?: TvBar[]) => { if (done) return; done = true; clearTimeout(timer); try { ws.close(); } catch { /* closed */ } err ? reject(err) : resolve(bars || []); };
    const timer = setTimeout(() => finish(last.length ? null : new Error("TradingView feed timed out"), toBars(last)), timeoutMs);
    const send = (m: string, p: unknown[]) => ws.send(frame({ m, p }));
    ws.on("open", () => {
      send("set_auth_token", ["unauthorized_user_token"]);
      send("chart_create_session", [cs, ""]);
      send("resolve_symbol", [cs, "sds_sym_1", `={"symbol":"${symbol}","adjustment":"splits","session":"extended"}`]);
      send("create_series", [cs, "sds_1", "s1", "sds_sym_1", tf, count, ""]);
    });
    ws.on("error", (e) => finish(e instanceof Error ? e : new Error(String(e))));
    ws.on("message", (raw) => {
      for (const part of String(raw).split(/~m~\d+~m~/)) {
        if (!part) continue;
        if (/^~h~\d+$/.test(part)) { ws.send(`~m~${part.length}~m~${part}`); continue; }
        let j: any; try { j = JSON.parse(part); } catch { continue; }
        if (j?.m === "symbol_error" || j?.m === "critical_error") finish(new Error("TradingView does not have this symbol"));
        if (j?.m === "timescale_update" || j?.m === "du") { const s = j.p?.[1]?.sds_1?.s; if (Array.isArray(s) && s.length) last = s; }
        if (j?.m === "series_completed" && last.length) finish(null, toBars(last));
      }
    });
  });
}
const toBars = (s: any[]): TvBar[] => s.map((x) => ({ time: x.v[0] * 1000, open: x.v[1], high: x.v[2], low: x.v[3], close: x.v[4], volume: x.v[5] ?? 0 })).filter((b) => Number.isFinite(b.close)).sort((a, b) => a.time - b.time);

const cache = new Map<string, { at: number; bars: TvBar[] }>();
const inflight = new Map<string, Promise<TvBar[]>>();
export function registerTvFeedRoutes(app: Express, requireMember: RequestHandler) {
  app.get("/api/tv/bars", requireMember, async (req, res) => {
    const symbol = String(req.query.symbol || "").toUpperCase(); const tf = String(req.query.tf || "60");
    const count = Math.max(2, Math.min(5000, Number(req.query.count) || 1500));
    if (!/^[A-Z0-9_.:!&-]{1,40}$/.test(symbol) || !TF.has(tf)) return res.status(400).json({ ok: false, error: "Bad symbol or timeframe" });
    const key = `${symbol}|${tf}|${count}`; const ttl = count <= 5 ? 3_000 : 120_000;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return res.json({ ok: true, bars: hit.bars });
    try {
      let p = inflight.get(key);
      if (!p) { p = tvBars(symbol, tf, count).finally(() => inflight.delete(key)); inflight.set(key, p); }
      const bars = await p; cache.set(key, { at: Date.now(), bars });
      if (cache.size > 300) cache.delete(cache.keys().next().value as string);
      res.json({ ok: true, bars });
    } catch (e: any) { res.status(502).json({ ok: false, error: String(e?.message || "TradingView feed unavailable") }); }
  });
}
