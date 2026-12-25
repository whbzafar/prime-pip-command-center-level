import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { UPDATES, type UpdateEntry } from '../data/updates';
import { isAdminOnly } from './adminOnly';
import { byDay, dayLabel, markSeen, takeNotice, unseen, unseenNow, updatesFor } from './updateFeed';

const u = (id: string, date: string, audience?: 'owner'): UpdateEntry => ({ id, date, kind: 'new', title: id, detail: 'x', audience });
const list = [u('c', '2026-12-24'), u('b', '2026-12-24', 'owner'), u('a', '2026-12-20')];
beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }); });

describe("what's new", () => {
  it('shows owner-only updates to the owner alone', () => { expect(updatesFor(false, list).map(x => x.id)).toEqual(['c', 'a']); expect(updatesFor(true, list)).toHaveLength(3); });
  it('never lists an admin category for anybody else, marked or not', () => {
    const slip: UpdateEntry = { ...u('slip', '2026-12-25'), tab: 'PRIME_AGENT' };
    expect(updatesFor(false, [slip, ...list]).map(x => x.id)).toEqual(['c', 'a']); expect(updatesFor(true, [slip, ...list]).map(x => x.id)).toContain('slip');
    expect(updatesFor(false).filter(x => isAdminOnly(x.tab))).toEqual([]); for (const x of UPDATES) if (isAdminOnly(x.tab)) expect(x.audience).toBe('owner');
  });
  it('starts a first visit with the newest day only, then counts what was not read', () => {
    expect(unseen(list, null).map(x => x.id)).toEqual(['c', 'b']); expect(unseen(list, ['a', 'c']).map(x => x.id)).toEqual(['b']);
    markSeen(list); expect(unseenNow(list)).toEqual([]); expect(unseenNow([u('d', '2026-12-25'), ...list]).map(x => x.id)).toEqual(['d']);
  });
  it('gives the notice once per update, and keeps the badge until the list is opened', () => {
    expect(takeNotice(list)).toHaveLength(2); expect(takeNotice(list)).toHaveLength(0); expect(unseenNow(list)).toHaveLength(2);
    expect(takeNotice([u('d', '2026-12-25'), ...list]).map(x => x.id)).toEqual(['d']);
  });
  it('groups by day, newest first, with plain labels', () => {
    expect(byDay(list).map(g => [g.date, g.items.length])).toEqual([['2026-12-24', 2], ['2026-12-20', 1]]);
    const now = new Date(2026, 11, 24, 23); expect([dayLabel('2026-12-24', now), dayLabel('2026-12-23', now), dayLabel('2026-12-20', now), dayLabel('2025-12-20', now)]).toEqual(['Today', 'Yesterday', '20 December', '20 December 2025']);
  });
  it('keeps the real list valid: unique ids, real dates in order, and only categories that exist', () => {
    expect(new Set(UPDATES.map(x => x.id)).size).toBe(UPDATES.length);
    const dates = UPDATES.map(x => x.date); expect(dates).toEqual([...dates].sort().reverse()); for (const d of dates) expect(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10)).toBe(d);
    const header = readFileSync('src/components/Header.tsx', 'utf8');
    for (const x of UPDATES) { expect(x.title.length).toBeLessThan(60); expect(x.detail.length).toBeGreaterThan(20); if (x.tab) expect(header).toContain(`id: '${x.tab}' as MainNavTab`); }
  });
});
