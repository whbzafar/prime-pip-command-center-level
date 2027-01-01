import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PROVIDERS } from './providers.js';

/**
 * FREE MODEL KEYS the owner adds on the Prime page, kept encrypted (AES-256-GCM) on the server. They can be added and removed, never read back:
 * no route returns a key, and nothing logs one. A key added here is used instead of one in the server settings.
 */
interface Saved { [provider: string]: { key: string; at: number } }
export interface Mirror { get(name: string): Promise<string | null>; set(name: string, value: string): Promise<void> }
const NAME = 'model_keys';

export class ModelKeys {
  private saved: Saved = {}; private readonly file: string; private readonly sealKey: Buffer; private readonly portable: boolean;
  /** `mirror` keeps a second encrypted copy outside the server's disk, so a new server still has the keys. */
  constructor(dir: string, private readonly env: Record<string, string | undefined> = process.env, private readonly mirror?: Mirror) {
    this.file = path.join(dir, 'model-keys.enc'); const secret = env.PRIMEPIP_MEMORY_KEY || env.PRIMEPIPFX_SESSION_SECRET || ''; this.portable = secret.length >= 16;
    this.sealKey = crypto.createHash('sha256').update(`ppfx-model-keys-v1:${this.portable ? secret : this.localSecret(dir)}`).digest();
    try { this.saved = this.unseal(fs.readFileSync(this.file, 'utf8')); } catch { /* nothing saved yet, or sealed with another secret */ }
  }
  private localSecret(dir: string) { const f = path.join(dir, '.model-keys-secret'); try { const s = fs.readFileSync(f, 'utf8'); if (s.length >= 32) return s; } catch { /* created below */ } const s = crypto.randomBytes(32).toString('hex'); try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, s, { mode: 0o600 }); } catch { /* read-only disk: keys last until restart */ } return s; }
  private seal(v: Saved) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', this.sealKey, iv); const b = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64'); }
  private unseal(t: string): Saved { const b = Buffer.from(t, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', this.sealKey, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); }
  /** Bring keys back from the second copy when this disk has none. */
  async restore() { if (Object.keys(this.saved).length || !this.mirror || !this.portable) return; try { const t = await this.mirror.get(NAME); if (t) { this.saved = this.unseal(t); this.write(); } } catch { /* keep going without */ } }
  private write() { const t = this.seal(this.saved); try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(`${this.file}.tmp`, t, { mode: 0o600 }); fs.renameSync(`${this.file}.tmp`, this.file); return t; } catch { throw new Error('The key could not be saved on the server.'); } }
  private async save() { const t = this.write(); if (this.mirror && this.portable) await this.mirror.set(NAME, t).catch(() => undefined); }
  async set(provider: string, key: string) { this.saved = { ...this.saved, [provider]: { key, at: Date.now() } }; await this.save(); }
  async remove(provider: string) { const { [provider]: _gone, ...rest } = this.saved; this.saved = rest; await this.save(); }
  /** Server settings plus the keys added on the page. */
  settings = (): Record<string, string | undefined> => { const out = { ...this.env }; for (const p of PROVIDERS) { const k = this.saved[p.id]?.key; if (k && p.keyEnv) out[p.keyEnv] = k; } return out; };
  /** Where a provider's key comes from, without the key. */
  /** For the server alone: a key saved on the page for a service that is no language model. */
  own(provider: string): string | undefined { return this.saved[provider]?.key; }
  source(provider: string): 'page' | 'server' | null { if (this.saved[provider]) return 'page'; const p = PROVIDERS.find((x) => x.id === provider); return p?.keyEnv && this.env[p.keyEnv] ? 'server' : null; }
}
/** Shape check only, so a wrong paste is caught before it is sent anywhere. */
export function keyProblem(provider: string, key: string): string | null {
  if (!/^[\x21-\x7e]{16,300}$/.test(key)) return 'That does not look like a complete key. Copy it again and paste it without spaces.';
  if (provider === 'groq' && !key.startsWith('gsk_')) return 'Groq keys start with gsk_. Copy the key from console.groq.com/keys.';
  if (provider === 'openrouter' && !key.startsWith('sk-or-')) return 'OpenRouter keys start with sk-or-. Copy the key from openrouter.ai/keys.';
  return null;
}
