import { expect, it } from 'vitest';
import { nameFreeze, watchFreezes, type Freeze } from './freezeWatch.js';

it('names the function that froze the server, and lets the server go on', async () => {
  const seen: Freeze[] = []; const stop = watchFreezes((f) => seen.push(f), 400); await new Promise((r) => setTimeout(r, 700)); expect(seen).toEqual([]);
  function parseHugePriceFile() { const end = Date.now() + 1500; let x = 0; while (Date.now() < end) x += Math.sqrt(x + 1); return x; } function refreshGoldArchive() { return parseHugePriceFile(); }
  refreshGoldArchive(); for (let i = 0; i < 40 && !seen.length; i++) await new Promise((r) => setTimeout(r, 50)); stop();
  expect(seen).toHaveLength(1); expect(seen[0].ms).toBeGreaterThan(1200); expect(seen[0].where.slice(0, 2)).toEqual(['parseHugePriceFile', 'refreshGoldArchive']);
}, 15_000);
it('leaves out names that say nothing', () => { expect(nameFreeze(['parse', 'Object.walk', 'walk', 'processTicksAndRejections', 'runMicrotasks', 'searchPage', 'listOnTimeout'])).toEqual(['parse', 'walk', 'searchPage']); expect(nameFreeze(['next'])).toEqual(['next']); });
