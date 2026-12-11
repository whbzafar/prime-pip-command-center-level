import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/** Minimal async key-value contract. Values are JSON-serialisable. */
export interface Kv {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<Array<{ key: string; value: any }>>;
}

export class MemKv implements Kv {
  private m = new Map<string, string>();
  async get<T>(k: string) { const v = this.m.get(k); return v === undefined ? undefined : (JSON.parse(v) as T); }
  async set(k: string, v: unknown) { this.m.set(k, JSON.stringify(v)); }
  async del(k: string) { this.m.delete(k); }
  async list(prefix: string) { return [...this.m.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, v]) => ({ key, value: JSON.parse(v) })); }
}

/**
 * Crash-safe file store: one JSON file per key (write to temp, fsync, rename). Lives on the app's persistent data
 * volume, needs no extra service or cost, and survives restarts and redeploys.
 */
export class FileKv implements Kv {
  constructor(private dir: string) { fs.mkdirSync(dir, { recursive: true }); }
  private file(key: string) { return path.join(this.dir, crypto.createHash('sha1').update(key).digest('hex') + '.json'); }
  async get<T>(key: string) {
    try { const r = JSON.parse(fs.readFileSync(this.file(key), 'utf8')); return r.k === key ? (r.v as T) : undefined; } catch { return undefined; }
  }
  async set(key: string, value: unknown) {
    const f = this.file(key), tmp = `${f}.${process.pid}.${Date.now()}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify({ k: key, v: value })); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, f);
  }
  async del(key: string) { try { fs.unlinkSync(this.file(key)); } catch { /* already gone */ } }
  async list(prefix: string) {
    const out: Array<{ key: string; value: any }> = [];
    for (const n of fs.readdirSync(this.dir)) {
      if (!n.endsWith('.json')) continue;
      try { const r = JSON.parse(fs.readFileSync(path.join(this.dir, n), 'utf8')); if (typeof r.k === 'string' && r.k.startsWith(prefix)) out.push({ key: r.k, value: r.v }); } catch { /* skip a torn/corrupt file */ }
    }
    return out;
  }
}

/** Version control for any record: head + append-only history with provenance, rollback creates a new version. */
export interface VersionMeta { by: string; reason: string; source?: string }
export interface Versioned<T> { version: number; value: T; at: number; meta: VersionMeta }

export class VersionedStore<T> {
  constructor(private kv: Kv, private ns: string) {}
  private head(id: string) { return `${this.ns}/head/${id}`; }
  private ver(id: string, v: number) { return `${this.ns}/ver/${id}/${String(v).padStart(6, '0')}`; }
  async get(id: string): Promise<Versioned<T> | undefined> { return this.kv.get<Versioned<T>>(this.head(id)); }
  async put(id: string, value: T, meta: VersionMeta): Promise<Versioned<T>> {
    const cur = await this.get(id);
    const rec: Versioned<T> = { version: (cur?.version ?? 0) + 1, value: JSON.parse(JSON.stringify(value)), at: Date.now(), meta };
    await this.kv.set(this.ver(id, rec.version), rec); // history first, then head: a crash between the two loses nothing
    await this.kv.set(this.head(id), rec);
    return rec;
  }
  async history(id: string): Promise<Array<Omit<Versioned<T>, 'value'>>> {
    return (await this.kv.list(`${this.ns}/ver/${id}/`)).map((x) => x.value as Versioned<T>).sort((a, b) => a.version - b.version).map(({ value, ...rest }) => rest);
  }
  async rollback(id: string, toVersion: number, by: string): Promise<Versioned<T>> {
    const old = await this.kv.get<Versioned<T>>(this.ver(id, toVersion)); if (!old) throw new Error(`No version ${toVersion}`);
    return this.put(id, old.value, { by, reason: `rollback to v${toVersion}` });
  }
  async all(): Promise<Array<{ id: string; rec: Versioned<T> }>> {
    const p = `${this.ns}/head/`; return (await this.kv.list(p)).map((x) => ({ id: x.key.slice(p.length), rec: x.value as Versioned<T> }));
  }
  async remove(id: string) { await this.kv.del(this.head(id)); }
}
