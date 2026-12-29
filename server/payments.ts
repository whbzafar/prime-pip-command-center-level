import { randomUUID } from "node:crypto";
import type { Express, Request, RequestHandler } from "express";
import { privateListGet, privateListUpdate, recordComplete } from "./durableStore.js";

/**
 * Payment Method = talk to the admin on WhatsApp. No bank or wallet numbers are published anywhere in the app,
 * so there is nothing for a scammer to copy. The terms below are the only source of the price; the browser cannot change them.
 * Every time somebody opens the section or taps the WhatsApp button it is recorded for the admin panel.
 */
export const PAY = { fee: 100, monthly: 10, currency: "USD", ownerWhatsapp: "923406671495", ownerWhatsappDisplay: "03406671495" } as const;
type Interest = { id: string; at: number; action: string; ip?: string };
const INTERESTS = "payment_interest";
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const ipOf = (req: Request) => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
const hits = new Map<string, number[]>();
const limited = (key: string, max: number, windowMs: number) => { const now = Date.now(); const a = (hits.get(key) || []).filter((t) => now - t < windowMs); a.push(now); hits.set(key, a); if (hits.size > 5000) hits.clear(); return a.length > max; };

export function registerPaymentRoutes(app: Express, requireAdmin: RequestHandler) {
  app.get("/api/public/payment/methods", (_req, res) => { res.setHeader("Cache-Control", "no-store"); res.json({ pay: PAY }); });
  app.post("/api/public/payment/interest", async (req, res) => {
    if (limited(`pint:${ipOf(req)}`, 12, 3600_000)) return res.json({ ok: false });
    try {
      const action = clean(req.body?.action, 20) === "whatsapp" ? "whatsapp" : clean(req.body?.action, 20) === "trial" ? "trial" : "opened";
      await privateListUpdate(INTERESTS, (l) => [{ id: randomUUID(), at: Date.now(), action, ip: ipOf(req) } as Interest, ...l].slice(0, 400));
      res.json({ ok: true });
    } catch { res.json({ ok: false }); }
  });
  app.get("/api/admin/payments", requireAdmin, async (_req, res) => res.json({ pay: PAY, interests: (await privateListGet(INTERESTS)) || [], historyRead: recordComplete(`private:list_${INTERESTS}`) }));
}
