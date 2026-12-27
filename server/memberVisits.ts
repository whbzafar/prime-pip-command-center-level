/**
 * WHO OPENED THE TERMINAL
 * Members stay signed in for months, so most days nobody types a password and the login list would stay empty although people are
 * there. When a signed-in member opens the terminal it is noted here: one line per visit, with the time and the device.
 *
 * Kept in an encrypted file of its own on this server's disk. It never touches an account, a password or a session, and it makes
 * no request to the cloud store. Without a permanent disk it lasts until the server restarts.
 */
import { ownFile } from './durableStore.js';

export interface Visit { at: string; last: string; userId: string; username: string; name: string; kind: 'open'; ip: string; device: string }
type Person = { id: string; username: string; name?: string };

const PAUSE = 30 * 60_000, KEEP = 2000, WRITE_EVERY = 5 * 60_000;

export function visitBook(file: { read(): unknown; write(v: unknown): void }, now: () => number = Date.now) {
  let rows: Visit[] | undefined, written = 0; const seen = new Map<string, number>();
  const all = (): Visit[] => {
    if (!rows) {
      const saved = file.read(); rows = Array.isArray(saved) ? saved.filter((v) => v?.userId && Number.isFinite(Date.parse(v.at)) && Number.isFinite(Date.parse(v.last))) : [];
      for (const v of rows) seen.set(v.userId, Math.max(seen.get(v.userId) ?? 0, Date.parse(v.last)));
    }
    return rows;
  };
  const save = () => { written = now(); file.write(all()); };
  return {
    /** The member typed the password: that has its own line in the login list, so opening the page right after it is not a second one. */
    signedIn(userId: string) { all(); seen.set(userId, now()); },
    /** A signed-in member's page asked who it belongs to. A new line begins after half an hour without a sign of the member. */
    opened(u: Person, ip = '', device = '') {
      const list = all(), t = now(), before = seen.get(u.id) ?? 0, at = new Date(t).toISOString(); seen.set(u.id, t);
      const mine = list.find((v) => v.userId === u.id);
      if (t - before > PAUSE) { list.unshift({ at, last: at, userId: u.id, username: u.username, name: u.name || u.username, kind: 'open', ip: ip.slice(0, 60), device: device.slice(0, 160) }); if (list.length > KEEP) list.length = KEEP; save(); }
      else if (mine && before - Date.parse(mine.last) <= PAUSE) { mine.last = at; if (t - written > WRITE_EVERY) save(); }
    },
    list: (limit = 300): Visit[] => all().slice(0, limit),
    lastSeen: (userId: string): number => { all(); return seen.get(userId) ?? 0; },
  };
}

export const visits = visitBook(ownFile('visits'));
