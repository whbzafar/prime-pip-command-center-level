import { evaluate } from './expr.js';

export type Verdict = 'verified' | 'refuted' | 'unverifiable';
export interface Check { name: string; verdict: Verdict; detail: string }
export interface Report { subject: string; checks: Check[]; overall: Verdict; generatedAt: string }

/** Exact check of a numeric claim against an expression. */
export function verifyArithmetic(expr: string, claimed: number, tol = 1e-9): Check {
  try { const v = evaluate(expr); const ok = Math.abs(v - claimed) <= tol * Math.max(1, Math.abs(v)); return { name: `arithmetic: ${expr}`, verdict: ok ? 'verified' : 'refuted', detail: `computed ${v}, claimed ${claimed}` }; }
  catch (e: any) { return { name: `arithmetic: ${expr}`, verdict: 'unverifiable', detail: String(e?.message || e) }; }
}

/**
 * Look-ahead / repainting detector. `signal(bars)` returns one boolean per bar using only the bars it is given.
 * A causal signal gives the same answer at bar i whether or not future bars are present.
 */
export function detectLookAhead<B>(signal: (bars: B[]) => boolean[], bars: B[], samples = 25): Check {
  if (bars.length < 30) return { name: 'look-ahead', verdict: 'unverifiable', detail: 'need at least 30 bars' };
  const full = signal(bars); const bad: number[] = [];
  const step = Math.max(1, Math.floor((bars.length - 20) / samples));
  for (let i = 20; i < bars.length; i += step) { const cut = signal(bars.slice(0, i + 1)); if (cut[i] !== full[i]) bad.push(i); }
  return bad.length ? { name: 'look-ahead', verdict: 'refuted', detail: `signal at bar(s) ${bad.slice(0, 5).join(', ')} changes when future bars are added (look-ahead or repainting)` }
    : { name: 'look-ahead', verdict: 'verified', detail: `signal unchanged by future bars at ${Math.ceil((bars.length - 20) / step)} sampled bars` };
}

/** Out-of-sample sanity check for a strategy result: flags thin samples and a large in/out-of-sample gap. */
export function checkOverfit(inSample: { trades: number; expectancyR: number }, outSample: { trades: number; expectancyR: number }): Check {
  if (inSample.trades < 30 || outSample.trades < 30) return { name: 'overfit', verdict: 'unverifiable', detail: `too few trades (in ${inSample.trades}, out ${outSample.trades}); need at least 30 each` };
  const drop = inSample.expectancyR - outSample.expectancyR;
  return drop > Math.max(0.15, Math.abs(inSample.expectancyR) * 0.5)
    ? { name: 'overfit', verdict: 'refuted', detail: `expectancy fell from ${inSample.expectancyR.toFixed(2)}R in-sample to ${outSample.expectancyR.toFixed(2)}R out-of-sample` }
    : { name: 'overfit', verdict: 'verified', detail: `out-of-sample ${outSample.expectancyR.toFixed(2)}R vs in-sample ${inSample.expectancyR.toFixed(2)}R (no large drop; this is not proof of profitability)` };
}

export function buildReport(subject: string, checks: Check[]): Report {
  const overall: Verdict = checks.some((c) => c.verdict === 'refuted') ? 'refuted' : checks.length && checks.every((c) => c.verdict === 'verified') ? 'verified' : 'unverifiable';
  return { subject, checks, overall, generatedAt: new Date().toISOString() };
}

/** Claims without a source stay "unverified": the engine never upgrades them on its own. */
export function classifyClaims(claims: Array<{ text: string; sources: string[]; kind?: 'fact' | 'author_claim' | 'hypothesis' | 'prediction' }>) {
  return claims.map((c) => ({ ...c, status: c.sources.length >= 2 ? 'supported' : c.sources.length === 1 ? 'single-source' : 'unverified' as const }));
}
