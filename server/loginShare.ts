import { createHash, randomUUID } from 'node:crypto';

type Fix = { lat: number; lon: number; accuracy: number; at: number };
type Share = { session: string; expires: number; fix?: Fix };
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

// One process, one short-lived share per login. Never persist device coordinates.
export class LoginShares {
  private entries = new Map<string, Share>();
  start(token: string) {
    const id = randomUUID();
    this.prune();
    if (!token || this.entries.size >= 5000) return;
    this.entries.set(id, { session: digest(token), expires: Date.now() + 300000 });
    return id;
  }
  update(token: string, id: string, body: any) {
    const entry = this.entries.get(id);
    const now = Date.now();
    if (!entry || entry.expires <= now || entry.session !== digest(token)) return false;
    if (body.stop === true) return this.entries.delete(id);
    const {lat, lon, accuracy, at} = body;
    if (![lat, lon, accuracy, at].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 ||
        accuracy <= 0 || accuracy > 25000 || at < now-30000 || at > now+5000 ||
        (entry.fix && at <= entry.fix.at)) return false;
    entry.fix = {lat, lon, accuracy, at};
    return true;
  }
  current(id: string) {
    const entry = this.entries.get(id);
    if (entry && entry.expires > Date.now() && entry.fix && entry.fix.at > Date.now()-30000)
      return { ...entry.fix, expires: Math.min(entry.expires, entry.fix.at+30000) };
  }
  prune() {
    for (const [id, e] of this.entries) if (e.expires <= Date.now()) this.entries.delete(id);
  }
}
export const shares = new LoginShares();
setInterval(() => shares.prune(), 10000).unref();
