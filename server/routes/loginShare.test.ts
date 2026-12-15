import { it, expect, vi, afterEach } from 'vitest';
import { LoginShares } from '../loginShare.js';

afterEach(() => { vi.useRealTimers(); });
const position = () => ({lat: 15, lon: 5, at: Date.now(), accuracy: 12});
it('binds a fix to one session and stops permanently on request', () => {
  const shares = new LoginShares();
  const id = shares.start('one')!;
  expect(shares.current(id)).toBeUndefined();
  expect(shares.update('two', id, position())).toBe(false);
  expect(shares.update('one', id, position())).toBe(true);
  expect(shares.current(id)?.accuracy).toBe(12);
  expect(shares.update('two', id, {stop:true})).toBe(false);
  expect(shares.update('one', id, {stop:true})).toBe(true);
  expect(shares.update('one', id, position())).toBe(false);
  expect(shares.current(id)).toBeUndefined();
});
it('hides stale fixes and expires a grant after five minutes', () => {
  vi.useFakeTimers();
  const shares = new LoginShares();
  const id = shares.start('one')!;
  shares.update('one',id,position());
  vi.advanceTimersByTime(31000);
  expect(shares.current(id)).toBeUndefined();
  expect(shares.update('one',id,position())).toBe(true);
  vi.advanceTimersByTime(269000);
  expect(shares.update('one',id,position())).toBe(false);
  shares.prune();
  expect(shares.current(id)).toBeUndefined();
});
it('rejects invalid, stale and future coordinates', () => {
  const shares = new LoginShares();
  const id = shares.start('one')!;
  for (const patch of [{lat:null},{lon:181},{accuracy:0},{accuracy:Infinity},{at:Date.now()-40000},{at:Date.now()+60000}])
    expect(shares.update('one',id,{...position(), ...patch})).toBe(false);
});
