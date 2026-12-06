import { describe, it, expect } from 'vitest';
import { BASIC_TABS, isTabInMode } from './appMode';

describe('app mode', () => {
  it('basic shows exactly the 15 core tabs (plus admin/accounts access)', () => {
    expect(BASIC_TABS).toHaveLength(15);
    expect(isTabInMode('JOURNAL', 'basic')).toBe(true);
    expect(isTabInMode('MOTIVATION', 'basic')).toBe(false);
    expect(isTabInMode('WALLET', 'basic')).toBe(false);
    expect(isTabInMode('ADMIN', 'basic')).toBe(true);
    expect(isTabInMode('COMMUNITY', 'basic')).toBe(true);
  });
  it('pro shows everything', () => { expect(isTabInMode('MOTIVATION', 'pro')).toBe(true); });
});
