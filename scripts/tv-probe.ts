import { tvDailyBars } from './tvHistory.js';
for (const s of ['TVC:CH10Y','TVC:CH02Y','TVC:NZ10Y','TVC:NZ02Y','TVC:US10Y']) {
  try { const b = await tvDailyBars(s, 260); console.log(s, b.length, 'first', JSON.stringify(b[0]), 'last', JSON.stringify(b.at(-1)), 'last5', b.slice(-5).map(x=>x.close).join(',')); } catch (e: any) { console.log(s, 'ERR', e.message); }
}
