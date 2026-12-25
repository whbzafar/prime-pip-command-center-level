import { UPDATES, type UpdateEntry } from '../data/updates';
import { isAdminOnly } from './adminOnly';

const KEY = 'ppfx_updates_seen_v1', TOLD = 'ppfx_updates_told_v1';
const read = (k: string): string[] | null => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : null; } catch { return null; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: the badge simply comes back next time */ } };

/** An update about an admin category is never listed for anybody else, even when its author forgot to mark it. */
export const updatesFor = (owner: boolean, all: UpdateEntry[] = UPDATES) => all.filter(u => owner || (u.audience !== 'owner' && !isAdminOnly(u.tab)));
/** Not read yet. On the first ever visit only the newest day counts, so nobody starts with a wall of old news. */
export function unseen(list: UpdateEntry[], seen: string[] | null): UpdateEntry[] {
  if (!seen) return list.filter(u => u.date === list[0]?.date);
  const s = new Set(seen); return list.filter(u => !s.has(u.id));
}
export const unseenNow = (list: UpdateEntry[]) => unseen(list, read(KEY));
export const markSeen = (list: UpdateEntry[]) => write(KEY, [...new Set([...(read(KEY) ?? []), ...list.map(u => u.id)])]);
/** Updates to announce once with the short notice; the badge stays until the list is opened. */
export function takeNotice(list: UpdateEntry[]): UpdateEntry[] {
  const told = new Set(read(TOLD) ?? []); const now = unseenNow(list).filter(u => !told.has(u.id));
  if (now.length) write(TOLD, [...told, ...now.map(u => u.id)]);
  return now;
}
export function byDay(list: UpdateEntry[]): Array<{ date: string; items: UpdateEntry[] }> {
  const out: Array<{ date: string; items: UpdateEntry[] }> = [];
  for (const u of list) { const g = out.find(x => x.date === u.date); if (g) g.items.push(u); else out.push({ date: u.date, items: [u] }); }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
export function dayLabel(date: string, now = new Date()): string {
  const d = new Date(`${date}T00:00:00`); const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - d.getTime()) / 86_400_000);
  if (days === 0) return 'Today'; if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}
