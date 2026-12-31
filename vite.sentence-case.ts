import ts from 'typescript';
import type { Plugin } from 'vite';
import { sentenceCase, shouts } from './src/utils/sentenceCase';

/** Rewrites labels that are typed in capitals inside JSX (visible text only, never values, keys or attributes). See src/utils/sentenceCase.ts. */
export function calmLabels(code: string, file = 'x.tsx'): string | null {
  if (!/[>}'"\s][A-Z][A-Z0-9 &'’:/.,•()+-]{3,}/.test(code)) return null;
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); const edits: [number, number, string][] = [];
  const starts = (node: ts.Node) => { // Does this piece begin the visible text of its element?
    const el = node.parent; if (!ts.isJsxElement(el) && !ts.isJsxFragment(el)) return true;
    for (const c of el.children) { if (c === node) return true; if (ts.isJsxText(c)) { if (/[A-Za-z0-9]/.test(c.text)) return /[.!?•|·]\s*$/.test(c.text); } else if (ts.isJsxExpression(c) && c.expression && !ts.isJsxElement(c.expression) && !ts.isJsxSelfClosingElement(c.expression)) return false; }
    return true;
  };
  const shown = (e: ts.Expression, first: boolean): void => { // Only the parts of an expression that end up as text
    if (ts.isParenthesizedExpression(e)) shown(e.expression, first);
    else if (ts.isConditionalExpression(e)) { shown(e.whenTrue, first); shown(e.whenFalse, first); }
    else if (ts.isBinaryExpression(e) && (e.operatorToken.kind === ts.SyntaxKind.BarBarToken || e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)) shown(e.right, first);
    else if (ts.isStringLiteral(e) && shouts(e.text)) { const raw = code.slice(e.getStart(sf) + 1, e.end - 1); edits.push([e.getStart(sf) + 1, e.end - 1, sentenceCase(raw, first)]); }
    else if (ts.isNoSubstitutionTemplateLiteral(e) && shouts(e.text)) edits.push([e.getStart(sf) + 1, e.end - 1, sentenceCase(code.slice(e.getStart(sf) + 1, e.end - 1), first)]);
  };
  const visit = (n: ts.Node) => {
    if (ts.isJsxText(n) && shouts(n.text)) edits.push([n.pos, n.end, sentenceCase(code.slice(n.pos, n.end), starts(n))]);
    else if (ts.isJsxText(n) && /^\s*(OF|TO|AND|OR|IN|AT|BY|PER|LEFT)\s*$/.test(n.text)) edits.push([n.pos, n.end, code.slice(n.pos, n.end).toLowerCase()]);
    // Names in lists: { label: 'TRADE VAULT' }. Only with a space, because one word in capitals is usually a code that other lines compare with.
    else if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && ts.isStringLiteral(n.initializer) && shouts(n.initializer.text) && (/^(label|title|heading|caption|subtitle|badge|tag)$/.test(n.name.text) && n.initializer.text.includes(' ') || /^(badge|tag)$/.test(n.name.text) && !new RegExp(`(===|!==|case) ?'${n.initializer.text.replace(/[^\\w ]/g, '.')}'`).test(code))) edits.push([n.initializer.getStart(sf) + 1, n.initializer.end - 1, sentenceCase(code.slice(n.initializer.getStart(sf) + 1, n.initializer.end - 1))]);
    else if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) shown(n.expression, starts(n));
    ts.forEachChild(n, visit);
  };
  visit(sf); if (!edits.length) return null;
  let out = code; for (const [a, b, t] of edits.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + t + out.slice(b);
  return out;
}
export const sentenceCaseLabels = (): Plugin => ({
  name: 'ppfx-sentence-case', enforce: 'pre',
  transform(code, id) { const file = id.split('?')[0]; if (!file.endsWith('.tsx') || file.includes('node_modules') || process.env.VITEST) return null; const out = calmLabels(code, file); return out === null ? null : { code: out, map: null }; },
});
