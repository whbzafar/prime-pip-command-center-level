import { tvDailyBars } from './tvHistory.js';
for (const [s, tf] of [['ECONOMICS:CHCIR','1M'],['ECONOMICS:NZCIR','1M'],['ECONOMICS:NZCIR','3M'],['ECONOMICS:CHIRYY','1M'],['ECONOMICS:NZIRYY','3M']]) {
  try { const b = await tvDailyBars(s, 14, 25000, tf); console.log(s, tf, b.length, JSON.stringify(b.slice(-8))); } catch (e: any) { console.log(s, 'ERR', e.message); }
}
