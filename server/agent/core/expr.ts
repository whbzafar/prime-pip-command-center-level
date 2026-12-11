/** Exact, safe arithmetic evaluator (no eval). Supports + - * / ^ %, parentheses, unary minus, variables, min/max/abs/sqrt/round. */
type Tok = { t: 'n'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };
function lex(s: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { out.push({ t: 'n', v: Number(num[0]) }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    if ('+-*/^%(),'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Unexpected character "${c}"`);
  }
  return out;
}
const FN: Record<string, (...a: number[]) => number> = { min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, round: Math.round, floor: Math.floor, ceil: Math.ceil };

export function evaluate(src: string, vars: Record<string, number> = {}): number {
  if (src.length > 500) throw new Error('Expression too long');
  const toks = lex(src); let p = 0;
  const peek = () => toks[p]; const eat = () => toks[p++];
  const isOp = (v: string) => peek()?.t === 'op' && (peek() as any).v === v;
  function expr(): number { let l = term(); while (isOp('+') || isOp('-')) { const o = (eat() as any).v; const r = term(); l = o === '+' ? l + r : l - r; } return l; }
  function term(): number { let l = unary(); while (isOp('*') || isOp('/') || isOp('%')) { const o = (eat() as any).v; const r = unary(); if ((o === '/' || o === '%') && r === 0) throw new Error('Division by zero'); l = o === '*' ? l * r : o === '/' ? l / r : l % r; } return l; }
  function unary(): number { if (isOp('-')) { eat(); return -unary(); } if (isOp('+')) { eat(); return unary(); } return pow(); }
  function pow(): number { const b = atom(); if (isOp('^')) { eat(); return Math.pow(b, unary()); } return b; }
  function atom(): number {
    const k = eat(); if (!k) throw new Error('Unexpected end');
    if (k.t === 'n') return k.v;
    if (k.t === 'id') {
      if (isOp('(')) { eat(); const args: number[] = []; if (!isOp(')')) { args.push(expr()); while (isOp(',')) { eat(); args.push(expr()); } } if (!isOp(')')) throw new Error('Missing )'); eat(); const f = FN[k.v]; if (!f) throw new Error(`Unknown function ${k.v}`); return f(...args); }
      if (!(k.v in vars)) throw new Error(`Unknown variable ${k.v}`); return vars[k.v];
    }
    if (k.v === '(') { const v = expr(); if (!isOp(')')) throw new Error('Missing )'); eat(); return v; }
    throw new Error(`Unexpected "${k.v}"`);
  }
  const v = expr(); if (p < toks.length) throw new Error('Trailing input');
  if (!Number.isFinite(v)) throw new Error('Result is not finite');
  return v;
}
