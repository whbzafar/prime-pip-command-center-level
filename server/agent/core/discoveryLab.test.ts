import { it, expect } from 'vitest';
import { profiles, experiment } from './discoveryLab';
it('generates 100 distinct subject and method combinations with measurable tests', () => {
  expect(profiles).toHaveLength(100);
  const plans = profiles.map((p) => experiment('Reduce wasted time', p.id));
  expect(new Set(plans.map((p) => p.hypothesis)).size).toBe(100);
  for (const p of plans) expect(p.steps[0]).toContain(p.metric);
  expect(() => experiment('demo', 100)).toThrow();
  expect(() => experiment('', 1)).toThrow();
});
