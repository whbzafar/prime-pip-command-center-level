/**
 * WHATSAPP SETUP ALERTS — every new trade setup (Level activated / Level model ready) goes to the WhatsApp of every
 * member who gave a number, and to the owner, as a picture of the chart with the Prime Pip SBT levels plus the model and level.
 *
 *  • Sender: Baileys (free, WhatsApp-Web protocol). The owner links one WhatsApp number once by scanning a QR code in
 *    Admin → WhatsApp; the login is kept in the private store, so restarts and redeploys stay linked.
 *  • Delivery: a single in-order queue with a short random pause between messages (keeps the number safe from spam filters).
 *    A message is claimed per setup + number first, so a setup is never sent twice to the same person, however many times
 *    the hourly job or the watcher sees it.
 *  • Recipients are read fresh for every setup, so numbers added by new subscribers are included automatically.
 */
import type { Express, RequestHandler } from 'express';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { redisCmd, durableEnabled } from './durableStore.js';
import { readUsers, syncUsersFromDurable, isActiveCommunityMember } from './authService.js';
import { getSessionConfig } from './commandCenterService.js';
import { getDataDir } from './dataPath.js';
import { renderSetupImage, candlesFor, pktStamp } from './setupChart.js';
import { renderSetupShot, shotAvailable } from './setupShot.js';
import { fmtP, type LevelEvent } from './sbt/levelEvents.js';

const dyn: (m: string) => Promise<any> = new Function('m', 'return import(m)') as any;
const K_AUTH = 'ppfx:wa:auth', K_LOG = 'ppfx:wa:log', K_WANT = 'ppfx:wa:want';
const MAX_AGE_MS = 60 * 60_000;

// ───────── phone numbers
const DIAL: Record<string, string> = { pakistan: '92', india: '91', 'united arab emirates': '971', uae: '971', 'saudi arabia': '966', qatar: '974', kuwait: '965', oman: '968', bahrain: '973', 'united kingdom': '44', uk: '44', 'united states': '1', usa: '1', canada: '1', bangladesh: '880', afghanistan: '93', malaysia: '60', turkey: '90', australia: '61', germany: '49', france: '33', italy: '39', spain: '34', nigeria: '234', egypt: '20', indonesia: '62', 'south africa': '27' };
export function normalizePhone(raw: unknown, country?: string): string | null {
  const s = String(raw ?? '').trim(); if (!s) return null;
  const plus = s.startsWith('+'); let d = s.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (!plus && d.startsWith('0')) d = (DIAL[String(country || 'pakistan').trim().toLowerCase()] || '92') + d.slice(1);
  else if (!plus && d.length === 10 && d.startsWith('3') && (!country || /pakistan/i.test(country))) d = '92' + d;
  return d.length >= 9 && d.length <= 15 ? d : null;
}
const mask = (n: string) => (n.length > 6 ? `${n.slice(0, 3)}${'•'.repeat(n.length - 6)}${n.slice(-3)}` : n);

export interface Recipient { number: string; name: string; kind: 'owner' | 'member' }
export function collectRecipients(): Recipient[] {
  try { syncUsersFromDurable(); } catch { /* local list is used */ }
  const out = new Map<string, Recipient>();
  const includeExpired = process.env.WA_INCLUDE_EXPIRED === '1';
  for (const u of readUsers()) {
    const n = normalizePhone((u as any).whatsapp, (u as any).country); if (!n) continue;
    if (!includeExpired && !isActiveCommunityMember(u as any)) continue;
    out.set(n, { number: n, name: String((u as any).name || (u as any).username || ''), kind: (u as any).role === 'ADMIN' || (u as any).role === 'DEVELOPER' || (u as any).isDeveloper ? 'owner' : 'member' });
  }
  const owners = [process.env.WHATSAPP_ADMIN_NUMBERS || '', (() => { try { return getSessionConfig().ownerWhatsApp; } catch { return ''; } })(), '923406671495'].join(',').split(',');
  for (const o of owners) { const n = normalizePhone(o.trim(), 'pakistan'); if (n) out.set(n, { number: n, name: 'Owner', kind: 'owner' }); }
  return [...out.values()];
}

// ───────── session (login kept in the private store)
async function redisAuth(BufferJSON: any, initAuthCreds: () => any, proto: any) {
  const read = async (f: string) => { const r = await redisCmd(['HGET', K_AUTH, f]).catch(() => null); return r ? JSON.parse(r, BufferJSON.reviver) : null; };
  const write = (f: string, v: unknown) => redisCmd(['HSET', K_AUTH, f, JSON.stringify(v, BufferJSON.replacer)]);
  const del = (f: string) => redisCmd(['HDEL', K_AUTH, f]);
  const creds = (await read('creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => { const out: Record<string, any> = {}; await Promise.all(ids.map(async (id) => { let v = await read(`${type}-${id}`); if (type === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v); out[id] = v; })); return out; },
        set: async (data: Record<string, Record<string, any>>) => { const t: Promise<unknown>[] = []; for (const c of Object.keys(data)) for (const id of Object.keys(data[c])) { const v = data[c][id]; t.push(v ? write(`${c}-${id}`, v) : del(`${c}-${id}`)); } await Promise.all(t); },
      },
    },
    saveCreds: () => write('creds', creds),
  };
}
const fileDir = () => path.join(getDataDir(), 'wa_auth');
async function hasSession(): Promise<boolean> {
  if (durableEnabled) { const r = await redisCmd(['HEXISTS', K_AUTH, 'creds']).catch(() => 0); return Number(r) === 1; }
  try { return fs.existsSync(path.join(fileDir(), 'creds.json')); } catch { return false; }
}
async function wipeSession() {
  if (durableEnabled) await redisCmd(['DEL', K_AUTH]).catch(() => null);
  try { fs.rmSync(fileDir(), { recursive: true, force: true }); } catch { /* none */ }
}

type State = 'off' | 'connecting' | 'qr' | 'open';
let state: State = 'off'; let qrData = ''; let me = ''; let sock: any = null; let starting: Promise<void> | null = null; let retry = 0; let lastError = '';
const stats = { sent: 0, failed: 0, skipped: 0, lastSentAt: 0 };

// ───────── single owner: only ONE server process may hold the linked WhatsApp login at a time.
// Two processes on the same login (a standby host, a rolling deploy, a second instance) make WhatsApp replace one session
// with the other in a loop and corrupt the message keys ("Key used already or never filled"). A short lease in the shared
// store makes the others wait quietly; WHATSAPP_DISABLED=1 keeps a host (for example a standby) out of it completely.
const K_LEASE = 'ppfx:wa:owner'; const LEASE_MS = 90_000; const INSTANCE = `${process.env.HOSTNAME || 'host'}-${Math.random().toString(36).slice(2, 8)}`;
const waDisabled = () => process.env.WHATSAPP_DISABLED === '1';
async function holdLease(): Promise<boolean> {
  if (waDisabled()) return false;
  if (!durableEnabled) return true;
  try {
    const got = await redisCmd(['SET', K_LEASE, INSTANCE, 'NX', 'PX', LEASE_MS]);
    if (got) return true;
    const cur = await redisCmd(['GET', K_LEASE]);
    if (cur === INSTANCE) { await redisCmd(['PEXPIRE', K_LEASE, LEASE_MS]); return true; }
    return false;
  } catch { return !durableEnabled; } // store unreachable: do not start a second login blindly
}
async function releaseLease() { try { if (durableEnabled && (await redisCmd(['GET', K_LEASE])) === INSTANCE) await redisCmd(['DEL', K_LEASE]); } catch { /* expires on its own */ } }
let leaseTimer: NodeJS.Timeout | null = null;
function keepLease() {
  if (leaseTimer) return;
  leaseTimer = setInterval(async () => {
    if (!sock && state === 'off') return;
    if (!(await holdLease())) { lastError = 'Another server now owns the WhatsApp login.'; try { sock?.end?.(undefined); } catch { /* closed */ } sock = null; state = 'off'; me = ''; }
  }, 25_000); leaseTimer.unref?.();
}
process.once('SIGTERM', () => { void releaseLease(); });

export function waStatus() { return { state, qr: state === 'qr' ? qrData : '', me: me ? mask(me) : '', queue: queue.length, ...stats, lastError, storage: durableEnabled ? 'private store' : 'local disk' }; }

async function startSocket(): Promise<void> {
  if (starting) return starting;
  starting = (async () => {
    try {
      if (!(await holdLease())) { state = 'off'; lastError = waDisabled() ? 'WhatsApp sending is switched off on this server (standby).' : 'Another server owns the WhatsApp login right now.'; return; }
      keepLease();
      const mod = await dyn('@whiskeysockets/baileys'); const bay = mod.default?.default ? mod.default : mod;
      const makeWASocket = bay.default || bay.makeWASocket; const { DisconnectReason, fetchLatestBaileysVersion, BufferJSON, initAuthCreds, proto, useMultiFileAuthState, Browsers } = bay;
      const auth = durableEnabled ? await redisAuth(BufferJSON, initAuthCreds, proto) : await useMultiFileAuthState(fileDir());
      const { default: pino } = await dyn('pino');
      let version: number[] | undefined; try { version = (await fetchLatestBaileysVersion()).version; } catch { /* built-in version */ }
      state = 'connecting'; qrData = '';
      const s = makeWASocket({ auth: auth.state, ...(version ? { version } : {}), logger: pino({ level: 'silent' }), browser: Browsers?.appropriate ? Browsers.appropriate('Chrome') : ['PrimePipFX', 'Chrome', '1.0'], markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false, connectTimeoutMs: 60_000 });
      sock = s;
      s.ev.on('creds.update', () => { void auth.saveCreds(); });
      s.ev.on('connection.update', async (u: any) => {
        if (u.qr) { state = 'qr'; try { qrData = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 }); } catch { qrData = ''; } }
        if (u.connection === 'open') { state = 'open'; qrData = ''; retry = 0; lastError = ''; me = String(s.user?.id || '').split(':')[0].split('@')[0]; void redisCmd(['DEL', K_WANT]).catch(() => null); void pump(); }
        if (u.connection === 'close') {
          const code = u.lastDisconnect?.error?.output?.statusCode; sock = null; state = 'off'; me = '';
          if (code === DisconnectReason.loggedOut) { lastError = 'WhatsApp was unlinked on the phone. Link it again in Admin → WhatsApp.'; await wipeSession(); return; }
          lastError = String(u.lastDisconnect?.error?.message || 'connection closed').slice(0, 160);
          if (code === DisconnectReason.connectionReplaced) { lastError = 'WhatsApp login was opened somewhere else; this server stepped back.'; void releaseLease(); return; }
          retry++; setTimeout(() => { starting = null; void startSocket().catch(() => null); }, Math.min(60_000, 2000 * retry));
        }
      });
    } catch (e: any) { state = 'off'; lastError = String(e?.message || e).slice(0, 200); }
    finally { starting = null; }
  })();
  return starting;
}
/** Start the sender when a login is already stored (called once at boot). */
export async function initWhatsApp() { try { if (await hasSession()) { void startSocket(); } } catch { /* optional feature */ } }

// ───────── queue
interface Job { number: string; text: string; image?: Buffer; tries: number; claim?: string; label: string; at?: number }
const queue: Job[] = []; let pumping = false; const exists = new Map<string, boolean>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function logLine(line: Record<string, unknown>) { try { await redisCmd(['LPUSH', K_LOG, JSON.stringify({ at: Date.now(), ...line })]); await redisCmd(['LTRIM', K_LOG, 0, 99]); } catch { /* optional */ } }
export async function waLog(): Promise<any[]> { const r = await redisCmd(['LRANGE', K_LOG, 0, 59]).catch(() => null); return Array.isArray(r) ? r.map((x: string) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean) : []; }

async function pump() {
  if (pumping) return; pumping = true;
  try {
    while (queue.length) {
      if (state !== 'open' || !sock) break;
      const j = queue[0]; if (j.at && Date.now() - j.at > MAX_AGE_MS) { queue.shift(); if (j.claim) void redisCmd(['SREM', j.claim, j.number]).catch(() => null); continue; }
      const jid = `${j.number}@s.whatsapp.net`;
      try {
        if (!exists.has(j.number)) { const r = await sock.onWhatsApp(jid).catch(() => null); exists.set(j.number, Array.isArray(r) ? !!r[0]?.exists : true); }
        if (exists.get(j.number) === false) { queue.shift(); stats.skipped++; await logLine({ to: mask(j.number), what: j.label, ok: false, note: 'not on WhatsApp' }); continue; }
        await sock.sendMessage(jid, j.image ? { image: j.image, caption: j.text } : { text: j.text });
        queue.shift(); stats.sent++; stats.lastSentAt = Date.now(); await logLine({ to: mask(j.number), what: j.label, ok: true });
      } catch (e: any) {
        j.tries++; lastError = String(e?.message || e).slice(0, 160);
        if (j.tries >= 3) { queue.shift(); stats.failed++; await logLine({ to: mask(j.number), what: j.label, ok: false, note: lastError }); if (j.claim) void redisCmd(['SREM', j.claim, j.number]).catch(() => null); }
        else { await sleep(3000 * j.tries); }
      }
      await sleep(700 + Math.random() * 900);
    }
  } finally { pumping = false; }
}
function enqueue(j: Job) { if (queue.length > 3000) return; j.at = j.at || Date.now(); queue.push(j); void pump(); }

// ───────── setup messages
export function setupCaption(ev: LevelEvent): string {
  const buy = ev.side > 0; const dot = buy ? '🟢' : '🔴'; const side = buy ? 'BUY' : 'SELL'; const pip = undefined as number | undefined;
  const m = (ev.models || []).join(' + ');
  const L: string[] = [];
  if (ev.kind === 'ACTIVATED') {
    L.push(`${dot} *${side} ${ev.display}* · Level ${ev.level} activated (H1)`);
    if (m) L.push(`📐 Model: *${m}*`);
    L.push(`📍 Zone: ${fmtP(ev.zoneBottom, pip)} – ${fmtP(ev.zoneTop, pip)}`);
    L.push(`▶️ Entry: next H1 open (~${fmtP(ev.price, pip)})`, `🛑 Stop loss: ${fmtP(ev.stop, pip)}`, `🎯 Take profit (1:2): ${fmtP(ev.target, pip)}`);
  } else {
    L.push(`🟡 *${ev.display}* · Level ${ev.level} model ready (${side.toLowerCase()})`);
    L.push(`📍 Zone: ${fmtP(ev.zoneBottom, pip)} – ${fmtP(ev.zoneTop, pip)}`, 'The setup activates when an H1 candle tests this zone.');
  }
  L.push(`⏰ ${pktStamp(ev.time)}`, '', '_Prime Pip SBT Indicator · primepipfx.site_', '_Educational only, not financial advice. Trading carries risk._');
  return L.join('\n');
}
export async function setupImageFor(ev: LevelEvent): Promise<Buffer | null> {
  try {
    const bars = await candlesFor(ev.symbol, ev.time - 1).catch(() => []);
    const input = { symbol: ev.symbol, display: ev.display, side: ev.side === 0 ? 1 : ev.side, level: ev.level, kind: (ev.kind === 'READY' ? 'READY' : 'ACTIVATED') as 'READY' | 'ACTIVATED', models: ev.models, price: ev.price, stop: ev.stop, target: ev.target, zoneTop: ev.zoneTop, zoneBottom: ev.zoneBottom, asOf: ev.time, pip: undefined };
    if (shotAvailable() && bars.length >= 20) {
      const shot = await renderSetupShot(input, bars, pktStamp(ev.time), (n) => (n === undefined ? '' : fmtP(n))).catch((e) => { console.warn('[WhatsApp] pro-chart shot failed, using plain drawing:', (e as Error)?.message); return null; });
      if (shot) return shot;
    }
    return await renderSetupImage(input, bars);
  } catch (e) { console.warn('[WhatsApp] chart image failed:', (e as Error)?.message); return null; }
}

const memSent = new Map<string, Set<string>>();
async function claim(key: string, number: string): Promise<boolean> {
  if (durableEnabled) { const r = await redisCmd(['SADD', key, number]).catch(() => null); if (r !== null) { void redisCmd(['EXPIRE', key, 3 * 86400]).catch(() => null); return Number(r) === 1; } }
  const s = memSent.get(key) || new Set(); memSent.set(key, s); if (s.has(number)) return false; s.add(number); return true;
}

/** Sends one setup to everyone who should have it. Safe to call many times for the same event. */
export async function broadcastSetups(events: LevelEvent[], now = Date.now()): Promise<{ events: number; queued: number }> {
  const todo = events.filter((e) => (e.kind === 'ACTIVATED' || e.kind === 'READY') && now - e.time < MAX_AGE_MS && e.time - now < 2 * 3_600_000);
  if (!todo.length) return { events: 0, queued: 0 };
  if (state === 'off' && (await hasSession())) void startSocket();
  for (let i = 0; i < 25 && state !== 'open' && (state === 'connecting' || state === 'off') && (await hasSession()); i++) await sleep(1000);
  if (state !== 'open') return { events: todo.length, queued: 0 }; // not linked: nothing is claimed, the watcher retries while the setup is still fresh
  const people = collectRecipients(); let queued = 0;
  for (const ev of todo) {
    const key = `ppfx:wa:sent:${ev.id}`; const fresh: Recipient[] = [];
    for (const p of people) if (await claim(key, p.number)) fresh.push(p);
    if (!fresh.length) continue;
    fresh.sort((x, y) => (x.kind === 'owner' ? 0 : 1) - (y.kind === 'owner' ? 0 : 1)); // the owner's copy goes first, then every member
    const image = await setupImageFor(ev); const caption = setupCaption(ev);
    for (const p of fresh) { enqueue({ number: p.number, text: caption, image: image || undefined, tries: 0, claim: key, label: `${ev.kind} ${ev.display} L${ev.level}` }); queued++; }
  }
  return { events: todo.length, queued };
}

/** Test for the owner: the latest real setup (or a model-ready one) is sent to the given number with the real picture. */
export async function sendSample(number: string, ev: LevelEvent): Promise<boolean> {
  const image = await setupImageFor(ev); enqueue({ number, text: `🧪 *Test* — this is how every setup alert looks.\n\n${setupCaption(ev)}`, image: image || undefined, tries: 0, label: `TEST ${ev.display}` }); return true;
}

// ───────── routes
export function registerWhatsAppRoutes(app: Express, requireDeveloper: RequestHandler, latestEvents: () => Promise<{ events: LevelEvent[]; pairs: any[] } | null>) {
  app.get('/api/admin/whatsapp/status', requireDeveloper, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const people = collectRecipients(); const hasLogin = await hasSession();
    res.json({ ok: true, ...waStatus(), linked: hasLogin, recipients: people.map((p) => ({ name: p.name, number: mask(p.number), kind: p.kind })), log: await waLog() });
  });
  app.post('/api/admin/whatsapp/connect', requireDeveloper, async (_req, res) => { if (state === 'off') void startSocket(); res.json({ ok: true, ...waStatus() }); });
  app.post('/api/admin/whatsapp/logout', requireDeveloper, async (_req, res) => {
    try { await sock?.logout?.(); } catch { /* already gone */ }
    sock = null; state = 'off'; me = ''; qrData = ''; await wipeSession(); res.json({ ok: true });
  });
  app.post('/api/admin/whatsapp/test', requireDeveloper, async (req, res) => {
    const n = normalizePhone(req.body?.number || '923406671495', 'pakistan'); if (!n) return res.status(400).json({ ok: false, error: 'Enter a valid WhatsApp number.' });
    if (state !== 'open') return res.status(409).json({ ok: false, error: 'WhatsApp is not linked yet. Scan the QR code first.' });
    const lv = await latestEvents(); const ev = pickSample(lv); if (!ev) return res.status(503).json({ ok: false, error: 'No setup data is available yet.' });
    await sendSample(n, ev); res.json({ ok: true, to: mask(n), sample: `${ev.kind} ${ev.display} L${ev.level}` });
  });
  app.get('/api/admin/whatsapp/preview.png', requireDeveloper, async (_req, res) => {
    const lv = await latestEvents(); const ev = pickSample(lv); if (!ev) return res.status(503).send('No setup data yet');
    const img = await setupImageFor(ev); if (!img) return res.status(500).send('Could not draw the chart'); res.set({ 'Content-Type': img[0] === 0xff ? 'image/jpeg' : 'image/png', 'Cache-Control': 'no-store' }); res.send(img);
  });
}
export function pickSample(lv: { events: LevelEvent[]; pairs: any[] } | null): LevelEvent | null {
  const evs = [...(lv?.events || [])].filter((e) => e.kind === 'ACTIVATED' || e.kind === 'READY').sort((a, b) => b.time - a.time);
  return evs.find((e) => e.kind === 'ACTIVATED') || evs[0] || null;
}

/** Watcher: if the hourly job published but its call to the server was missed, the setup still goes out within minutes. */
export function startWhatsAppWatcher(latest: () => Promise<{ events: LevelEvent[]; pairs: any[] } | null>) {
  const tick = async () => { try { const lv = await latest(); if (lv?.events?.length) await broadcastSetups(lv.events); } catch (e) { console.warn('[WhatsApp] watcher:', (e as Error)?.message); } };
  setTimeout(() => { void initWhatsApp(); void tick(); }, 20_000); setInterval(() => void tick(), 30_000).unref?.(); // checks for a newly published setup every 30 s, so alerts leave within seconds of it being published
}
