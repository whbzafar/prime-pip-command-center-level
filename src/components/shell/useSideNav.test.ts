import { describe, expect, it } from 'vitest';
import { sideFor } from './useSideNav';

describe('category panel', () => {
  it('stays off on every page and every width once somebody switched it off', () => {
    for (const w of [800, 1100, 1440, 2560]) for (const tab of ['DASHBOARD', 'PRO_TRADING', 'ADMIN']) expect(sideFor(tab, w, 'off')).toBe('off');
  });
  it('shows names on a computer, icons on charts and narrow screens, and respects a choice', () => {
    expect(sideFor('ADMIN', 1440, null)).toBe('full');
    expect(sideFor('PRO_TRADING', 1440, null)).toBe('rail');
    expect(sideFor('PRO_TRADING', 1440, 'full')).toBe('full');
    expect(sideFor('DASHBOARD', 1440, 'rail')).toBe('rail');
    expect(sideFor('DASHBOARD', 800, 'full')).toBe('rail');
  });
});
