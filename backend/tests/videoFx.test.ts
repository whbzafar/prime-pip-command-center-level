import { describe, expect, it } from 'vitest';
import { DEFAULT_EDIT, GRADES, pickSkills } from '../../src/utils/videoFx';

describe('video skills', () => {
  it('always picks eight different skills plus grade, grain and vignette', () => {
    for (let take = 0; take < 24; take++) { const p = pickSkills(take, DEFAULT_EDIT); expect(new Set(p.skills).size).toBe(8); expect(p.labels).toContain('Film grain'); expect(p.labels).toContain('Vignette'); expect(GRADES).toContain(p.grade); }
  });
  it('varies the mix between takes', () => {
    const mixes = new Set(Array.from({ length: 8 }, (_, t) => pickSkills(t, DEFAULT_EDIT).skills.slice().sort().join(',')));
    expect(mixes.size).toBeGreaterThan(2);
  });
  it('honours the Edit Suite choices', () => {
    const p = pickSkills(3, { ...DEFAULT_EDIT, grade: 2, skills: ['punch', 'bloom'], grain: false, vignette: false });
    expect(p.grade).toBe(GRADES[2]); expect(p.skills).toEqual(['punch', 'bloom']); expect(p.labels).not.toContain('Film grain'); expect(p.labels).not.toContain('Vignette');
  });
});
