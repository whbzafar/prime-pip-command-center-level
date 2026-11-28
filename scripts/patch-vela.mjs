// The chart library prints legend / data-window prices with 2 decimals for any price >= 1 (EURUSD 1.09754 shows as 1.10).
// This lets the app set the real precision of the symbol (globalThis.__velaDp) and makes the library use it. Safe to run many times.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const dir = join(process.cwd(), 'node_modules', '@luxalgo', 'vela', 'dist');
if (!existsSync(dir)) process.exit(0);
const OLD = 'function decimalsFor(ref) {\n  const a = Math.abs(ref);';
const NEW = 'function decimalsFor(ref) {\n  if (typeof globalThis !== "undefined" && Number.isInteger(globalThis.__velaDp)) return globalThis.__velaDp;\n  const a = Math.abs(ref);';
let n = 0;
for (const f of readdirSync(dir)) {
  if (!/\.(js|cjs)$/.test(f)) continue; const p = join(dir, f); const s = readFileSync(p, 'utf8');
  if (s.includes(OLD) && !s.includes('__velaDp')) { writeFileSync(p, s.replace(OLD, NEW)); n++; }
}
console.log(`[patch-vela] patched ${n} file(s)`);
