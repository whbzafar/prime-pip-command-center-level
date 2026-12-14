import { describe, it, expect } from 'vitest';
import { decode, enabled, recipientId, update } from '../whatsappPreferences';
const a = { number: '910000000111', kind: 'member' as const },
  b = { ...a, number: '910000001111' },
  owner = { number: '910000002222', kind: 'owner' as const };
const people = [a, b, owner],
  initial = decode(null);
function set(p = initial, target = 'students', enabled = false) {
  return update(p, people, { target, enabled, revision: p.revision });
}
describe('WhatsApp delivery policy', () => {
  it('preserves the initial audience and distinguishes identical masked numbers', () => {
    const p = set(initial, recipientId(a.number));
    expect(people.map((x) => enabled(initial, x))).toEqual([true, true, true]);
    expect(people.map((x) => enabled(p, x))).toEqual([false, true, true]);
    expect(JSON.stringify(p)).not.toContain(a.number);
  });
  it('all off covers future students, allows one recipient and preserves owner preference', () => {
    const off = set(set(initial, recipientId(owner.number)));
    const future = { ...a, number: '910000004444' };
    expect(enabled(off, future)).toBe(false);
    const p = decode(JSON.stringify(set(off, recipientId(b.number), true)));
    expect(people.map((x) => enabled(p, x))).toEqual([false, true, false]);
    const on = set(p, 'students', true);
    expect([...people, future].map((x) => enabled(on, x))).toEqual([true, true, false, true]);
  });
  it('rejects stale updates and unknown targets', () => {
    expect(() => update(set(), people, { target: 'students', revision: 'initial', enabled: true })).toThrow(
      'Conflict',
    );
    expect(() => set(initial, 'other')).toThrow();
    expect(() =>
      update(initial, people, { target: 'students', revision: 'initial', enabled: 'false' }),
    ).toThrow();
  });
  it('does not interpret unavailable or invalid storage as enabled', () => {
    for (const value of [
      undefined,
      '{}',
      'invalid',
      '{"revision":"x","students":true,"overrides":{"test":1}}',
    ])
      expect(() => decode(value)).toThrow();
  });
});
