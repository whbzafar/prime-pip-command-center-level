import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * MEMORY VAULT — private storage for Memory Studio.
 *  - Every file is encrypted at rest with AES-256-GCM. The key for each person is derived (HKDF) from a server master key and their id;
 *    the file name, memory id and person are bound into the authentication tag, so a file cannot be swapped between memories or people.
 *  - Honest limit: the server holds the master key (PRIMEPIP_MEMORY_KEY, or a generated key file on the data volume). This is protection at rest,
 *    not end-to-end encryption: people with server and key access could read memories. Lose the key and the memories cannot be opened.
 *  - Drafts expire: a memory stays a draft until the person approves it, and an unapproved draft is removed after a set time (default 24 h).
 *  - Delete one memory or all of them at any time. Nothing here is used to train any model, and nothing is sent anywhere by this module.
 */
const MAGIC = Buffer.from('PPMV1');
const safeName = (n: string) => { if (!/^[A-Za-z0-9._-]{1,80}$/.test(n) || n.includes('..')) throw new Error('Invalid file name.'); return n; };
const safeId = (n: string) => { if (!/^[0-9a-f-]{36}$/.test(n)) throw new Error('Not found.'); return n; };

export interface VaultOptions { masterKey?: Buffer; draftTtlMs?: number; now?: () => number; maxUserBytes?: number }
export class MemoryVault {
  private master: Buffer; private ttl: number; private now: () => number; private maxUser: number;
  constructor(private dir: string, o: VaultOptions = {}) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); this.ttl = o.draftTtlMs ?? 24 * 3600_000; this.now = o.now ?? Date.now; this.maxUser = o.maxUserBytes ?? 300 * 1024 * 1024;
    this.master = o.masterKey ?? this.loadMaster();
  }
  private loadMaster(): Buffer {
    const env = process.env.PRIMEPIP_MEMORY_KEY; if (env && env.length >= 16) return crypto.createHash('sha256').update(env).digest();
    const f = path.join(this.dir, '.master'); try { const b = fs.readFileSync(f); if (b.length === 32) return b; } catch { /* create below */ }
    const k = crypto.randomBytes(32); fs.writeFileSync(f, k, { mode: 0o600 }); return k;
  }
  private key(user: string): Buffer { return Buffer.from(crypto.hkdfSync('sha256', this.master, Buffer.from(user), Buffer.from('pp-memory-vault-v1'), 32)); }
  private userDir(user: string) { return path.join(this.dir, crypto.createHash('sha256').update(user).digest('hex').slice(0, 24)); }
  private memDir(user: string, id: string) { return path.join(this.userDir(user), safeId(id)); }
  private seal(user: string, id: string, name: string, data: Buffer): Buffer {
    const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', this.key(user), iv); c.setAAD(Buffer.from(`${user}/${id}/${name}`)); const ct = Buffer.concat([c.update(data), c.final()]); return Buffer.concat([MAGIC, iv, c.getAuthTag(), ct]);
  }
  private open(user: string, id: string, name: string, blob: Buffer): Buffer {
    if (blob.length < MAGIC.length + 28 || !blob.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('The stored file is damaged.');
    const iv = blob.subarray(5, 17), tag = blob.subarray(17, 33), ct = blob.subarray(33); const d = crypto.createDecipheriv('aes-256-gcm', this.key(user), iv); d.setAAD(Buffer.from(`${user}/${id}/${name}`)); d.setAuthTag(tag);
    try { return Buffer.concat([d.update(ct), d.final()]); } catch { throw new Error('The stored file failed its integrity check.'); }
  }
  usedBytes(user: string): number { let n = 0; const walk = (p: string) => { for (const e of fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }) : []) { const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else n += fs.statSync(f).size; } }; walk(this.userDir(user)); return n; }

  /** Creates an empty draft memory and returns its id. */
  create(user: string): string {
    this.sweep(); const id = crypto.randomUUID(); const d = this.memDir(user, id); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(d, '.draft'), ''); return id;
  }
  exists(user: string, id: string): boolean { try { return fs.existsSync(this.memDir(user, id)); } catch { return false; } }
  isDraft(user: string, id: string): boolean { return fs.existsSync(path.join(this.memDir(user, id), '.draft')); }
  /** Keeps the memory for good (no expiry). */
  keep(user: string, id: string) { try { fs.unlinkSync(path.join(this.memDir(user, id), '.draft')); } catch { /* already kept */ } }
  touch(user: string, id: string) { const m = path.join(this.memDir(user, id), '.draft'); if (fs.existsSync(m)) { const t = new Date(this.now()); fs.utimesSync(m, t, t); } }

  put(user: string, id: string, name: string, data: Buffer) {
    safeName(name); const d = this.memDir(user, id); if (!fs.existsSync(d)) throw new Error('Not found.');
    const old = fs.existsSync(path.join(d, name + '.enc')) ? fs.statSync(path.join(d, name + '.enc')).size : 0; if (this.usedBytes(user) - old + data.length > this.maxUser) throw new Error('Your memory storage is full. Delete a memory first.');
    const f = path.join(d, name + '.enc'), tmp = f + '.tmp'; fs.writeFileSync(tmp, this.seal(user, id, name, data), { mode: 0o600 }); fs.renameSync(tmp, f); this.touch(user, id);
  }
  get(user: string, id: string, name: string): Buffer | null {
    safeName(name); const f = path.join(this.memDir(user, id), name + '.enc'); if (!fs.existsSync(f)) return null; return this.open(user, id, name, fs.readFileSync(f));
  }
  has(user: string, id: string, name: string) { safeName(name); return fs.existsSync(path.join(this.memDir(user, id), name + '.enc')); }
  del(user: string, id: string, name: string) { safeName(name); try { fs.unlinkSync(path.join(this.memDir(user, id), name + '.enc')); } catch { /* gone */ } }
  names(user: string, id: string): string[] { const d = this.memDir(user, id); return fs.existsSync(d) ? fs.readdirSync(d).filter((n) => n.endsWith('.enc')).map((n) => n.slice(0, -4)) : []; }
  putJson(user: string, id: string, name: string, v: unknown) { this.put(user, id, name, Buffer.from(JSON.stringify(v), 'utf8')); }
  getJson<T>(user: string, id: string, name: string): T | null { const b = this.get(user, id, name); return b ? (JSON.parse(b.toString('utf8')) as T) : null; }

  list(user: string): Array<{ id: string; draft: boolean; updatedAt: number }> {
    this.sweep(); const u = this.userDir(user); if (!fs.existsSync(u)) return [];
    return fs.readdirSync(u).filter((n) => /^[0-9a-f-]{36}$/.test(n)).map((id) => { const d = path.join(u, id); const m = path.join(d, '.draft'); const draft = fs.existsSync(m); return { id, draft, updatedAt: Math.round(fs.statSync(draft ? m : d).mtimeMs) }; }).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  /** Removes one memory. Returns true if it existed. */
  remove(user: string, id: string): boolean { const d = this.memDir(user, id); if (!fs.existsSync(d)) return false; this.wipe(d); return true; }
  /** Removes every memory of one person. Returns how many were removed. */
  removeAll(user: string): number { const u = this.userDir(user); if (!fs.existsSync(u)) return 0; const n = fs.readdirSync(u).filter((x) => /^[0-9a-f-]{36}$/.test(x)).length; this.wipe(u); return n; }
  private wipe(p: string) { fs.rmSync(p, { recursive: true, force: true }); }
  /** Deletes unapproved drafts that have not been touched for the draft lifetime. */
  sweep(): number {
    let n = 0; const cut = this.now() - this.ttl;
    for (const u of fs.existsSync(this.dir) ? fs.readdirSync(this.dir) : []) {
      const ud = path.join(this.dir, u); if (u.startsWith('.') || !fs.statSync(ud).isDirectory()) continue;
      for (const id of fs.readdirSync(ud)) { const d = path.join(ud, id); const m = path.join(d, '.draft'); try { if (fs.existsSync(m) && fs.statSync(m).mtimeMs < cut) { this.wipe(d); n++; } } catch { /* raced with another request */ } }
    }
    return n;
  }
}
