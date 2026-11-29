import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Express, Request, RequestHandler } from "express";
import { privateListGet, privateListUpdate } from "./durableStore.js";

/**
 * Payment Method: account details (owned by the server only), payment requests with a screenshot, admin verification.
 *  - The prices and the account details live ONLY here; the browser can never change them.
 *  - Every request gets a unique reference code the payer must write in the transfer note, plus a private receipt key
 *    (only its hash is stored) so only the payer can look up the status of their own request.
 *  - A request NEVER grants access by itself. Only the admin, after checking the money really arrived, can approve it.
 *  - Screenshots are validated by their real file signature, size-capped, and the same picture cannot be used twice.
 */
export const PAY = { fee: 100, monthly: 10, currency: "USD", payeeName: "WAHAB ZAFAR", ownerWhatsapp: "923406671495" } as const;
export const ACCOUNTS = [
  { id: "jazzcash", label: "JazzCash", kind: "mobile", fields: [{ k: "Account number", v: "03081632893" }, { k: "Account title", v: "WAHAB ZAFAR" }] },
  { id: "ubl", label: "UBL (United Bank Limited)", kind: "bank", fields: [{ k: "Account number", v: "1036325926689" }, { k: "Account title", v: "WAHAB ZAFAR" }, { k: "Bank", v: "United Bank Limited" }] },
  { id: "binance", label: "Binance (USDT)", kind: "crypto", fields: [{ k: "Binance ID (Pay ID)", v: "540095937" }, { k: "Network", v: "TRC-20 (TRON) only" }, { k: "TRC-20 address", v: "TAmmWivbuAiugHtdzAw1hdqNNANuWfRYLn" }] },
] as const;

type Req = { id: string; ref: string; keyHash: string; method: string; name: string; phone: string; whatsapp: string; txnId: string; amount: string; note: string; shotHash: string; shotBytes: number; at: number; status: "pending" | "approved" | "rejected"; decidedAt?: number; adminNote?: string; ip?: string; flags: string[] };
type Interest = { id: string; at: number; method: string; name: string; whatsapp: string; ip?: string };
const REQS = "payment_requests", INTERESTS = "payment_interest", shotList = (id: string) => `payshot_${id.replace(/[^a-z0-9]/gi, "")}`;

const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const ipOf = (req: Request) => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newRef = () => "PPFX-" + Array.from(randomBytes(5), (b) => ALPHA[b % ALPHA.length]).join("");
const validPhone = (p: string) => /^\+?[\d\s\-()]{9,18}$/.test(p) && p.replace(/\D/g, "").length >= 9;
const digits = (p: string) => { let d = p.replace(/\D/g, ""); if (d.startsWith("0")) d = "92" + d.slice(1); return d; };

const hits = new Map<string, number[]>();
const limited = (key: string, max: number, windowMs: number) => { const now = Date.now(); const a = (hits.get(key) || []).filter((t) => now - t < windowMs); a.push(now); hits.set(key, a); if (hits.size > 5000) hits.clear(); return a.length > max; };

/** Real file type from the first bytes (the browser-supplied type is never trusted). */
const sniff = (b: Buffer): "jpeg" | "png" | "webp" | "" => {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "webp";
  return "";
};

export function registerPaymentRoutes(app: Express, requireAdmin: RequestHandler) {
  const guard = (name: string, max: number, windowMs: number): RequestHandler => (req, res, next) => {
    if (limited(`${name}:${ipOf(req)}`, max, windowMs)) return res.status(429).json({ error: "Too many attempts. Please wait a while and try again." });
    next();
  };

  // public: terms + the accounts (never cached anywhere; the payer is also told to pay only what this screen shows)
  app.get("/api/public/payment/methods", (_req, res) => { res.setHeader("Cache-Control", "no-store"); res.json({ pay: PAY, accounts: ACCOUNTS, ref: newRef() }); });

  // public: somebody opened the payment section / tapped "I want to buy" → shows up in the admin panel
  app.post("/api/public/payment/interest", guard("pint", 12, 3600_000), async (req, res) => {
    try {
      const rec: Interest = { id: randomUUID(), at: Date.now(), method: clean(req.body?.method, 20), name: clean(req.body?.name, 60), whatsapp: clean(req.body?.whatsapp, 25), ip: ipOf(req) };
      await privateListUpdate(INTERESTS, (l) => [rec, ...l].slice(0, 300));
      res.json({ ok: true });
    } catch { res.json({ ok: false }); }
  });

  // public: submit a payment request with the screenshot
  app.post("/api/public/payment/submit", guard("psub", 5, 3600_000), async (req, res) => {
    try {
      const b = req.body || {};
      if (clean(b.website, 20)) return res.json({ ok: true, id: "x", ref: "x", key: "x" }); // honeypot: bots fill hidden fields
      const method = clean(b.method, 20); if (!ACCOUNTS.some((a) => a.id === method)) return res.status(400).json({ error: "Choose the payment method you used." });
      const name = clean(b.name, 60), phone = clean(b.phone, 20), whatsapp = clean(b.whatsapp, 20), txnId = clean(b.txnId, 60), note = clean(b.note, 300);
      const ref = clean(b.ref, 12).toUpperCase(); const amount = clean(b.amount, 20);
      if (name.length < 3) return res.status(400).json({ error: "Enter your full name." });
      if (!validPhone(phone)) return res.status(400).json({ error: "Enter a valid phone number." });
      if (!validPhone(whatsapp)) return res.status(400).json({ error: "Enter your WhatsApp number so we can message you after approval." });
      if (!/^PPFX-[A-Z0-9]{5}$/.test(ref)) return res.status(400).json({ error: "Reload this screen to get a fresh payment reference." });
      const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.screenshot || ""));
      if (!m) return res.status(400).json({ error: "Upload the payment screenshot (JPG, PNG or WebP)." });
      const buf = Buffer.from(m[1], "base64");
      if (buf.length < 4000) return res.status(400).json({ error: "That screenshot is too small to be a payment proof." });
      if (buf.length > 900_000) return res.status(400).json({ error: "Screenshot is too large (max 900 KB). Try a smaller one." });
      if (!sniff(buf)) return res.status(400).json({ error: "That file is not a real image." });
      const shotHash = sha(buf); const key = randomBytes(18).toString("base64url"); const id = randomUUID();
      const flags: string[] = []; let dup = "";
      await privateListUpdate(REQS, (l) => {
        const d = l.find((r: Req) => r.shotHash === shotHash); if (d) { dup = d.ref; return l; }
        if (txnId && l.some((r: Req) => r.txnId && r.txnId.toLowerCase() === txnId.toLowerCase())) flags.push("Transaction ID was already used in another request");
        if (l.filter((r: Req) => r.status === "pending" && r.phone === phone).length >= 2) flags.push("Several pending requests from this phone");
        const rec: Req = { id, ref, keyHash: sha(key), method, name, phone, whatsapp, txnId, amount, note, shotHash, shotBytes: buf.length, at: Date.now(), status: "pending", ip: ipOf(req), flags };
        return [rec, ...l].slice(0, 1000);
      });
      if (dup) return res.status(409).json({ error: "This exact screenshot was already submitted. Each payment needs its own proof." });
      await privateListUpdate(shotList(id), () => [{ data: String(b.screenshot) }]);
      res.json({ ok: true, id, ref, key });
    } catch { res.status(500).json({ error: "Could not submit right now. Please try again in a minute." }); }
  });

  // public: the payer checks their own request (receipt key in a header, never in the URL)
  app.get("/api/public/payment/status/:id", guard("pst", 60, 600_000), async (req, res) => {
    const id = clean(req.params.id, 60); const key = String(req.headers["x-receipt-key"] || "");
    const r = ((await privateListGet(REQS)) || []).find((x: Req) => x.id === id) as Req | undefined;
    if (!r || !key || !same(sha(key), r.keyHash)) return res.status(401).json({ error: "Receipt not found." });
    res.json({ ref: r.ref, status: r.status, at: r.at, decidedAt: r.decidedAt, adminNote: r.status === "rejected" ? r.adminNote || "" : "" });
  });

  // admin
  app.get("/api/admin/payments", requireAdmin, async (_req, res) => {
    const reqs = (((await privateListGet(REQS)) || []) as Req[]).map(({ keyHash, shotHash, ...r }) => ({ ...r, wa: digits(r.whatsapp) }));
    const interests = (await privateListGet(INTERESTS)) || [];
    res.json({ pay: PAY, requests: reqs, interests });
  });
  app.get("/api/admin/payments/:id/screenshot", requireAdmin, async (req, res) => {
    const l = (await privateListGet(shotList(clean(req.params.id, 60)))) || [];
    if (!l[0]?.data) return res.status(404).json({ error: "No screenshot" });
    res.json({ data: l[0].data });
  });
  const decide = (to: "approved" | "rejected"): RequestHandler => async (req, res) => {
    const id = clean(req.params.id, 60); const adminNote = clean(req.body?.note, 200); let result = "notfound";
    await privateListUpdate(REQS, (l) => l.map((r: Req) => {
      if (r.id !== id) return r;
      if (r.status !== "pending") { result = "state"; return r; }
      result = "ok"; return { ...r, status: to, decidedAt: Date.now(), adminNote };
    }));
    if (result === "notfound") return res.status(404).json({ error: "Request not found" });
    if (result === "state") return res.status(409).json({ error: "This request was already decided." });
    res.json({ ok: true });
  };
  app.post("/api/admin/payments/:id/approve", requireAdmin, decide("approved"));
  app.post("/api/admin/payments/:id/reject", requireAdmin, decide("rejected"));
}
