/**
 * AION terminal tool:  npx tsx scripts/aion.ts <command>
 *   manifest                      honest capability status
 *   verify "<expr>" <claimed>     exact arithmetic check
 *   scan "<text>"                 prompt-injection scan
 *   demo                          runs a skill through its full lifecycle (learn -> test -> validate -> execute)
 */
import { MANIFEST, createRuntime } from '../server/agent/core/index.js';
import { verifyArithmetic, buildReport } from '../server/agent/core/verify.js';
import { scanInjection } from '../server/agent/core/guard.js';
import type { Genome } from '../server/agent/core/genome.js';

const [cmd, a, b] = process.argv.slice(2);
const label: Record<string, string> = { implemented_tested: 'IMPLEMENTED+TESTED', implemented_not_validated: 'IMPLEMENTED (not fully validated)', experimental: 'EXPERIMENTAL', blocked: 'BLOCKED', planned: 'PLANNED' };

if (cmd === 'manifest') {
  for (const c of MANIFEST) console.log(`${label[c.status].padEnd(34)} ${c.id.padEnd(22)} ${c.note}`);
} else if (cmd === 'verify' && a && b !== undefined) {
  console.log(JSON.stringify(buildReport(`arithmetic: ${a}`, [verifyArithmetic(a, Number(b))]), null, 2));
} else if (cmd === 'scan' && a) {
  const f = scanInjection(a); console.log(f.length ? `FLAGGED (${f.length}):\n${f.map((x) => ` - ${x.excerpt}`).join('\n')}` : 'No instruction-like patterns found (this is a heuristic, not a guarantee).');
} else if (cmd === 'demo') {
  const rt = createRuntime();
  const g: Genome = { id: 'rr', version: 1, goal: 'reward to risk', output: 'r', provenance: 'demo', permissions: [],
    nodes: [{ id: 'r', op: 'calc', args: { expr: '(tp - entry) / (entry - sl)', vars: '$in.p' } }] };
  rt.skills.add({ id: 'reward-risk', name: 'Reward to risk ratio', domain: 'risk', description: 'Reward to risk ratio of a long trade from entry, stop and target', objectives: ['compute R multiple'], inputs: { p: '{entry,sl,tp}' }, outputs: 'number', preconditions: ['entry > sl'], dependencies: [], procedure: g, exceptions: [], failureConditions: ['entry == sl'], permissions: [], sources: ['demo'],
    tests: [{ input: { p: { entry: 2000, sl: 1990, tp: 2030 } }, expected: 3 }, { input: { p: { entry: 100, sl: 98, tp: 104 } }, expected: 2, heldOut: true }] });
  for (const s of ['learned', 'practiced', 'tested'] as const) rt.skills.transition('reward-risk', s);
  console.log('evaluation:', rt.skills.evaluate('reward-risk'));
  rt.skills.transition('reward-risk', 'validated');
  console.log('execute:', rt.skills.execute('reward-risk', { p: { entry: 2400, sl: 2390, tp: 2450 } }));
} else {
  console.log('Usage: npx tsx scripts/aion.ts manifest | verify "<expr>" <claimed> | scan "<text>" | demo');
}
