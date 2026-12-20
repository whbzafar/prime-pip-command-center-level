import { describe, it, expect } from 'vitest';
import { dedupeBeats } from './sectionDirector';

describe('dedupeBeats', () => {
  it('shows each function once, keeping the first, ignoring case and punctuation', () => {
    const b = [{ label: 'Risk Calculator' }, { label: 'risk  calculator!' }, { label: 'Lot Size' }, { label: 'LOT SIZE' }, { label: 'Pip value' }];
    expect(dedupeBeats(b).map((x) => x.label)).toEqual(['Risk Calculator', 'Lot Size', 'Pip value']);
  });
});
