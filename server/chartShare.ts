import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { privateGet, privateSet, privateListGet, privateListUpdate, durableEnabled } from "./durableStore.js";

/**
 * Chart share links (like TradingView "share layout"): a member publishes a snapshot of their chart
 * (symbol, timeframe, drawings/indicators document) and gets a short link anyone can open read-only.
 * Stored one key per chart in the durable private store (in-memory fallback when Redis is not connected).
 */
const MAX_BYTES = 2_500_000;
const mem = new Map<string, string>();
const ID = /^[A-Za-z0-9_-]{6,24}$/;
const SAFE = /^[a-f0-9]{8,24}$/; // new ids are hex so they map 1:1 onto a storage key

/** Survives restarts: Redis when connected, otherwise the encrypted shared bucket; memory only as a last resort. */
async function save(id: string, json: string) {
  mem.set(id, json);
  try { await privateListUpdate(`chart${id}`, () => [JSON.parse(json)]); return; } catch { /* storage not available: memory copy only */ }
  if (durableEnabled) await privateSet(`chart_${id}`, json);
}
async function load(id: string): Promise<string | null> {
  if (SAFE.test(id)) {
    try { const l = await privateListGet(`chart${id}`); if (l && l[0]) return JSON.stringify(l[0]); } catch { /* fall through */ }
  }
  if (durableEnabled) { try { const r = await privateGet(`chart_${id}`); if (r) return r; } catch { /* fall through */ } }
  return mem.get(id) ?? null;
}

export function registerChartShareRoutes(app: Express, requireMember: RequestHandler) {
  app.post("/api/charts/share", requireMember, async (req, res) => {
    try {
      const b = req.body || {};
      const symbol = String(b.symbol || "").slice(0, 40);
      const interval = String(b.interval || "").slice(0, 12);
      const engine = b.engine === "tv" ? "tv" : "pro";
      if (!symbol) return res.status(400).json({ error: "Missing symbol" });
      const image = engine === "pro" ? null : typeof b.image === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.image) && b.image.length < 1_800_000 ? b.image : null;
      const doc = { v: 3, engine, symbol, interval, state: engine === "pro" ? (b.state ?? null) : null, drawings: engine === "pro" ? (b.drawings ?? null) : null, image, title: String(b.title || "").slice(0, 80), at: Date.now() };
      const json = JSON.stringify(doc);
      if (json.length > MAX_BYTES) return res.status(413).json({ error: "This chart is too large to share" });
      const id = randomBytes(8).toString("hex");
      await save(id, json);
      res.json({ id });
    } catch (e: any) { res.status(500).json({ error: "Could not create the link" }); }
  });

  app.get("/api/public/charts/:id", async (req, res) => {
    const id = String(req.params.id || "");
    if (!ID.test(id)) return res.status(404).json({ error: "Not found" });
    try {
      const raw = await load(id);
      if (!raw) return res.status(404).json({ error: "This chart link is no longer available" });
      res.setHeader("Cache-Control", "public, max-age=60");
      res.type("application/json").send(raw);
    } catch { res.status(500).json({ error: "Could not load the chart" }); }
  });
}
