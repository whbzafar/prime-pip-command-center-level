import { describe, it, expect } from 'vitest';
import { withCustom, decode, enabled, recipientId, update } from '../whatsappPreferences';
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

it('manages opted-in custom recipients independently without duplicate delivery',()=>{
 const number='447700900001',id=recipientId(number);
 const add={revision:initial.revision,target:'add',enabled:true,number:'+44 7700 900001'};
 const p=update(initial,people,add);
 const recipient=withCustom(people,p).at(-1)!;
 expect(enabled(p,recipient)).toBe(true);
 expect(()=>update(p,people,{...add,revision:p.revision})).toThrow();
 expect(withCustom([...people,{...a,number}],p)).toHaveLength(4);
 const muted=set(set(p,id,false),'students',true);
 expect(enabled(muted,recipient)).toBe(false);
 const removed=update(muted,people,{target:'remove',id,enabled:false,revision:muted.revision});
 expect(withCustom(people,removed)).toEqual(people);
});
