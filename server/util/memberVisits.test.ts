import { describe, expect, it } from 'vitest';
import { visitBook } from '../memberVisits';

const MIN = 60_000; const ann = { id: 'a', username: 'ann', name: 'Ann' }, bob = { id: 'b', username: 'bob' };
function book(start: unknown = null) { let saved: any = start, writes = 0, t = Date.parse('2026-12-27T10:00:00Z'); const file = { read: () => saved, write: (v: unknown) => { saved = JSON.parse(JSON.stringify(v)); writes++; } }; return { b: visitBook(file, () => t), again: () => visitBook(file, () => t), go: (min: number) => { t += min * MIN; }, get writes() { return writes; }, get saved() { return saved; } }; }

describe('who opened the terminal', () => {
  it('writes one line per visit, however often the page asks', () => {
    const x = book(); x.b.opened(ann, '1.2.3.4', 'Chrome'); x.go(5); x.b.opened(ann); x.go(20); x.b.opened(ann); expect(x.b.list()).toHaveLength(1); expect(x.b.list()[0]).toMatchObject({ username: 'ann', kind: 'open', at: '2026-12-27T10:00:00.000Z', last: '2026-12-27T10:25:00.000Z' });
    x.go(31); x.b.opened(ann); x.b.opened(bob); expect(x.b.list().map((v) => v.username)).toEqual(['bob', 'ann', 'ann']); expect(x.b.list()[0].name).toBe('bob');
  });
  it('a sign-in with the password is not listed a second time as a visit', () => {
    const x = book(); x.b.opened(ann); x.go(300); x.b.signedIn('a'); x.go(1); x.b.opened(ann); expect(x.b.list()).toHaveLength(1); expect(x.b.list()[0].last).toBe('2026-12-27T10:00:00.000Z'); expect(x.b.lastSeen('a')).toBe(Date.parse('2026-12-27T15:01:00Z')); expect(x.b.lastSeen('nobody')).toBe(0);
  });
  it('survives a restart and a damaged file', () => {
    const x = book(); x.b.opened(ann); x.go(10); expect(x.again().lastSeen('a')).toBe(Date.parse('2026-12-27T10:00:00Z')); const after = x.again(); after.opened(ann); expect(after.list()).toHaveLength(1);
    const y = book([{ userId: 'a', at: 'nonsense', last: 'x' }, null, 5]); y.b.opened(ann); expect(y.b.list()).toHaveLength(1); expect(book('text').b.list()).toEqual([]);
  });
  it('writes rarely, and keeps nothing but the visit', () => {
    const x = book(); for (let i = 0; i < 25; i++) { x.b.opened(ann); x.go(1); } expect(x.writes).toBeLessThan(6); expect(Object.keys(x.saved[0]).sort()).toEqual(['at', 'device', 'ip', 'kind', 'last', 'name', 'userId', 'username']);
  });
});
