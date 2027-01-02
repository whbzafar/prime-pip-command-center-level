import { mkdir, statfs, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDataDir } from './dataPath.js';
import { randomBytes, createHash } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { privateGet, privateSet, privateListGet, privateListUpdate, durableEnabled } from "./durableStore.js";

/**
 * Chart share links (like TradingView "share layout"): a member publishes a snapshot of their chart
 * (symbol, timeframe, drawings/indicators document) and gets a short link anyone can open read-only.
 * Each link uses a separate file on the persistent volume with private-store fallback.
 */
const MAX_BYTES = 2_500_000;
const mem = new Map<string, string>();
const ID = /^[A-Za-z0-9_-]{6,24}$/;
const SAFE = /^[a-f0-9]{8,24}$/; // new ids are hex so they map 1:1 onto a storage key

// Immutable snapshots live on Oracle's persistent volume. Legacy links still
// resolve through the original store. Publish only after a successful write.
const folder = () => join(getDataDir(), 'shared-charts');
async function save(id: string, json: string) {
  try {
    const dir = folder();
    await mkdir(dir, {recursive:true, mode:0o700});
    const {bavail,bsize}=await statfs(dir);
    if (bavail*bsize < 512*1024*1024 + MAX_BYTES) throw Error('Volume reserve reached');
    const file = join(dir,id+'.json');
    await writeFile(file+'.tmp',json,{flag:'wx',mode:0o600});
    try { await rename(file+'.tmp',file); }
    catch (error) { await unlink(file+'.tmp').catch(()=>{}); throw error; }
  } catch {
    if (durableEnabled) await privateSet('chart_'+id,json);
    else await privateListUpdate('chart'+id, () => [JSON.parse(json)]);
  }
  if (mem.size >= 16) mem.delete(mem.keys().next().value!);
  mem.set(id,json);
}
async function load(id: string): Promise<string | null> {
  const hit=mem.get(id);
  if(hit) return hit;
  if (SAFE.test(id)) {
    try { return await readFile(join(folder(),id+'.json'),'utf8'); } catch { /* legacy storage */ }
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
      const image = typeof b.image === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.image) && b.image.length < 1_800_000 ? b.image : null;
      if ((b.version === 4 || b.image) && !image)
        return res.status(400).json({error:"Chart image missing or too large. Please capture it again."});
      const feed = typeof b.feed === 'string' && /^[A-Z0-9_.!&-]+:[A-Z0-9_.!&-]+$/i.test(b.feed) && b.feed.length <= 64 ? b.feed : null;
      const doc = { v: image ? 4 : 3, engine, symbol, interval, feed, state: !image && engine === "pro" ? (b.state ?? null) : null, drawings: engine === "pro" ? (b.drawings ?? null) : null, image, title: String(b.title || "").slice(0, 80), at: Date.now() };
      let json = JSON.stringify(doc);
      if (image && Buffer.byteLength(json)>MAX_BYTES) json=JSON.stringify({...doc,drawings:null});
      if (Buffer.byteLength(json) > MAX_BYTES) return res.status(413).json({ error: "This chart is too large to share" });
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

/**
 * Per-student drawing auto-save: every member's chart drawings (one document per symbol) follow the account, so they
 * come back on any device and after the browser cache is cleared. One private record per account and ticker, with legacy list reads.
 */
const DRAW_MAX_DOC = 400_000;
const pairKey=(req:any,t:string)=>'chartv3_'+createHash('sha256').update(JSON.stringify([req.currentUser.id,t])).digest('hex');
const userKey = (req: any) => { const id = String(req?.currentUser?.id || ""); return /^[A-Za-z0-9_-]{3,64}$/.test(id) ? `drw${id.replace(/[^A-Za-z0-9]/g, "")}` : ""; };
const TICKER = /^[A-Z0-9._-]{1,24}$/;
export function registerDrawingSyncRoutes(app: Express, requireMember: RequestHandler) {
  app.get("/api/charts/drawings", requireMember, async (req, res) => {
    const k = userKey(req); if (!k) return res.status(401).json({ ok: false, error: "Please sign in." });
    try { const t=String(req.query.ticker||'').toUpperCase()
      if(t&&!TICKER.test(t))return res.status(400).json({ok:false,error:'Bad symbol'})
      const single=t?await privateListGet(pairKey(req,t)):[]
      if(!single)throw Error('Unavailable')
      const l=single[0]?[{[t]:single[0]}]:await privateListGet(k)
      if(!l)throw Error('Unavailable')
      if(t)return res.set('Cache-Control','private, no-store').json({ok:true,docs:l[0]?.[t]?{[t]:l[0][t]}:{}})
      res.setHeader("Cache-Control", "private, no-store"); res.json({ ok: true, docs: (l && l[0]) || {} }); }
    catch { res.status(500).json({ ok: false, error: "Could not load your drawings" }); }
  });
  app.put("/api/charts/drawings/:ticker", requireMember, async (req, res) => {
    const k = userKey(req); if (!k) return res.status(401).json({ ok: false, error: "Please sign in." });
    const t = String(req.params.ticker || "").toUpperCase(); if (!TICKER.test(t)) return res.status(400).json({ ok: false, error: "Bad symbol" });
    const doc = req.body?.doc; const at = Number(req.body?.at) || Date.now();
    if (!doc || typeof doc !== "object") return res.status(400).json({ ok: false, error: "Missing drawings" });
    if (JSON.stringify(doc).length > DRAW_MAX_DOC) return res.status(413).json({ ok: false, error: "Too many drawings on this chart" });
    try {
      if(!Number.isSafeInteger(at)||at<=0||at>Date.now()+300000)return res.status(400).json({ok:false,error:'Check device clock'})
      const saved=await privateListUpdate(pairKey(req,t),list=>{
        if(list[0]?.at>at)return list
        return [{doc,at}]
      })
      if(saved[0]?.at>at)return res.status(409).json({ok:false,error:'A newer version exists'})
      res.json({ok:true});
    } catch { res.status(500).json({ ok: false, error: "Could not save your drawings" }); }
  });
}
