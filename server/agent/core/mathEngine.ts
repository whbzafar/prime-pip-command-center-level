/**
 * MATHS ENGINE — computes instead of guessing, and checks any model's maths against the computation.
 *   • safe parser (no eval): + − × ÷ ^ %, implicit multiplication (2x, 3(x+1)), functions, π, e
 *   • exact rational arithmetic (BigInt fractions) for pure arithmetic and percentages
 *   • symbolic derivatives with simplification; definite integrals by adaptive Simpson; antiderivative checks
 *   • real roots of equations by scanning and refining (bisection), reporting roots it could not exclude
 * Results say how they were obtained ("exact", "numerical") and never claim more precision than they have.
 */
export type Node = { k: 'num'; v: number } | { k: 'var'; n: string } | { k: 'op'; o: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node } | { k: 'neg'; a: Node } | { k: 'fn'; f: string; args: Node[] };
const FUNCS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'exp', 'ln', 'log', 'log10', 'log2', 'sqrt', 'cbrt', 'abs', 'floor', 'ceil', 'round', 'min', 'max', 'pow', 'sec', 'csc', 'cot']);
const CONST: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI };

// ---------- parser ----------
export function parse(src: string): Node {
  const s = src.replace(/×|·/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/\*\*/g, '^').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√\s*(\d+(?:\.\d+)?|[A-Za-z_]\w*)/g, 'sqrt($1)').replace(/√/g, 'sqrt').trim();
  if (s.length > 500) throw new Error('Expression is too long.');
  const toks: string[] = []; const re = /\s*(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[A-Za-zπ_][A-Za-z0-9_]*|[-+*/^(),%=])/y; let m: RegExpExecArray | null; let i = 0;
  while (i < s.length) { re.lastIndex = i; m = re.exec(s); if (!m) { if (/\s/.test(s[i])) { i++; continue; } throw new Error(`Unexpected "${s[i]}" at position ${i + 1}.`); } toks.push(m[1]); i = re.lastIndex; }
  // implicit multiplication: 2x, 2(…), )(, )x, x(… when x is not a function
  const out: string[] = []; for (let k = 0; k < toks.length; k++) { const a = out[out.length - 1], b = toks[k]; const endsValue = a !== undefined && (/^[\d.]/.test(a) || a === ')' || a === '%' || (/^[A-Za-zπ_]/.test(a) && !FUNCS.has(a))); const startsValue = /^[\d.A-Za-zπ_(]/.test(b); if (endsValue && startsValue) out.push('*'); out.push(b); }
  let p = 0; const peek = () => out[p]; const eat = (t?: string) => { const x = out[p]; if (t && x !== t) throw new Error(`Expected "${t}" but found "${x ?? 'end'}".`); p++; return x; };
  const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
  const primary = (): Node => {
    const t = eat(); if (t === undefined) throw new Error('The expression ended too early.');
    if (t === '(') { const e = expr(0); eat(')'); return post(e); } if (t === '-') return { k: 'neg', a: expr(3) }; if (t === '+') return expr(3);
    if (/^[\d.]/.test(t)) return post({ k: 'num', v: parseFloat(t) });
    if (FUNCS.has(t)) { eat('('); const args = [expr(0)]; while (peek() === ',') { eat(','); args.push(expr(0)); } eat(')'); return post({ k: 'fn', f: t, args }); }
    if (Object.prototype.hasOwnProperty.call(CONST, t)) return post({ k: 'num', v: CONST[t] }); if (/^[A-Za-z_]/.test(t)) return post({ k: 'var', n: t }); throw new Error(`Unexpected "${t}".`);
  };
  const post = (n: Node): Node => { while (peek() === '%') { eat('%'); n = { k: 'op', o: '/', a: n, b: { k: 'num', v: 100 } }; } return n; };
  const expr = (min: number): Node => { let left = primary(); for (;;) { const op = peek(); if (!op || !(op in prec) || prec[op] < min) break; eat(); const right = expr(op === '^' ? prec[op] : prec[op] + 1); left = { k: 'op', o: op as any, a: left, b: right }; } return left; };
  const tree = expr(0); if (p < out.length) throw new Error(`Unexpected "${out[p]}".`); return tree;
}

// ---------- evaluation ----------
export function evaluate(n: Node, vars: Record<string, number> = {}): number {
  switch (n.k) {
    case 'num': return n.v; case 'var': { if (!Object.prototype.hasOwnProperty.call(vars, n.n) || typeof vars[n.n] !== 'number') throw new Error(`Unknown value "${n.n}".`); return vars[n.n]; } case 'neg': return -evaluate(n.a, vars);
    case 'op': { const a = evaluate(n.a, vars), b = evaluate(n.b, vars); return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : n.o === '/' ? a / b : Math.pow(a, b); }
    case 'fn': { const x = n.args.map((q) => evaluate(q, vars)); const [a, b] = x; switch (n.f) { case 'ln': case 'log': return Math.log(a); case 'log10': return Math.log10(a); case 'log2': return Math.log2(a); case 'sec': return 1 / Math.cos(a); case 'csc': return 1 / Math.sin(a); case 'cot': return 1 / Math.tan(a); case 'pow': return Math.pow(a, b); case 'min': return Math.min(...x); case 'max': return Math.max(...x); default: return (Math as any)[n.f](a); } }
  }
}
export const variables = (n: Node, out = new Set<string>()): Set<string> => { if (n.k === 'var') out.add(n.n); else if (n.k === 'op') { variables(n.a, out); variables(n.b, out); } else if (n.k === 'neg') variables(n.a, out); else if (n.k === 'fn') n.args.forEach((a) => variables(a, out)); return out; };

// ---------- exact arithmetic ----------
type Q = { n: bigint; d: bigint }; const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const q = (n: bigint, d: bigint = 1n): Q => { if (d === 0n) throw new Error('Division by zero.'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return { n: n / g, d: d / g }; };
const fromDec = (v: number): Q => { const s = v.toString(); if (/e/i.test(s)) throw new Error('inexact'); const [i, f = ''] = s.split('.'); return q(BigInt(i + f), 10n ** BigInt(f.length)); };
/** Exact value of a pure arithmetic expression (no functions, integer powers), or null when it is not exact. */
export function exact(n: Node): Q | null {
  try { const go = (x: Node): Q => { switch (x.k) { case 'num': return fromDec(x.v); case 'neg': { const a = go(x.a); return q(-a.n, a.d); } case 'op': { const a = go(x.a), b = go(x.b); if (x.o === '+') return q(a.n * b.d + b.n * a.d, a.d * b.d); if (x.o === '-') return q(a.n * b.d - b.n * a.d, a.d * b.d); if (x.o === '*') return q(a.n * b.n, a.d * b.d); if (x.o === '/') return q(a.n * b.d, a.d * b.n); if (b.d !== 1n || b.n > 4000n || b.n < -4000n) throw new Error('inexact'); const e = b.n < 0n ? -b.n : b.n; const r = q(a.n ** e, a.d ** e); return b.n < 0n ? q(r.d, r.n) : r; } default: throw new Error('inexact'); } }; return go(n); } catch (e: any) { if (/Division by zero/.test(e.message)) throw e; return null; }
}
export const showQ = (r: Q) => { if (r.d === 1n) return r.n.toString(); const neg = r.n < 0n; const a = neg ? -r.n : r.n; const whole = a / r.d; let dec = ''; let rem = a % r.d; for (let i = 0; i < 12 && rem; i++) { rem *= 10n; dec += (rem / r.d).toString(); rem %= r.d; } return `${neg ? '-' : ''}${r.n < 0n ? -r.n : r.n}/${r.d} = ${neg ? '-' : ''}${whole}.${dec}${rem ? '…' : ''}`; };

// ---------- symbolic derivative ----------
const N = (v: number): Node => ({ k: 'num', v }); const op = (o: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => simplify({ k: 'op', o, a, b }); const fn = (f: string, ...args: Node[]): Node => ({ k: 'fn', f, args });
const isNum = (n: Node, v?: number): n is { k: 'num'; v: number } => n.k === 'num' && (v === undefined || n.v === v);
export function simplify(n: Node): Node {
  if (n.k === 'neg') { const a = simplify(n.a); return isNum(a) ? N(-a.v) : a.k === 'neg' ? a.a : { k: 'neg', a }; }
  if (n.k === 'fn') return { k: 'fn', f: n.f, args: n.args.map(simplify) }; if (n.k !== 'op') return n;
  const a = simplify(n.a), b = simplify(n.b); if (isNum(a) && isNum(b)) { const v = evaluate({ k: 'op', o: n.o, a, b }); if (Number.isFinite(v)) return N(v); }
  switch (n.o) { case '+': if (isNum(a, 0)) return b; if (isNum(b, 0)) return a; break; case '-': if (isNum(b, 0)) return a; if (isNum(a, 0)) return simplify({ k: 'neg', a: b }); break;
    case '*': if (isNum(a, 0) || isNum(b, 0)) return N(0); if (isNum(a, 1)) return b; if (isNum(b, 1)) return a; break; case '/': if (isNum(a, 0)) return N(0); if (isNum(b, 1)) return a; break; case '^': if (isNum(b, 0)) return N(1); if (isNum(b, 1)) return a; break; }
  return { k: 'op', o: n.o, a, b };
}
export function derivative(n: Node, x: string): Node {
  const d = (m: Node) => derivative(m, x); const has = (m: Node) => variables(m).has(x);
  switch (n.k) {
    case 'num': return N(0); case 'var': return N(n.n === x ? 1 : 0); case 'neg': return simplify({ k: 'neg', a: d(n.a) });
    case 'op': { const { a, b } = n; switch (n.o) {
      case '+': return op('+', d(a), d(b)); case '-': return op('-', d(a), d(b)); case '*': return op('+', op('*', d(a), b), op('*', a, d(b))); case '/': return op('/', op('-', op('*', d(a), b), op('*', a, d(b))), op('^', b, N(2)));
      case '^': if (!has(b)) return op('*', op('*', b, op('^', a, op('-', b, N(1)))), d(a)); if (!has(a)) return op('*', op('*', n, fn('ln', a)), d(b)); return op('*', n, op('+', op('*', d(b), fn('ln', a)), op('/', op('*', b, d(a)), a))); } break; }
    case 'fn': { const u = n.args[0]; const du = d(u); const c = (g: Node) => op('*', g, du); switch (n.f) {
      case 'sin': return c(fn('cos', u)); case 'cos': return c(simplify({ k: 'neg', a: fn('sin', u) })); case 'tan': return c(op('^', fn('sec', u), N(2))); case 'sec': return c(op('*', fn('sec', u), fn('tan', u))); case 'csc': return c(simplify({ k: 'neg', a: op('*', fn('csc', u), fn('cot', u)) })); case 'cot': return c(simplify({ k: 'neg', a: op('^', fn('csc', u), N(2)) }));
      case 'exp': return c(fn('exp', u)); case 'ln': case 'log': return op('/', du, u); case 'log10': return op('/', du, op('*', u, fn('ln', N(10)))); case 'log2': return op('/', du, op('*', u, fn('ln', N(2))));
      case 'sqrt': return op('/', du, op('*', N(2), fn('sqrt', u))); case 'cbrt': return op('/', du, op('*', N(3), op('^', fn('cbrt', u), N(2)))); case 'abs': return op('*', op('/', u, fn('abs', u)), du);
      case 'asin': return op('/', du, fn('sqrt', op('-', N(1), op('^', u, N(2))))); case 'acos': return simplify({ k: 'neg', a: op('/', du, fn('sqrt', op('-', N(1), op('^', u, N(2))))) }); case 'atan': return op('/', du, op('+', N(1), op('^', u, N(2))));
      case 'sinh': return c(fn('cosh', u)); case 'cosh': return c(fn('sinh', u)); case 'tanh': return c(op('-', N(1), op('^', fn('tanh', u), N(2)))); case 'pow': return derivative({ k: 'op', o: '^', a: n.args[0], b: n.args[1] }, x); } break; }
  }
  throw new Error(`Cannot differentiate ${n.k === 'fn' ? n.f : 'this expression'} symbolically.`);
}
export function show(n: Node, parent = 0): string {
  const P: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
  switch (n.k) { case 'num': return Number.isInteger(n.v) ? String(n.v) : String(+n.v.toPrecision(12)); case 'var': return n.n; case 'neg': return `-${show(n.a, 3)}`; case 'fn': return `${n.f}(${n.args.map((a) => show(a)).join(', ')})`;
    case 'op': { const p = P[n.o]; const s = `${show(n.a, n.o === '^' ? p + 1 : p)} ${n.o === '*' ? '*' : n.o} ${show(n.b, n.o === '-' || n.o === '/' ? p + 1 : n.o === '^' ? p : p)}`.replace(' ^ ', '^'); return p < parent ? `(${s})` : s; } }
}

// ---------- numerical tools ----------
export function integrate(f: (x: number) => number, a: number, b: number, tol = 1e-10): number {
  const simpson = (a0: number, b0: number, fa: number, fm: number, fb: number) => ((b0 - a0) / 6) * (fa + 4 * fm + fb);
  const rec = (a0: number, b0: number, fa: number, fm: number, fb: number, whole: number, eps: number, depth: number): number => { const m = (a0 + b0) / 2, lm = (a0 + m) / 2, rm = (m + b0) / 2; const flm = f(lm), frm = f(rm); const left = simpson(a0, m, fa, flm, fm), right = simpson(m, b0, fm, frm, fb); if (depth > 40 || Math.abs(left + right - whole) <= 15 * eps) return left + right + (left + right - whole) / 15; return rec(a0, m, fa, flm, fm, left, eps / 2, depth + 1) + rec(m, b0, fm, frm, fb, right, eps / 2, depth + 1); };
  const fa = f(a), fb = f(b), fm = f((a + b) / 2); return rec(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tol, 0);
}
export function realRoots(g: (x: number) => number, lo = -1000, hi = 1000, steps = 40000): number[] {
  const roots: number[] = []; const add = (r: number) => { if (Number.isFinite(r) && !roots.some((x) => Math.abs(x - r) < 1e-7 * Math.max(1, Math.abs(r)))) roots.push(r); };
  const xs: number[] = []; for (let i = 0; i <= steps; i++) { const t = -1 + (2 * i) / steps; xs.push(Math.sign(t) * Math.pow(Math.abs(t), 3) * Math.max(Math.abs(lo), Math.abs(hi))); }
  let px = xs[0], py = g(px); if (py === 0) add(px);
  for (let i = 1; i < xs.length; i++) { const x = xs[i], y = g(x); if (!Number.isFinite(y) || !Number.isFinite(py)) { px = x; py = y; continue; } if (y === 0) add(x); else if (Math.sign(y) !== Math.sign(py) && py !== 0) { let a = px, b = x, fa = py; for (let k = 0; k < 200; k++) { const m = (a + b) / 2, fm = g(m); if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m; } const r = (a + b) / 2; if (Math.abs(g(r)) < 1e-6 * Math.max(1, Math.abs(py), Math.abs(y))) add(r); } px = x; py = y; }
  // touching roots (no sign change, e.g. (x−2)^2): refine local minima of |g| that come close to zero
  for (let i = 1; i < xs.length - 1; i++) { const a = Math.abs(g(xs[i - 1])), b = Math.abs(g(xs[i])), c = Math.abs(g(xs[i + 1])); if (!(b <= a && b <= c) || !Number.isFinite(b)) continue; let lo2 = xs[i - 1], hi2 = xs[i + 1]; for (let k = 0; k < 200; k++) { const m1 = lo2 + (hi2 - lo2) / 3, m2 = hi2 - (hi2 - lo2) / 3; if (Math.abs(g(m1)) < Math.abs(g(m2))) hi2 = m2; else lo2 = m1; } const r = (lo2 + hi2) / 2; if (Math.abs(g(r)) < 1e-9 * Math.max(1, Math.abs(r) ** 2)) add(r); }
  const clean = roots.map((r) => (Math.abs(r) < 1e-6 ? 0 : Math.abs(r - Math.round(r)) < 1e-6 ? Math.round(r) : +r.toPrecision(12))).sort((a, b) => a - b);
  return clean.filter((r, i) => i === 0 || Math.abs(r - clean[i - 1]) > 1e-6 * Math.max(1, Math.abs(r)));
}
const close = (a: number, b: number, rel = 1e-6) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
const samples = [-2.3, -1.1, -0.4, 0.37, 0.9, 1.7, 2.9];

// ---------- tasks ----------
export type Task = { kind: 'evaluate'; expr: string } | { kind: 'derivative'; expr: string; variable?: string } | { kind: 'integral'; expr: string; variable?: string; from: number; to: number } | { kind: 'antiderivative'; expr: string; variable?: string; claimed: string } | { kind: 'solve'; equation: string; variable?: string };
export interface MathResult { task: Task; answer: string; method: 'exact' | 'symbolic' | 'numerical'; steps: string[]; values?: number[]; check?: { claimed: string; correct: boolean; detail: string } }
const pickVar = (n: Node, v?: string) => v || [...variables(n)].sort((a, b) => (a === 'x' ? -1 : b === 'x' ? 1 : a.localeCompare(b)))[0] || 'x';
export function compute(t: Task): MathResult {
  if (t.kind === 'evaluate') { const n = parse(t.expr); const vs = variables(n); if (vs.size) throw new Error(`The expression has unknowns (${[...vs].join(', ')}); give their values or ask to solve.`); const e = exact(n); if (e) return { task: t, answer: showQ(e), method: 'exact', steps: [`${show(n)} computed with exact fractions`] }; const v = evaluate(n); return { task: t, answer: String(+v.toPrecision(15)), method: 'numerical', steps: [`${show(n)} evaluated in double precision (about 15 significant digits)`] }; }
  if (t.kind === 'derivative') { const n = parse(t.expr); const x = pickVar(n, t.variable); const d = derivative(n, x); return { task: t, answer: show(d), method: 'symbolic', steps: [`d/d${x} [ ${show(n)} ]`, 'applied the sum, product, quotient, power and chain rules', `= ${show(d)}`] }; }
  if (t.kind === 'integral') { const n = parse(t.expr); const x = pickVar(n, t.variable); const v = integrate((z) => evaluate(n, { [x]: z }), t.from, t.to); return { task: t, answer: String(+v.toPrecision(12)), method: 'numerical', steps: [`∫ ${show(n)} d${x} from ${t.from} to ${t.to}`, 'adaptive Simpson integration, tolerance 1e-10'] }; }
  if (t.kind === 'antiderivative') { const f = parse(t.expr), F = parse(t.claimed); const x = pickVar(f, t.variable); const dF = derivative(F, x); const ok = samples.every((z) => { const a = evaluate(dF, { [x]: z }), b = evaluate(f, { [x]: z }); return !Number.isFinite(a) || !Number.isFinite(b) || close(a, b, 1e-7); }); return { task: t, answer: ok ? `${t.claimed} + C is a correct antiderivative` : `${t.claimed} is NOT an antiderivative: its derivative is ${show(dF)}`, method: 'symbolic', steps: [`differentiated the claim: d/d${x} [ ${show(F)} ] = ${show(dF)}`, `compared with ${show(f)} at ${samples.length} points`], check: { claimed: t.claimed, correct: ok, detail: ok ? 'derivative matches at every sample point' : 'derivative differs' } }; }
  const [l, r] = t.equation.split('='); if (r === undefined || t.equation.split('=').length > 2) throw new Error('Write the equation with exactly one "=".'); const L = parse(l), R = parse(r); const x = pickVar({ k: 'op', o: '-', a: L, b: R }, t.variable); const g = (z: number) => evaluate(L, { [x]: z }) - evaluate(R, { [x]: z });
  const all = realRoots(g); const many = all.length > 12; const roots = many ? [...all].sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 8).sort((a, b) => a - b) : all;
  return { task: t, values: all, answer: roots.length ? `${roots.map((z) => `${x} = ${z}`).join(', ')}${many ? ` (repeating: ${all.length} solutions in [−1000, 1000]; the 8 nearest zero are shown)` : ''}` : `no real solution for ${x} in [−1000, 1000]`, method: 'numerical', steps: [`${show(L)} = ${show(R)}`, `scanned ${x} from −1000 to 1000 for sign changes and refined each root by bisection`, roots.length ? `checked: |left − right| < 1e−6 at each root` : 'no sign change or touching root found'] };
}
/** Checks a claimed answer against the computation. */
export function checkClaim(t: Task, claimed: string): MathResult {
  const r = compute(t); let correct = false; let detail = '';
  if (t.kind === 'evaluate' || t.kind === 'integral') { const want = t.kind === 'evaluate' ? evaluate(parse(t.expr)) : Number(r.answer); let got = NaN; try { got = evaluate(parse(claimed.replace(/,/g, ''))); } catch { /* unparsable */ } correct = close(got, want, 1e-6); detail = Number.isNaN(got) ? 'the claim is not a number' : `claimed ${got}, computed ${+want.toPrecision(12)}`; }
  else if (t.kind === 'derivative') { const n = parse(t.expr); const x = pickVar(n, t.variable); const d = derivative(n, x); let c: Node | null = null; try { c = parse(claimed); } catch { /* unparsable */ } correct = !!c && samples.every((z) => { const a = evaluate(d, { [x]: z }), b = evaluate(c!, { [x]: z }); return !Number.isFinite(a) || close(a, b, 1e-7); }); detail = c ? `compared at ${samples.length} points with ${show(d)}` : 'the claim could not be read as an expression'; }
  else if (t.kind === 'solve') { const want = r.values || []; const got = (claimed.match(/-?\d+(?:\.\d+)?(?:\/\d+)?/g) || []).map((s) => (s.includes('/') ? Number(s.split('/')[0]) / Number(s.split('/')[1]) : Number(s))); correct = want.length > 12 ? got.length > 0 && got.every((g2) => want.some((w) => close(g2, w, 1e-6))) : want.length === got.length && want.every((w) => got.some((g2) => close(g2, w, 1e-6))); detail = `claimed ${got.join(', ') || 'nothing'}; found ${want.length > 12 ? `${want.length} repeating solutions` : want.join(', ') || 'no real roots'}`; }
  else return r;
  return { ...r, check: { claimed, correct, detail } };
}
/** Understands common written forms: "solve x^2-4=0", "derivative of sin(x)*x", "integrate x^2 from 0 to 3", "15% of 2650", "2/3 + 5/7". */
export function readTask(text: string): Task | null {
  const t = text.trim().replace(/[?؟]+$/, '').replace(/^(what is|what's|calculate|compute|evaluate|find|work out|kitna hai|kya hai)\s+/i, '').trim();
  let m = t.match(/^(?:solve|find\s+\w+\s+(?:if|when|in))\s+(.+=.+?)(?:\s+for\s+([a-z]))?$/i) || (/=/.test(t) && /[a-z]/i.test(t.replace(/\b(for|solve)\b/gi, '')) ? [t, t.replace(/^solve\s+/i, ''), undefined] as any : null); if (m) return { kind: 'solve', equation: m[1], variable: m[2] };
  m = t.match(/^(?:the\s+)?(?:derivative|differentiate|d\/d([a-z]))\s*(?:of\s+)?(.+?)(?:\s+(?:with respect to|wrt)\s+([a-z]))?$/i); if (m) return { kind: 'derivative', expr: m[2], variable: m[3] || m[1] };
  m = t.match(/^(?:the\s+)?(?:integral|integrate|∫)\s*(?:of\s+)?(.+?)\s+(?:d([a-z])\s+)?from\s+(-?[\d.]+|pi|π)\s+to\s+(-?[\d.]+|pi|π)$/i); if (m) { const v = (s: string) => (/^(pi|π)$/i.test(s) ? Math.PI : Number(s)); return { kind: 'integral', expr: m[1].replace(/\s*d[a-z]$/, ''), variable: m[2], from: v(m[3]), to: v(m[4]) }; }
  m = t.match(/^(-?[\d.]+)\s*%\s*of\s+(-?[\d.,]+)$/i); if (m) return { kind: 'evaluate', expr: `${m[1]}/100*${m[2].replace(/,/g, '')}` };
  if (/^[\d\s.+\-*/^()%×÷·−√²³,]+$/.test(t) && /\d/.test(t) && /[+\-*/^%×÷√²³]/.test(t)) return { kind: 'evaluate', expr: t.replace(/,(?=\d{3})/g, '') };
  return null;
}
