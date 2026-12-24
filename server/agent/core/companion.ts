import crypto from 'crypto';
import { VersionedStore, type Kv } from './persist.js';

/**
 * PRIME COMPANION HUB — the server side of computer control.
 * The owner runs public/companion/prime-companion.mjs on their own computer and pairs it with a one-time code.
 * The server only QUEUES commands for that user's own paired devices; the companion decides, inside the folders the
 * owner allowed, and asks the owner on the device itself before anything that changes or opens something.
 * Device tokens are stored only as SHA-256 hashes. Commands are kept in memory and expire.
 */
export const ACTIONS = ['list', 'stat', 'read', 'search', 'write', 'mkdir', 'move', 'copy', 'delete', 'open_file', 'open_url', 'browse', 'run', 'screenshot'] as const;
/** Prime Drive's own actions. Kept apart so the general command and plan routes can never start or steer a screen session. */
export const DRIVE_ACTIONS = ['drive_start', 'drive_look', 'drive_act', 'drive_stop'] as const;
export type Action = typeof ACTIONS[number] | typeof DRIVE_ACTIONS[number];
/** Actions the companion performs without asking (read-only, inside allowed folders). Everything else asks on the device. */
export const READ_ONLY: Action[] = ['list', 'stat', 'read', 'search'];
export interface Device { id: string; userId: string; name: string; platform: string; roots: string[]; capabilities: string[]; tokenHash: string; createdAt: number; lastSeen: number; revoked: boolean; version: string }
export interface Command { id: string; userId: string; deviceId: string; action: Action; args: Record<string, unknown>; createdAt: number; state: 'queued' | 'sent' | 'done' | 'failed' | 'declined' | 'expired'; result?: unknown; error?: string; finishedAt?: number }

const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const PAIR_TTL = 10 * 60_000, CMD_TTL = 15 * 60_000, ONLINE_MS = 45_000;

export function validateArgs(action: Action, a: Record<string, unknown>): string | null {
  const s = (k: string, max = 2000) => typeof a[k] === 'string' && (a[k] as string).length > 0 && (a[k] as string).length <= max;
  switch (action) {
    case 'list': case 'stat': case 'read': case 'mkdir': case 'open_file': case 'delete': return s('path') ? null : 'path is required';
    case 'search': return s('path') && s('query', 200) ? null : 'path and query are required';
    case 'write': return s('path') && typeof a.content === 'string' && (a.content as string).length <= 2_000_000 ? null : 'path and content (max 2 MB) are required';
    case 'move': case 'copy': return s('from') && s('to') ? null : 'from and to are required';
    case 'open_url': case 'browse': { const u = String(a.url || ''); if (!/^https?:\/\//i.test(u) || u.length > 2000) return 'an http(s) url is required'; if (action === 'browse' && a.steps !== undefined && (!Array.isArray(a.steps) || a.steps.length > 30)) return 'steps must be a list of at most 30 steps'; return null; }
    case 'run': return s('command', 1000) ? null : 'command is required';
    case 'screenshot': case 'drive_look': case 'drive_stop': return null;
    case 'drive_start': return s('goal', 300) ? null : 'goal is required';
    case 'drive_act': return Array.isArray(a.commands) && a.commands.length > 0 && a.commands.length <= 6 ? null : '1 to 6 commands are required';
  }
}

export class CompanionHub {
  private devices: VersionedStore<Device>; private codes = new Map<string, { userId: string; at: number }>();
  private cmds = new Map<string, Command>(); private waiters = new Map<string, Array<() => void>>();
  constructor(kv: Kv, private now: () => number = Date.now) { this.devices = new VersionedStore<Device>(kv, 'companion'); }

  createPairCode(userId: string) {
    for (const [c, v] of this.codes) if (this.now() - v.at > PAIR_TTL || v.userId === userId) this.codes.delete(c);
    const code = Array.from(crypto.randomBytes(8)).map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    this.codes.set(code, { userId, at: this.now() }); return { code, expiresInSec: PAIR_TTL / 1000 };
  }
  /** Called by the companion. Returns the device token once; only its hash is stored. */
  async claim(code: string, info: { name?: unknown; platform?: unknown; roots?: unknown; capabilities?: unknown; version?: unknown }) {
    const c = this.codes.get(String(code || '').toUpperCase().trim()); if (!c || this.now() - c.at > PAIR_TTL) throw new Error('That pairing code is wrong or expired. Create a new one in Prime Agent.');
    this.codes.delete(String(code).toUpperCase().trim());
    const mine = (await this.list(c.userId)).filter((d) => !d.revoked); if (mine.length >= 5) throw new Error('This account already has 5 paired computers. Disconnect one first.');
    const token = crypto.randomBytes(32).toString('base64url'); const id = crypto.randomUUID();
    const roots = (Array.isArray(info.roots) ? info.roots : []).map((r) => String(r).slice(0, 400)).slice(0, 10);
    const d: Device = { id, userId: c.userId, name: String(info.name || 'My computer').replace(/[^\w .()-]/g, '').slice(0, 60) || 'My computer', platform: String(info.platform || 'unknown').slice(0, 40), roots, capabilities: (Array.isArray(info.capabilities) ? info.capabilities : []).map((x) => String(x).slice(0, 40)).slice(0, 20), tokenHash: hash(token), createdAt: this.now(), lastSeen: this.now(), revoked: false, version: String(info.version || '').slice(0, 20) };
    await this.devices.put(id, d, { by: c.userId, reason: 'paired' }); return { deviceId: id, token };
  }
  async auth(token: string): Promise<Device> {
    if (!token || token.length < 20) throw new Error('Missing device token.'); const h = hash(token);
    const d = (await this.devices.all()).map((x) => x.rec.value).find((x) => crypto.timingSafeEqual(Buffer.from(x.tokenHash), Buffer.from(h)));
    if (!d || d.revoked) throw new Error('This companion is not paired or was disconnected. Pair it again.'); return d;
  }
  async touch(d: Device, info?: { roots?: unknown; capabilities?: unknown }) { const n = { ...d, lastSeen: this.now(), ...(Array.isArray(info?.roots) ? { roots: (info!.roots as unknown[]).map(String).slice(0, 10) } : {}), ...(Array.isArray(info?.capabilities) ? { capabilities: (info!.capabilities as unknown[]).map(String).slice(0, 20) } : {}) }; if (this.now() - d.lastSeen > 20_000 || info) await this.devices.put(d.id, n, { by: 'companion', reason: 'seen' }); return n; }
  async list(userId: string) { return (await this.devices.all()).map((x) => x.rec.value).filter((d) => d.userId === userId); }
  async view(userId: string) { return (await this.list(userId)).filter((d) => !d.revoked).map(({ tokenHash, userId: _u, ...d }) => ({ ...d, online: this.now() - d.lastSeen < ONLINE_MS })); }
  async revoke(userId: string, deviceId: string) { const d = (await this.devices.get(deviceId))?.value; if (!d || d.userId !== userId) throw new Error('Not found.'); await this.devices.put(d.id, { ...d, revoked: true }, { by: userId, reason: 'disconnected' }); for (const c of this.cmds.values()) if (c.deviceId === d.id && (c.state === 'queued' || c.state === 'sent')) { c.state = 'expired'; c.error = 'device disconnected'; } this.wake(d.id); return true; }

  async enqueue(userId: string, deviceId: string, action: string, args: Record<string, unknown>, drive = false): Promise<Command> {
    if (!((drive ? DRIVE_ACTIONS : ACTIONS) as readonly string[]).includes(action)) throw new Error(`Unknown action. Allowed: ${ACTIONS.join(', ')}.`);
    const d = (await this.devices.get(deviceId))?.value; if (!d || d.userId !== userId || d.revoked) throw new Error('That computer is not paired to your account.');
    const bad = validateArgs(action as Action, args || {}); if (bad) throw new Error(bad);
    const mine = [...this.cmds.values()].filter((c) => c.userId === userId && (c.state === 'queued' || c.state === 'sent')); if (mine.length >= 20) throw new Error('20 commands are already waiting. Let them finish first.');
    const c: Command = { id: crypto.randomUUID(), userId, deviceId, action: action as Action, args: JSON.parse(JSON.stringify(args || {})), createdAt: this.now(), state: 'queued' };
    this.cmds.set(c.id, c); this.prune(); this.wake(deviceId); return c;
  }
  get(userId: string, id: string) { const c = this.cmds.get(id); if (!c || c.userId !== userId) throw new Error('Not found.'); this.expire(c); return c; }
  history(userId: string) { return [...this.cmds.values()].filter((c) => c.userId === userId).map((c) => (this.expire(c), c)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50); }
  /** Long poll for the companion: returns the next queued commands, waiting up to waitMs. */
  async next(d: Device, waitMs = 25_000): Promise<Command[]> {
    const take = () => { const out = [...this.cmds.values()].filter((c) => c.deviceId === d.id && c.state === 'queued').sort((a, b) => a.createdAt - b.createdAt).slice(0, 5); out.forEach((c) => { c.state = 'sent'; }); return out; };
    let got = take(); if (got.length || waitMs <= 0) return got;
    await new Promise<void>((res) => { const t = setTimeout(res, waitMs); const list = this.waiters.get(d.id) || []; list.push(() => { clearTimeout(t); res(); }); this.waiters.set(d.id, list); });
    got = take(); return got;
  }
  report(d: Device, id: string, r: { ok?: unknown; declined?: unknown; result?: unknown; error?: unknown }) {
    const c = this.cmds.get(String(id)); if (!c || c.deviceId !== d.id) throw new Error('Unknown command.'); if (c.state !== 'sent') throw new Error('That command is not waiting for a result.');
    const size = JSON.stringify(r.result ?? null).length; if (size > 3_000_000) { c.state = 'failed'; c.error = 'result too large'; return c; }
    c.state = r.declined ? 'declined' : r.ok ? 'done' : 'failed'; c.result = r.result; c.error = r.error ? String(r.error).slice(0, 1000) : r.declined ? 'You declined this on the computer.' : undefined; c.finishedAt = this.now(); return c;
  }
  private wake(deviceId: string) { const l = this.waiters.get(deviceId) || []; this.waiters.delete(deviceId); l.forEach((f) => f()); }
  private expire(c: Command) { if ((c.state === 'queued' || c.state === 'sent') && this.now() - c.createdAt > CMD_TTL) { c.state = 'expired'; c.error = 'the computer did not answer in 15 minutes'; } }
  private prune() { const cut = this.now() - 6 * 3_600_000; for (const [k, c] of this.cmds) if (c.createdAt < cut) this.cmds.delete(k); }
}

/** Rule-based planner used when no AI model answers: turns a plain instruction into companion steps. The plan is shown first; nothing runs until the user sends it. */
export function planWithoutModel(text: string, root: string) {
  const t = text.trim(); const url = t.match(/https?:\/\/\S+/)?.[0]; const p = (t.match(/["“]([^"”]+)["”]/)?.[1] || t.match(/(?:[A-Za-z]:\\|~?\/)[^\s"']+/)?.[0] || '').trim();
  if (url && /\b(open|visit|go to|show)\b/i.test(t)) return [{ action: 'open_url', args: { url }, why: 'open the website you named' }];
  if (/\b(delete|remove|trash)\b/i.test(t) && p) return [{ action: 'delete', args: { path: p }, why: 'move it to .prime-trash (recoverable)' }];
  if (/\b(read|show|open)\b/i.test(t) && p && /\.[a-z0-9]{1,6}$/i.test(p)) return [{ action: /\bopen\b/i.test(t) ? 'open_file' : 'read', args: { path: p }, why: 'the file you named' }];
  if (/\b(find|search)\b/i.test(t)) { const q = t.replace(/.*\b(?:find|search(?: for)?)\s+/i, '').replace(/\s+in\s+.*$/i, '').replace(/["“”]/g, '').trim().slice(0, 100); return [{ action: 'search', args: { path: p || root, query: q || 'pdf' }, why: 'search your allowed folder' }]; }
  if (/\b(screenshot|screen)\b/i.test(t)) return [{ action: 'screenshot', args: {}, why: 'capture your screen' }];
  return [{ action: 'list', args: { path: p || root }, why: 'start by looking at what is in the folder' }];
}
