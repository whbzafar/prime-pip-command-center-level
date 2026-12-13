import { it, expect } from 'vitest';
import { motionObj } from './PrimeMotion';
it('exports five finite, correctly indexed OBJ surfaces', () => {
  for (let i = 0; i < 5; i++) {
    const lines = motionObj(i).trim().split('\n');
    const count = lines.filter((l) => l.startsWith('v ')).length;
    expect(count).toBeGreaterThan(0);
    expect(lines.join('')).not.toMatch(/NaN|Infinity/);
    expect(lines.at(-1)).toBe('f ' + (count - 2) + ' ' + (count - 1) + ' ' + count);
  }
});
