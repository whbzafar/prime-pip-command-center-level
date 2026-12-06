export interface PlanInput { balance: number; targetPct: number; dailyLossPct: number; maxLossPct: number; riskPct: number; winRatePct: number; rr: number; stopDollars: number; days: number }
export interface Plan {
  riskUsd: number; targetUsd: number; dailyLossUsd: number; maxLossUsd: number;
  lossesToDaily: number; lossesToMax: number; rNeeded: number; expectancyR: number;
  tradesNeeded: number | null; tradesPerDay: number | null; lotsXau: number; warnings: string[]; safe: boolean;
}
const fin = (n: number) => (Number.isFinite(n) ? n : 0);
/** Pure challenge maths. XAUUSD contract: 1 lot = 100 oz, so a $1 move = $100 per lot. */
export function planChallenge(i: PlanInput): Plan {
  const balance = Math.max(0, fin(i.balance));
  const riskUsd = (balance * fin(i.riskPct)) / 100;
  const targetUsd = (balance * fin(i.targetPct)) / 100;
  const dailyLossUsd = (balance * fin(i.dailyLossPct)) / 100;
  const maxLossUsd = (balance * fin(i.maxLossPct)) / 100;
  const lossesToDaily = riskUsd > 0 ? Math.floor(dailyLossUsd / riskUsd) : 0;
  const lossesToMax = riskUsd > 0 ? Math.floor(maxLossUsd / riskUsd) : 0;
  const rNeeded = riskUsd > 0 ? targetUsd / riskUsd : 0;
  const w = Math.min(1, Math.max(0, fin(i.winRatePct) / 100));
  const expectancyR = w * fin(i.rr) - (1 - w);
  const tradesNeeded = expectancyR > 0 && rNeeded > 0 ? Math.ceil(rNeeded / expectancyR) : null;
  const tradesPerDay = tradesNeeded && i.days > 0 ? Math.round((tradesNeeded / i.days) * 10) / 10 : null;
  const lotsXau = riskUsd > 0 && i.stopDollars > 0 ? Math.floor((riskUsd / (i.stopDollars * 100)) * 100) / 100 : 0;
  const warnings: string[] = [];
  if (i.riskPct > 1) warnings.push('Risk above 1% per trade makes a daily-loss breach likely after only a few losses.');
  if (lossesToDaily < 3 && riskUsd > 0) warnings.push('Fewer than 3 losses reach your daily limit. Reduce risk per trade.');
  if (expectancyR <= 0) warnings.push('With these win rate and risk:reward numbers the expectancy is zero or negative. No amount of luck-free planning will pass the challenge.');
  if (tradesNeeded && i.days > 0 && tradesNeeded / i.days > 3) warnings.push('This needs more than 3 trades a day on average. Overtrading is the most common way to fail.');
  return { riskUsd, targetUsd, dailyLossUsd, maxLossUsd, lossesToDaily, lossesToMax, rNeeded, expectancyR, tradesNeeded, tradesPerDay, lotsXau, warnings, safe: warnings.length === 0 };
}
