import { afterEach, expect, it, vi } from 'vitest';
import { categoryIntent, warmNextCategories } from './categoryIntent';
const calls = vi.hoisted(() => [] as string[]);
vi.mock('./MainDashboard', () => { calls.push('dashboard'); return {}; });
vi.mock('./TradeJournal', () => { calls.push('journal'); return {}; });
vi.mock('./PerformanceLab', () => { calls.push('performance'); return {}; });
vi.mock('./pine/pineLibrary', () => ({loadLibrary: () => calls.push('library')}));
vi.mock('./pine/PineMainChart', () => ({}));
vi.mock('./ProTradingView', () => ({}));

afterEach(() => { vi.unstubAllGlobals(); calls.length = 0; });

it('prioritizes frequent screens, limits imports and cancels pending idle work',async()=>{
  const queue: Array<()=>Promise<void>> = [];
  vi.stubGlobal('window',{ requestIdleCallback:(run:()=>Promise<void>)=>queue.push(run),cancelIdleCallback:vi.fn() });
  vi.stubGlobal('document',{hidden:false});
  vi.stubGlobal('navigator',{connection:{}});
  const visits = ['JOURNAL','DASHBOARD','PERFORMANCE','JOURNAL','PERFORMANCE','DASHBOARD','DASHBOARD'];
  const cancel = warmNextCategories(visits);
  cancel?.();
  await queue.shift()!();
  expect(calls).toEqual([]);
  warmNextCategories(visits);
  await queue.shift()!();
  await queue.shift()!();
  expect(calls).toEqual(['dashboard','journal']);
  expect(queue).toHaveLength(0);
});

it('never requests the private library on speculative premium navigation',async()=>{
  vi.stubGlobal('navigator',{connection:{}});
  categoryIntent('PRO_TRADING').onPointerDown();
  await vi.dynamicImportSettled();
  expect(calls).toEqual([]);
});
