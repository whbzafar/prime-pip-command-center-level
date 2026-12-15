import type { ModelRouter } from './modelRouter.js';
import { lintPine, upgradeToV6, type LintReport, type Finding } from './pineLint.js';

/**
 * PINE WRITER — for ideas the structured spec cannot express (custom indicators, divergences, multi-timeframe logic, drawings).
 * A model writes Pine v6, then the script is mechanically upgraded and linted; lint findings are fed back for up to 3 repair rounds.
 * The result always states that TradingView's own compiler has not seen it.
 */
export const PINE_RULES = `You write Pine Script v6 for TradingView. Rules (v6 differs from v5 and v4):
- First line //@version=6, then ONE indicator(...) or strategy(...) declaration before any other code.
- Indent block bodies with exactly 4 spaces. Never 2 spaces.
- Namespaces are mandatory: ta.sma, ta.ema, ta.rsi, ta.atr, ta.crossover, ta.highest, math.max, math.abs, str.tostring, request.security.
- The when= parameter does not exist. Put orders inside an if block: if cond \\n    strategy.entry("Long", strategy.long)
- No implicit bool: write if x != 0, never if x for numbers. A bool is never na.
- Declare with a type or plain =; change a value with :=. Use var for values kept across bars.
- Compare to na only with na(x). iff() does not exist; use the ternary a ? b : c. study(), security(), transp= do not exist.
- strategy.exit takes loss=/profit= (ticks relative to entry) or stop=/limit= (prices). Do not mix both pairs unless you want the first one reached.
- Inputs: input.int / input.float / input.bool / input.string / input.source / input.timeframe, with title and group.
- At most 64 plots per script. No repainting tricks: request.security must keep lookahead off.
- Every strategy must have a stop-loss.
Return ONLY the script in one \`\`\`pine code block. No explanation.`;

const extract = (t: string) => (t.match(/```(?:pine|pinescript|text)?\s*\n([\s\S]*?)```/i)?.[1] ?? t).trim();
const fmt = (f: Finding[]) => f.map((x) => `line ${x.line} [${x.rule}] ${x.message}${x.fix ? ` Fix: ${x.fix}` : ''}`).join('\n');

export interface WriteResult { code: string; lint: LintReport; rounds: number; model: string; upgrades: string[]; ok: boolean; note: string }

export async function writePine(request: string, router: Pick<ModelRouter, 'route' | 'candidates'>, o: { existing?: string; maxRounds?: number } = {}): Promise<WriteResult> {
  const ask = request.trim().slice(0, 5000); if (ask.length < 8) throw new Error('Describe the indicator or strategy to write.');
  if (!router.candidates({ prompt: ask }).length) throw new Error('No AI model is configured to write Pine Script.');
  const max = Math.min(4, o.maxRounds ?? 3); let model = ''; let rounds = 0; const upgrades: string[] = [];
  let prompt = o.existing ? `Here is an existing script. Change it as requested and return the complete corrected v6 script.\n\nREQUEST: ${ask}\n\nSCRIPT:\n${o.existing.slice(0, 20000)}` : `Write this for TradingView:\n${ask}`;
  let best: { code: string; lint: LintReport } | null = null;
  for (let r = 0; r <= max; r++) {
    const out = await router.route({ system: PINE_RULES, prompt, difficulty: 'hard', temperature: 0.2 }); model = out.model; rounds = r;
    const up = upgradeToV6(extract(out.text)); upgrades.push(...up.changes); const lint = lintPine(up.code);
    if (!best || lint.errors.length < best.lint.errors.length) best = { code: up.code, lint };
    if (lint.ok) break;
    prompt = `Your script has problems that TradingView will reject. Fix every one and return the complete script.\n\nPROBLEMS:\n${fmt(lint.errors)}${lint.warnings.length ? `\nALSO CHECK:\n${fmt(lint.warnings.slice(0, 8))}` : ''}\n\nSCRIPT:\n${up.code}`;
  }
  const b = best!;
  return { code: b.code, lint: b.lint, rounds, model, upgrades: [...new Set(upgrades)], ok: b.lint.ok,
    note: b.lint.ok ? 'Passed the Prime Agent v6 checks. It has not been compiled by TradingView: paste it into the Pine Editor, press Add to chart, and read any red error.' : `Still has ${b.lint.errors.length} problem(s) after ${rounds} repair round(s). Do not use it as is.` };
}
