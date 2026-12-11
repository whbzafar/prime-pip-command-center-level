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
import { candlesFor, pktStamp } from './setupChart.js';
import { renderLiveChatShot, renderSetupShot, shotAvailable } from './setupShot.js';
import { sbtFeed } from '../src/utils/sbtMarket';
import { createHash } from 'node:crypto';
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
  const out = new Map<string, Recipient>();
  for (const u of readUsers()) {
    const n = normalizePhone((u as any).whatsapp, (u as any).country); if (!n) continue;
    if (!isActiveCommunityMember(u)) continue;
    out.set(n, { number: n, name: String((u as any).name || (u as any).username || ''), kind: (u as any).role === 'ADMIN' || (u as any).role === 'DEVELOPER' || (u as any).isDeveloper ? 'owner' : 'member' });
  }
  const owners = [process.env.WHATSAPP_ADMIN_NUMBERS || '', (() => { try { return getSessionConfig().ownerWhatsApp; } catch { return ''; } })(), '923406671495'].join(',').split(',');
  for (const o of owners) { const n = normalizePhone(o.trim(), 'pakistan'); if (n) out.set(n, { number: n, name: 'Owner', kind: 'owner' }); }
  return [...out.values()];
}

// ───────── session (login kept in the private store)
async function redisAuth(BufferJSON: any, initAuthCreds: () => any, proto: any) {
  const read = async (f: string) => { const r = await redisCmd(['HGET', K_AUTH, f]); return r ? JSON.parse(r, BufferJSON.reviver) : null; };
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
let reconnectTimer: NodeJS.Timeout | undefined;
let closing = false;
let reconnectNeedsOperator = false;
let saveCredentials = Promise.resolve();
const stats = { sent: 0, failed: 0, skipped: 0, lastSentAt: 0 };

// ───────── single owner: only ONE server process may hold the linked WhatsApp login at a time.
// Two processes on the same login (a standby host, a rolling deploy, a second instance) make WhatsApp replace one session
// with the other in a loop and corrupt the message keys ("Key used already or never filled"). A short lease in the shared
// store makes the others wait quietly; WHATSAPP_DISABLED=1 keeps a host (for example a standby) out of it completely.
const K_LEASE = 'ppfx:wa:owner'; const LEASE_MS = 90_000; const INSTANCE = `${process.env.HOSTNAME || 'host'}-${Math.random().toString(36).slice(2, 8)}`;
const waDisabled = () => process.env.WHATSAPP_DISABLED === '1';
const HOLD_LEASE = `
local owner = redis.call('GET', KEYS[1])
if owner == ARGV[1] or (not owner and ARGV[3] == 'acquire') then
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  return 1
end
return 0`;
const RELEASE_LEASE = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`;
let leaseExpiresAt = 0;
async function holdLease(mode: 'acquire' | 'renew'): Promise<'held' | 'busy' | 'unavailable'> {
  if (!durableEnabled) return 'held';
  const startedAt = Date.now();
  try {
    const result = await redisCmd(['EVAL', HOLD_LEASE, 1, K_LEASE, INSTANCE, LEASE_MS, mode]);
    if (result === 1 || result === '1') {
      leaseExpiresAt = startedAt + LEASE_MS;
      return 'held';
    }
    return result === 0 || result === '0' ? 'busy' : 'unavailable';
  } catch { return 'unavailable'; }
}
async function releaseLease() {
  leaseExpiresAt = 0;
  if (durableEnabled) await redisCmd(['EVAL', RELEASE_LEASE, 1, K_LEASE, INSTANCE]).catch(() => null);
}
function retryConnection(delay: number) {
  if (closing || reconnectNeedsOperator || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    void startSocket();
  }, delay);
  reconnectTimer.unref?.();
}
let leaseTimer: NodeJS.Timeout | null = null;
function keepLease() {
  if (leaseTimer || !durableEnabled) return;
  leaseTimer = setInterval(async () => {
    const connection = sock;
    if (!connection || closing) return;
    const result = await holdLease('renew');
    if (sock !== connection || closing || result === 'held') return;
    // Allow a brief Redis interruption while our last confirmed lease still protects this socket.
    if (result === 'unavailable' && Date.now() + 35_000 < leaseExpiresAt) return;
    sock = null;
    state = 'off';
    qrData = '';
    me = '';
    lastError = result === 'busy' ? 'This server lost ownership of the WhatsApp sender. Rechecking the session.' : 'The WhatsApp session store is temporarily unavailable. Retrying.';
    try { connection.end?.(undefined); } catch { /* already closed */ }
    retryConnection(10_000);
  }, 25_000); leaseTimer.unref?.();
}
process.once('SIGTERM', () => {
  closing = true;
  state = 'off';
  clearTimeout(reconnectTimer);
  const connection = sock; sock = null;
  try { connection?.end?.(undefined); } catch { /* already closed */ }
  void saveCredentials.then(releaseLease);
});

export function waStatus() { return { state, qr: state === 'qr' ? qrData : '', me: me ? mask(me) : '', queue: queue.length, ...stats, lastError, captureAvailable: shotAvailable(), storage: durableEnabled ? 'private store' : 'local disk' }; }

async function startSocket(): Promise<void> {
  if (starting) return starting;
  if (sock || closing || reconnectNeedsOperator) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = undefined;
  if (waDisabled()) { state = 'off'; lastError = 'WhatsApp sending is disabled on this server.'; return; }
  starting = (async () => {
    try {
      const lease = await holdLease('acquire');
      if (closing) return;
      if (lease !== 'held') {
        state = 'off';
        lastError = lease === 'busy' ? 'The WhatsApp sender is active on another server. Retrying.' : 'The WhatsApp session store is temporarily unavailable. Retrying.';
        retryConnection(15_000);
        return;
      }
      keepLease();
      state = 'connecting'; qrData = ''; lastError = '';
      const mod = await dyn('@whiskeysockets/baileys'); const bay = mod.default?.default ? mod.default : mod;
      const makeWASocket = bay.default || bay.makeWASocket; const { DisconnectReason, fetchLatestBaileysVersion, BufferJSON, initAuthCreds, proto, useMultiFileAuthState, Browsers } = bay;
      const auth = durableEnabled ? await redisAuth(BufferJSON, initAuthCreds, proto) : await useMultiFileAuthState(fileDir());
      const { default: pino } = await dyn('pino');
      let version: number[] | undefined; try { version = (await fetchLatestBaileysVersion()).version; } catch { /* built-in version */ }
      if (closing) return;
      if (durableEnabled && Date.now() + 35_000 >= leaseExpiresAt && await holdLease('renew') !== 'held') {
        state = 'off';
        lastError = 'The WhatsApp sender lease expired during startup. Retrying.';
        retryConnection(10_000);
        return;
      }
      const s = makeWASocket({ auth: auth.state, ...(version ? { version } : {}), logger: pino({ level: 'silent' }), browser: Browsers?.appropriate ? Browsers.appropriate('Chrome') : ['PrimePipFX', 'Chrome', '1.0'], markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false, connectTimeoutMs: 60_000 });
      sock = s;
      let credentialWriteFailed = false;
      let qrGeneration = 0;
      s.ev.on('creds.update', () => {
        if (sock !== s) return;
        saveCredentials = saveCredentials.then(async () => {
          await auth.saveCreds();
          credentialWriteFailed = false;
        }).catch(() => {
          credentialWriteFailed = true;
          if (sock === s) lastError = 'WhatsApp could not save the linked session. Check that the session store is available.';
        });
      });
      s.ev.on('connection.update', async (u: any) => {
        if (sock !== s) return;
        if (u.qr) {
          const generation = ++qrGeneration;
          const nextQr = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 }).catch(() => '');
          if (sock !== s || state === 'open' || generation !== qrGeneration) return;
          state = nextQr ? 'qr' : 'connecting'; qrData = nextQr;
        }
        if (u.isNewLogin || u.connection === 'open') qrGeneration++;
        if (u.isNewLogin) { state = 'connecting'; qrData = ''; }
        if (u.connection === 'open') { state = 'open'; qrData = ''; retry = 0; lastError = ''; me = String(s.user?.id || '').split(':')[0].split('@')[0]; void redisCmd(['DEL', K_WANT]).catch(() => null); void pump(); }
        if (u.connection === 'close') {
          const code = u.lastDisconnect?.error?.output?.statusCode;
          const restarting = code === DisconnectReason.restartRequired;
          sock = null; state = 'connecting'; qrData = ''; me = '';
          // WhatsApp can ask for a new socket immediately after accepting the QR.
          await saveCredentials;
          if (closing) return;
          if (restarting && credentialWriteFailed) {
            try { await auth.saveCreds(); }
            catch {
              lastError = 'WhatsApp could not save the linked session. Link again once the session store is reachable.';
              await releaseLease(); state = 'off'; return;
            }
          }
          if (code === DisconnectReason.loggedOut) {
            reconnectNeedsOperator = true;
            lastError = 'WhatsApp was unlinked on the phone. Link it again in Admin → WhatsApp.';
            await wipeSession(); await releaseLease(); state = 'off'; return;
          }
          if (code === DisconnectReason.connectionReplaced) {
            reconnectNeedsOperator = true;
            lastError = 'WhatsApp moved this login to another connection. Link it again to resume sending.';
            await releaseLease(); state = 'off'; return;
          }
          lastError = restarting ? '' : 'WhatsApp closed the connection. Reconnecting.';
          retryConnection(Math.min(60_000, (restarting ? 1000 : 2000) * ++retry));
        }
      });
    } catch {
      state = 'off';
      lastError = 'The WhatsApp sender could not start. Retrying the connection.';
      retryConnection(Math.min(60_000, 2000 * ++retry));
    }
    finally { starting = null; }
  })();
  return starting;
}
/** Start the sender when a login is already stored (called once at boot). */
export async function initWhatsApp() { try { if (await hasSession()) { void startSocket(); } } catch { /* optional feature */ } }

// ───────── queue
interface Job { number: string; text: string; image: Buffer; chat: Buffer; chatSent?: boolean; chartSent?: boolean; tries: number; claim?: string; label: string; at?: number }
const queue: Job[] = []; let pumping = false; const exists = new Map<string, boolean>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function logLine(line: Record<string, unknown>) { try { await redisCmd(['LPUSH', K_LOG, JSON.stringify({ at: Date.now(), ...line })]); await redisCmd(['LTRIM', K_LOG, 0, 99]); } catch { /* optional */ } }
export async function waLog(): Promise<any[]> { const r = await redisCmd(['LRANGE', K_LOG, 0, 59]).catch(() => null); return Array.isArray(r) ? r.map((x: string) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean) : []; }

async function pump() {
  if (pumping) return; pumping = true;
  try {
    while (queue.length) {
      if (state !== 'open' || !sock) break;
      const j = queue[0];
      if (j.at && Date.now() - j.at > MAX_AGE_MS) { queue.shift(); await finishClaim(j, false); continue; }
      const jid = `${j.number}@s.whatsapp.net`;
      try {
        if (!exists.has(j.number)) { const r = await sock.onWhatsApp(jid).catch(() => null); exists.set(j.number, Array.isArray(r) ? !!r[0]?.exists : true); }
        if (exists.get(j.number) === false) {
          await finishClaim(j, true);
          queue.shift(); stats.skipped++; await logLine({ to: mask(j.number), what: j.label, ok: false, note: 'not on WhatsApp' }); continue;
        }
        const messageId = (part: string) => j.claim ? createHash('sha256').update(`${j.claim}|${j.number}|${part}`).digest('hex').slice(0, 30).toUpperCase() : undefined;
        if (!j.chartSent) {
          await sock.sendMessage(jid, { image: j.image, caption: j.text }, { messageId: messageId('chart') });
          j.chartSent = true;
        }
        if (!j.chatSent) {
          await sock.sendMessage(jid, { image: j.chat, caption: 'PrimePipFX Live Chat · published trade alert' }, { messageId: messageId('chat') });
          j.chatSent = true;
        }
        await finishClaim(j, true);
        queue.shift(); stats.sent++; stats.lastSentAt = Date.now(); await logLine({ to: mask(j.number), what: j.label, ok: true });
      } catch (e: any) {
        j.tries++; lastError = String(e?.message || e).slice(0, 160);
        if (j.tries >= 3) { queue.shift(); stats.failed++; await logLine({ to: mask(j.number), what: j.label, ok: false, note: lastError }); await finishClaim(j, false); }
        else { await sleep(3000 * j.tries); }
      }
      await sleep(700 + Math.random() * 900);
    }
  } finally { pumping = false; }
}
function enqueue(j: Job) { j.at = j.at || Date.now(); queue.push(j); void pump(); }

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
    L.push(`🟡 *${ev.display}* · Level ${ev.level} ${ev.kind === 'TOUCHED' ? 'reached during the open H1 candle' : ev.kind === 'APPROACHING' ? 'approaching' : 'model ready'} (${side.toLowerCase()})`);
    L.push(`📍 Zone: ${fmtP(ev.zoneBottom, pip)} – ${fmtP(ev.zoneTop, pip)}`, 'The setup activates when an H1 candle tests this zone.');
    if (m) L.push(`📐 Model: *${m}*`);
    L.push('Stop loss and take profit are confirmed with the H1 setup.');
  }
  L.push(`Chart: ${(ev.feed || sbtFeed(ev.symbol)).replace('FOREXCOM:', 'FOREX.com · ').replace('BINANCE:', 'Binance · ')} · H1`);
  L.push(`⏰ ${pktStamp(ev.time)}`, '', '_Prime Pip SBT Indicator · primepipfx.site_', '_Educational only, not financial advice. Trading carries risk._');
  return L.join('\n');
}
export async function setupImageFor(ev: LevelEvent): Promise<Buffer | null> {
  try {
    const bars = await candlesFor(ev.symbol, ev.time - 1);
    if (ev.liveBar) bars.push(ev.liveBar);
    if (bars.length < 20) return null;
    const kind = ev.kind === 'APPROACHING' || ev.kind === 'TOUCHED' || ev.kind === 'READY' ? ev.kind : 'ACTIVATED';
    return await renderSetupShot({
      symbol: ev.symbol, display: ev.display, side: ev.side === 0 ? 1 : ev.side, level: ev.level, kind, feed: ev.feed || sbtFeed(ev.symbol),
      models: ev.models, price: ev.price, stop: ev.stop, target: ev.target, zoneTop: ev.zoneTop, zoneBottom: ev.zoneBottom, asOf: ev.time,
    }, bars, pktStamp(ev.time), fmtP);
  } catch (e) { console.warn('[WhatsApp] chart image failed:', (e as Error)?.message); return null; }
}

const memSent = new Set<string>();
const pendingRecipients = new Set<string>();
const sendingEvents = new Set<string>();
const recipientKey = (key: string, number: string) => `${key}:${number}`;
async function claim(key: string, number: string) {
  const lock = recipientKey(key, number);
  if (memSent.has(lock) || pendingRecipients.has(lock) || queue.length >= 3000) return false;
  pendingRecipients.add(lock);
  if (!durableEnabled) return true;
  try {
    if (Number(await redisCmd(['SISMEMBER', key, number])) === 0 &&
      await redisCmd(['SET', `${lock}:pending`, INSTANCE, 'NX', 'EX', 180]) === 'OK') return true;
  } catch { /* retry on the next delivery pass */ }
  pendingRecipients.delete(lock);
  return false;
}
async function finishClaim(job: Job, sent: boolean) {
  if (!job.claim) return;
  const lock = recipientKey(job.claim, job.number);
  if (sent) {
    memSent.add(lock);
    if (memSent.size > 12_000) memSent.delete(memSent.values().next().value!);
    await redisCmd(['SADD', job.claim, job.number]);
    void redisCmd(['EXPIRE', job.claim, 3 * 86_400]).catch(() => null);
  }
  pendingRecipients.delete(lock);
  void redisCmd(['DEL', `${lock}:pending`]).catch(() => null);
}

const captured = new Map<string, { image: Buffer; chat: Buffer }>();
const sendsSetup = (ev: LevelEvent) => ['APPROACHING', 'TOUCHED', 'ACTIVATED', 'READY'].includes(ev.kind);

/** Sends one setup to everyone who should have it. Safe to call many times for the same event. */
export async function broadcastSetups(events: LevelEvent[], now = Date.now()): Promise<{ events: number; queued: number }> {
  const todo = events.filter(e => sendsSetup(e) && now - e.time < MAX_AGE_MS && e.time <= now);
  if (!todo.length) return { events: 0, queued: 0 };
  if (state === 'off' && (await hasSession())) void startSocket();
  for (let i = 0; i < 25 && state !== 'open' && (state === 'connecting' || state === 'off') && (await hasSession()); i++) await sleep(1000);
  if (state !== 'open') return { events: todo.length, queued: 0 }; // not linked: nothing is claimed, the watcher retries while the setup is still fresh
  await syncUsersFromDurable().catch(() => null);
  const people = collectRecipients(); let queued = 0;
  for (const ev of todo) {
    if (sendingEvents.has(ev.id)) continue;
    sendingEvents.add(ev.id);
    const key = `ppfx:wa:sent:${ev.id}`;
    const fresh: Recipient[] = [];
    try {
      for (const p of people) if (await claim(key, p.number)) fresh.push(p);
      if (!fresh.length) continue;
      let images = captured.get(ev.id);
      if (!images) {
        const image = await setupImageFor(ev);
        const chat = image && await renderLiveChatShot(ev);
        if (!image || !chat) {
          lastError = 'Live chart or Live Chat capture is pending. Retrying the alert.';
          continue;
        }
        images = { image, chat };
        captured.set(ev.id, images);
        if (captured.size > 16) captured.delete(captured.keys().next().value!);
      }
      fresh.sort((x, y) => Number(y.kind === 'owner') - Number(x.kind === 'owner'));
      const caption = setupCaption(ev);
      for (const p of fresh.splice(0)) {
        enqueue({ number: p.number, text: caption, ...images, tries: 0, claim: key, label: `${ev.kind} ${ev.display} L${ev.level}` });
        queued++;
      }
    } finally {
      for (const p of fresh) {
        pendingRecipients.delete(recipientKey(key, p.number));
        void redisCmd(['DEL', `${recipientKey(key, p.number)}:pending`]).catch(() => null);
      }
      sendingEvents.delete(ev.id);
    }
  }
  return { events: todo.length, queued };
}

/** Test for the owner: the latest real setup (or a model-ready one) is sent to the given number with the real picture. */
export async function sendSample(number: string, ev: LevelEvent): Promise<boolean> {
  const image = await setupImageFor(ev);
  const chat = image && await renderLiveChatShot(ev);
  if (!image || !chat) return false;
  enqueue({ number, text: `Test alert\n\n${setupCaption(ev)}`, image, chat, tries: 0, label: `TEST ${ev.display}` });
  return true;
}

// ───────── routes
export function registerWhatsAppRoutes(app: Express, requireDeveloper: RequestHandler, latestEvents: () => Promise<{ events: LevelEvent[]; pairs: any[] } | null>) {
  app.get('/api/admin/whatsapp/status', requireDeveloper, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const people = collectRecipients(); const hasLogin = await hasSession();
    res.json({ ok: true, ...waStatus(), linked: hasLogin, recipients: people.map((p) => ({ name: p.name, number: mask(p.number), kind: p.kind })), log: await waLog() });
  });
  app.post('/api/admin/whatsapp/connect', requireDeveloper, (_req, res) => {
    if (waDisabled()) return res.status(409).json({ ok: false, error: 'WhatsApp sending is disabled on this server.' });
    if (state === 'off') { reconnectNeedsOperator = false; void startSocket(); }
    return res.status(202).json({ ok: true, ...waStatus() });
  });
  app.post('/api/admin/whatsapp/logout', requireDeveloper, async (_req, res) => {
    closing = true;
    reconnectNeedsOperator = true;
    state = 'off';
    clearTimeout(reconnectTimer); reconnectTimer = undefined;
    try {
      await starting;
      const connection = sock; sock = null;
      try { await connection?.logout?.(); } catch { /* already gone */ }
      await saveCredentials;
      await wipeSession(); await releaseLease();
      state = 'off'; me = ''; qrData = ''; lastError = ''; retry = 0;
      res.json({ ok: true });
    } finally { closing = false; }
  });
  app.post('/api/admin/whatsapp/test', requireDeveloper, async (req, res) => {
    const n = normalizePhone(req.body?.number || '923406671495', 'pakistan'); if (!n) return res.status(400).json({ ok: false, error: 'Enter a valid WhatsApp number.' });
    if (state !== 'open') return res.status(409).json({ ok: false, error: 'WhatsApp is not linked yet. Scan the QR code first.' });
    const lv = await latestEvents(); const ev = pickSample(lv); if (!ev) return res.status(503).json({ ok: false, error: 'No setup data is available yet.' });
    if (!await sendSample(n, ev)) return res.status(503).json({ ok: false, error: 'Both live captures are required. Verify Chromium and broker connectivity.' });
    res.json({ ok: true, to: mask(n), sample: `${ev.kind} ${ev.display} L${ev.level}` });
  });
  app.get('/api/admin/whatsapp/preview.png', requireDeveloper, async (_req, res) => {
    const lv = await latestEvents(); const ev = pickSample(lv); if (!ev) return res.status(503).send('No setup data yet');
    const img = await setupImageFor(ev); if (!img) return res.status(500).send('Could not draw the chart'); res.set({ 'Content-Type': img[0] === 0xff ? 'image/jpeg' : 'image/png', 'Cache-Control': 'no-store' }); res.send(img);
  });
}
export function pickSample(lv: { events: LevelEvent[]; pairs: any[] } | null): LevelEvent | null {
  const evs = [...(lv?.events || [])].filter(sendsSetup).sort((a, b) => b.time - a.time);
  return evs.find((e) => e.kind === 'ACTIVATED') || evs[0] || null;
}

/** Watcher: if the hourly job published but its call to the server was missed, the setup still goes out within minutes. */
export function startWhatsAppWatcher(latest: () => Promise<{ events: LevelEvent[]; pairs: any[] } | null>) {
  const tick = async () => { try { const lv = await latest(); if (lv?.events?.length) await broadcastSetups(lv.events); } catch (e) { console.warn('[WhatsApp] watcher:', (e as Error)?.message); } };
  setTimeout(() => { void initWhatsApp(); void tick(); }, 20_000); setInterval(() => void tick(), 30_000).unref?.(); // checks for a newly published setup every 30 s, so alerts leave within seconds of it being published
}
