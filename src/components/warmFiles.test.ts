import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CATEGORY_FILES, listCategoryFiles } from './categoryFiles';
import { warmBudget, warmOrder } from './warmFiles';

it('lists every file a category needs except those the first page already has', () => {
  const c = (fileName: string, name: string, imports: string[] = [], isEntry = false) => ({ type: 'chunk', fileName, name, imports, isEntry });
  const b: any = Object.fromEntries([c('assets/index.js', 'index', ['assets/react.js'], true), c('assets/react.js', 'react-runtime'), c('assets/Pro.js', 'ProTradingView', ['assets/react.js', 'assets/shared.js']),
    c('assets/Pine.js', 'PineMainChart', ['assets/shared.js']), c('assets/shared.js', 'shared'), c('assets/three.js', 'three')].map(x => [x.fileName, x]));
  const out = listCategoryFiles(b, x => (x.name === 'PineMainChart' ? ['assets/pine.css'] : []));
  expect(out.PRO_TRADING).toEqual(['/assets/Pro.js', '/assets/shared.js', '/assets/Pine.js', '/assets/pine.css']); expect(out.JOURNAL).toEqual([]);
});
it('names modules that exist, so a renamed screen is noticed here', () => {
  const app = readFileSync('src/App.tsx', 'utf8') + readFileSync('src/components/categoryIntent.ts', 'utf8');
  for (const n of Object.values(CATEGORY_FILES).flat()) expect(app, n).toMatch(new RegExp(`/${n}'\\)`));
});
it('starts with what somebody uses and holds back on weak or paid connections', () => {
  expect(warmOrder(['A', 'B', 'C', 'D'], { C: 3, B: 1 })).toEqual(['C', 'B', 'A', 'D']); expect(warmOrder(['A', 'B', 'C'], { C: 1 }, 2)).toEqual(['C', 'A']);
  expect(warmBudget({ saveData: true })).toBe(0); expect(warmBudget({ effectiveType: '3g' })).toBe(0); expect(warmBudget({ effectiveType: '4g', type: 'cellular' })).toBe(4); expect(warmBudget(undefined)).toBe(Infinity);
});
