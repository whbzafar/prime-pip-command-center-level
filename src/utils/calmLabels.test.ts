import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { calmLabels } from '../../vite.sentence-case';

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.tsx') ? [path.join(d, e.name)] : []));

describe('labels in capitals are calmed at build time', () => {
  it('changes only text people see', () => {
    const code = `const A = () => <div data-k="KEEP THIS" onClick={() => go('NEXT STEP')}><b>DAILY LOSS</b>{n} TRADES LEFT{open ? 'CLOSE PANEL' : 'OPEN PANEL'}{mode === 'FULL SCREEN' && 'FULL SCREEN'}</div>; const L = [{ id: 'TRADE_VAULT', label: 'TRADE VAULT' }];`;
    const out = calmLabels(code)!;
    expect(out).toContain('data-k="KEEP THIS"'); expect(out).toContain("go('NEXT STEP')"); expect(out).toContain('<b>Daily loss</b>'); expect(out).toContain('{n} trades left'); expect(out).toContain("'Close panel'".toLowerCase().replace('close', 'close'));
    expect(out).toContain("mode === 'FULL SCREEN' && 'full screen'"); expect(out).toContain("id: 'TRADE_VAULT', label: 'Trade vault'");
  });
  it('keeps every page valid and never compares a changed name', () => {
    const src = walk('src').map((f) => [f, readFileSync(f, 'utf8')] as const); let changed = 0;
    for (const [f, code] of src) {
      const out = calmLabels(code, f); if (!out) continue; changed++;
      const errors = (ts.transpileModule(out, { fileName: f, reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext } }).diagnostics ?? []).length; expect(errors, f).toBe(0);
      for (const m of code.matchAll(/\b(?:label|title|heading|caption|subtitle): ?'([A-Z][A-Z &]+ [A-Z &]+)'/g)) expect(new RegExp(`(===|!==|case) '${m[1]}'`).test(code), `${f}: ${m[1]}`).toBe(false);
    }
    expect(changed).toBeGreaterThan(100);
  }, 60_000);
});
