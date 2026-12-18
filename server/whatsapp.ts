import {chartMedia,chartUploadCache} from './waChartMedia.js';
import {marketEnabled,withCustom,enabled,readDelivery,saveDelivery,recipientId} from './whatsappPreferences.js';
/** Linked WhatsApp delivery for H1 SBT level notices. */
import type { Express, RequestHandler } from 'express';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { redisCmd, durableEnabled } from './durableStore.js';
import { readUsers, syncUsersFromDurable, isActiveCommunityMember } from './authService.js';
import { getSessionConfig } from './commandCenterService.js';
import { getDataDir } from './dataPath.js';
import { pktStamp } from './setupChart.js';
import { renderSetupShot } from './setupShot.js';
import { sbtFeed } from '../src/utils/sbtMarket';
import { createHash, randomBytes } from 'node:crypto';
import type { LevelEvent } from './sbt/levelEvents.js';
import {confirmed,period,lines} from './sbt/position.js'
import { captureH1Model, H1, m5Frame,readState } from './sbt/sbtScanner.js';
import { currentH1Notices, onH1Notice } from './sbt/liveLevels.js';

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
    if(out.get(n)?.kind==='owner')continue;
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

export function waStatus() { return { state, qr: state === 'qr' ? qrData : '', me: me ? mask(me) : '', queue: queue.length, ...stats, lastError, captureAvailable: true, storage: durableEnabled ? 'private store' : 'local disk' }; }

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
      await restoreReceiptTracking();
      if (closing) return;
      if (durableEnabled && Date.now() + 35_000 >= leaseExpiresAt && await holdLease('renew') !== 'held') {
        state = 'off';
        lastError = 'The WhatsApp sender lease expired during startup. Retrying.';
        retryConnection(10_000);
        return;
      }
      const s = makeWASocket({ mediaCache: chartUploadCache(), auth: auth.state, ...(version ? { version } : {}), logger: pino({ level: 'silent' }), browser: Browsers?.appropriate ? Browsers.appropriate('Chrome') : ['PrimePipFX', 'Chrome', '1.0'], markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false, connectTimeoutMs: 60_000 });
      sock = s;
      s.ev.on('messages.update', (updates: Array<{ key: ReceiptKey; update: { status?: number | null } }>) => {
        if (sock !== s) return;
        const delivered = proto.WebMessageInfo.Status.DELIVERY_ACK;
        for (const { key, update } of updates) {
          if (typeof update.status === 'number' && update.status >= delivered) confirmReceipt(key);
        }
      });
      s.ev.on('message-receipt.update', (updates: Array<{ key: ReceiptKey; receipt: { receiptTimestamp?: unknown; readTimestamp?: unknown } }>) => {
        if (sock !== s) return;
        for (const { key, receipt } of updates) {
          if (Number(receipt.receiptTimestamp) > 0 || Number(receipt.readTimestamp) > 0) confirmReceipt(key);
        }
      });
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
interface Job { noticeId?:string; symbol?:string; number: string; text: string; image: Buffer; deadline?: number; tries: number; claim?: string; label: string; at?: number; messageId?: string }
const queue: Job[] = []; let pumping = false; const exists = new Map<string, boolean>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Keep receipt evidence on the persistent volume even without Redis.
function localReceipts(): any[] {
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(getDataDir(), 'wa-receipts.json'), 'utf8'));
    return Array.isArray(rows) ? rows.filter(row=>row?.at).slice(0,300) : [];
  } catch { return []; }
}
async function logLine(line: Record<string, unknown>) {
  const row = { at: Date.now(), ...line };
  try {
    const file = path.join(getDataDir(), 'wa-receipts.json');
    fs.writeFileSync(file+'.tmp',JSON.stringify([row,...localReceipts().slice(0,299)]),{mode:0o600});
    fs.renameSync(file+'.tmp',file);
  } catch { console.warn('[WhatsApp] Local delivery journal unavailable'); }
  if (!durableEnabled) return;
  try {
    await redisCmd(['LPUSH', K_LOG, JSON.stringify(row)]);
    await redisCmd(['LTRIM', K_LOG, 0, 299]);
  } catch { /* local journal remains available */ }
}
export async function waLog(): Promise<any[]> {
  const rows = localReceipts();
  if (durableEnabled) {
    const remote = await redisCmd(['LRANGE', K_LOG, 0, 299]).catch(()=>null);
    if(Array.isArray(remote)) for(const entry of remote) {
      try { const item=JSON.parse(entry); if(item?.at) rows.push(item); } catch { /* skip corrupt entry */ }
    }
  }
  return Array.from(new Map(rows.map(row=>[JSON.stringify(row),row])).values())
    .sort((a,b)=>b.at-a.at).slice(0,300);
}

type ReceiptKey = { fromMe?: boolean | null; id?: string | null };
type Delivery = { what: string; to: string; at: number };
const awaitingDelivery = new Map<string, Delivery>();
const RECEIPT_TTL = 24 * 60 * 60_000;
function trackReceipt(id: string, delivery: Delivery) {
  awaitingDelivery.set(id, delivery);
  if (awaitingDelivery.size > 300) awaitingDelivery.delete(awaitingDelivery.keys().next().value!);
}

async function restoreReceiptTracking() {
  const rows = await waLog();
  const seen = new Set<string>(rows.filter(row => row.delivery === 'delivered').map(row => row.messageId));
  for (const row of rows) {
    if (!row.messageId || seen.has(row.messageId) || Date.now() - row.at > RECEIPT_TTL) continue;
    seen.add(row.messageId);
    if (row.delivery === 'submitted') trackReceipt(row.messageId, { what: row.what, to: row.to, at: row.at });
  }
}

function confirmReceipt(key: ReceiptKey) {
  if (!key.fromMe || !key.id) return;
  const pending = awaitingDelivery.get(key.id);
  if (!pending) return;
  awaitingDelivery.delete(key.id);
  if (Date.now() - pending.at > RECEIPT_TTL) return;
  const { what, to } = pending;
  void logLine({ what, to, messageId: key.id, ok: true, delivery: 'delivered', note: 'Delivered · WhatsApp receipt' });
}

async function pump() {
  if (pumping) return; pumping = true;
  try {
    while (queue.length) {
      if (state !== 'open' || !sock) break;
      const j = queue[0];
      if (Date.now() >= (j.deadline ?? (j.at ?? 0) + MAX_AGE_MS)) {
        queue.shift(); stats.failed++; await finishClaim(j, false);
        await logLine({ to: mask(j.number), what: j.label, ok: false, note: 'H1 notice expired before send' });
        continue;
      }
      const jid = `${j.number}@s.whatsapp.net`;
      try {
        if (!exists.has(j.number)) { const r = await sock.onWhatsApp(jid).catch(() => null); exists.set(j.number, Array.isArray(r) ? !!r[0]?.exists : true); }
        if (exists.get(j.number) === false) {
          await finishClaim(j, true);
          queue.shift(); stats.skipped++; await logLine({ to: mask(j.number), what: j.label, ok: false, note: 'not on WhatsApp' }); continue;
        }
        if (j.deadline && Date.now() >= j.deadline) continue;
        // Check again after network lookups and on retries, just before submission.
        const preferences=await readDelivery();
        const current=withCustom(collectRecipients(),preferences).find(p=>p.number===j.number);
        if((j.noticeId&&!currentH1Notices().some(e=>e.id===j.noticeId))||(j.symbol&&!marketEnabled(preferences,j.symbol,true))||(j.claim&&!current)||!enabled(preferences,current??{number:j.number,kind:'member'})||(j.deadline&&Date.now()>=j.deadline)){
          queue.shift();stats.skipped++;await finishClaim(j,false);
          await logLine({to:mask(j.number),what:j.label,ok:false,note:'Skipped · disabled, ineligible or expired'});continue;
        }
        const messageId = j.messageId ??= j.claim ? createHash('sha256').update(`${j.claim}|${j.number}|chart`).digest('hex').slice(0, 30).toUpperCase() : randomBytes(15).toString('hex').toUpperCase();
        const to = mask(j.number);
        trackReceipt(messageId, { to, what: j.label, at: Date.now() });
        await sock.sendMessage(jid, { image: chartMedia(j.image), caption: j.text }, { messageId });
        await finishClaim(j, true);
        queue.shift(); stats.sent++; stats.lastSentAt = Date.now();
        if (awaitingDelivery.has(messageId)) await logLine({ to, what: j.label, messageId, ok: true, delivery: 'submitted', note: 'Submitted · awaiting receipt' });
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
  const feed = sbtFeed(ev.symbol).replace('FOREXCOM:', 'FOREX.com · ').replace('BINANCE:', 'Binance · ');
  return [
    '*'+ev.display+' '+(ev.side===1?'BUY':'SELL')+'* | '+ev.frame+' | '+(ev.frame==='M5'?'H4 ':'')+'Level '+ev.level,
    feed+' | '+pktStamp(ev.time),
    ev.contextLabel,ev.models?.join(' + '),lines(ev),
    ev.breakeven?'Break-even at '+ev.breakeven.toFixed(ev.digits):'',
    '_Educational only. Verify independently._'
  ].filter(Boolean).join('\n');
}
async function setupImageFor(ev: LevelEvent, deadline = Infinity) {
  const feed = sbtFeed(ev.symbol);
  if (!confirmed(ev)||!ev.liveBar) return {error:'No verified confirmed setup.'}
  let failure = 'The private SBT indicator could not complete this calculation.';
  try {
    const result = ev.frame==='M5'?await m5Frame(ev.symbol,ev.time,deadline):await captureH1Model(ev.symbol, ev.liveBar, deadline);
    if (!result) return { error: 'The H1 candle closed before the chart was ready.' };
    failure = 'Oracle could not render the SBT chart.';
    const s=readState(result.model,ev.symbol)
    if(!s||s.lastCandle!==ev.liveBar.time||s.trend!==ev.side||
      (ev.frame==='M5'?!s.shift:!s.signals.some(sig=>sig.time===s.lastCandle&&sig.level===ev.level&&sig.dir===ev.side&&sig.pd===ev.pd&&sig.zoneTop===ev.zoneTop&&sig.zoneBottom===ev.zoneBottom)))
      return {error:'Chart no longer matches this confirmed setup.'}
    return { image: await renderSetupShot(feed, result.h1, result.model, result.digits, deadline,ev) };
  } catch (e) {
    const reason = (e as Error).message;
    console.warn('[WhatsApp] chart image failed:', feed, reason);
    if (/no data|required broker H1 history/i.test(reason)) failure = 'Broker history is missing for the recorded H1 candle.';
    if (/no level box or 1–2–3 marking/i.test(reason)) failure = 'The indicator returned no level box or 1–2–3 marking for this setup.';
    if (/closing|candle closed/i.test(reason)) failure = 'The H1 candle closed before the chart was ready.';
    if (/engine is busy|restarting/i.test(reason)) failure = 'The indicator worker is busy. Try the preview again shortly.';
    return { error: failure };
  }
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
  pendingRecipients.delete(lock);
  if (sent) {
    memSent.add(lock);
    if (memSent.size > 12_000) memSent.delete(memSent.values().next().value!);
    try {
      await redisCmd(['SADD', job.claim, job.number]);
    } catch {
      // WhatsApp already accepted the submission. Keep its reservation until it expires
      // so a Redis interruption or fresh process does not resend it in this H1 window.
      console.warn('[WhatsApp] A submitted alert could not be saved in the delivery store. Its reservation will expire.');
      return;
    }
    void redisCmd(['EXPIRE', job.claim, 3 * 86_400]).catch(() => null);
  }
  void redisCmd(['DEL', `${lock}:pending`]).catch(() => null);
}

const captured = new Map<string, Buffer>();
const retryAfter = new Map<string, number>();

/** Only the live quote watcher can authorize subscriber delivery. */
async function broadcastSetups(events: LevelEvent[], now = Date.now()) {
  const eligible = new Set(currentH1Notices(now));
  const todo = events.filter(event => confirmed(event)&&eligible.has(event));
  if (!todo.length || state !== 'open') return { events: todo.length, queued: 0 };
  await syncUsersFromDurable().catch(() => null);
  const preferences=await readDelivery();
  const people = withCustom(collectRecipients(),preferences).filter(p=>enabled(preferences,p)).sort((x, y) => Number(y.kind === 'owner') - Number(x.kind === 'owner'));
  if(!people.length)return {events:todo.length,queued:0}
  let queued = 0;
  for (const ev of todo) {
    if(!marketEnabled(preferences,ev.symbol,true))continue
    const deadline = ev.time + period(ev.frame);
    if (Date.now() >= deadline || sendingEvents.has(ev.id) || (retryAfter.get(ev.id) ?? 0) > Date.now()) continue;
    sendingEvents.add(ev.id);
    const key = `ppfx:wa:sent:${ev.id}`;
    const fresh: Recipient[] = [];
    try {
      fresh.push(...(await Promise.all(people.map(async person => await claim(key, person.number) ? person : null)))
        .filter((person): person is Recipient => person !== null));
      if (!fresh.length || Date.now() >= deadline) continue;
      let image = captured.get(ev.id);
      if (!image) {
        const result = await setupImageFor(ev, deadline);
        image = result.image;
        if (!image) {
          lastError = result.error ?? 'The live SBT chart could not be captured.';
          retryAfter.set(ev.id, Date.now() + 10_000);
          await logLine({ what: `ACTIVATED ${ev.display} ${ev.frame} L${ev.level}`, ok: false, note: lastError });
          continue;
        }
        captured.set(ev.id, image);
        if (captured.size > 16) captured.delete(captured.keys().next().value!);
      }
      if (Date.now() >= deadline||!currentH1Notices().includes(ev)) continue;
      const text = setupCaption(ev);
      for (const p of fresh.splice(0)) {
        enqueue({ noticeId:ev.id,symbol:ev.symbol,number: p.number, text, image, deadline, tries: 0, claim: key, label: `ACTIVATED ${ev.display} ${ev.frame} L${ev.level}` });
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

/** Owner-initiated test using a recorded live candle and the actual private indicator. */
async function sendSample(number: string, ev: LevelEvent) {
  const { image, error } = await setupImageFor(ev);
  if (!image) return error;
  enqueue({ symbol:ev.symbol,number, text: `Test alert\n\n${setupCaption(ev)}`, image, tries: 0, label: `TEST ${ev.display}` });
  return null;
}

// ───────── routes
export function registerWhatsAppRoutes(app: Express, requireDeveloper: RequestHandler, latestEvents: () => Promise<{ events: LevelEvent[]; pairs: any[] } | null>) {
  app.get('/api/admin/whatsapp/status', requireDeveloper, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const prefs=await readDelivery().catch(()=>null);
    const lv=await latestEvents().catch(()=>null)
    const markets=[...new Set([...(lv?.pairs??[]).map(p=>p.symbol),...Object.keys(prefs?.markets??{})])].sort().map(symbol=>{
      const p=lv?.pairs.find(p=>p.symbol===symbol)
      return {symbol,display:p?.display||symbol,market:p?.market||'',...prefs?.markets?.[symbol]??{announce:true,whatsapp:true}}
    })
    const people = withCustom(collectRecipients(),prefs); const hasLogin = await hasSession();
    res.json({ ok: true, ...waStatus(), linked: hasLogin,markets,revision:prefs?.revision,students:prefs?.students, recipients: people.map((p) => ({ id:recipientId(p.number),enabled:prefs?enabled(prefs,p):null,name: p.name, number: mask(p.number), kind: p.kind })), log: await waLog() });
  });
  app.post('/api/admin/whatsapp/delivery',requireDeveloper,async(req,res)=>{
    res.set('Cache-Control','no-store');
    try{
      await saveDelivery(collectRecipients(),req.body);
      res.json({ok:true});
    }catch(e:any){
      const status=e.message==='Conflict'?409:['Invalid switch','Unknown recipient'].includes(e.message)?400:503;
      res.status(status).json({ok:false,error:status===409?'Settings changed elsewhere. Review the refreshed list.':status===400?'Check country code, duplicates and the limit of 50 additional numbers.':'Settings unavailable. Please refresh before retrying.'});
    }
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
    const prefs=await readDelivery().catch(()=>null);
    const person=withCustom(collectRecipients(),prefs).find(p=>p.number===n);
    if(!prefs||!marketEnabled(prefs,ev.symbol,true)||!enabled(prefs,person??{number:n,kind:'member'}))return res.status(409).json({ok:false,error:'Delivery disabled for this number or settings unavailable.'});
    const error = await sendSample(n, ev);
    if (error) return res.status(503).json({ ok: false, error });
    res.json({ ok: true, to: mask(n), sample: `${ev.kind} ${ev.display} L${ev.level}` });
  });
  app.get('/api/admin/whatsapp/preview.png', requireDeveloper, async (_req, res) => {
    const lv = await latestEvents(); const ev = pickSample(lv); if (!ev) return res.status(503).send('No setup data yet');
    const { image, error } = await setupImageFor(ev);
    if (!image) return res.status(503).send(error);
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }).send(image);
  });
}
export function pickSample(lv: { events: LevelEvent[]; pairs: any[] } | null): LevelEvent | null {
  return [...(lv?.events ?? [])].filter(confirmed)
    .sort((a, b) => b.time - a.time)[0] ?? null;
}

export function startWhatsAppWatcher() {
  const send = (events: LevelEvent[]) => void broadcastSetups(events).catch((error: Error) => {
    console.warn('[WhatsApp] live H1 delivery:', error.message);
  });
  onH1Notice(event => send([event]));
  void initWhatsApp();
  setInterval(() => {
    const events = currentH1Notices();
    const active = new Set(events.map(event => event.id));
    for (const id of retryAfter.keys()) if (!active.has(id)) retryAfter.delete(id);
    if (events.length) send(events);
  }, 5000).unref?.();
}
