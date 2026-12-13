import { describe, it, expect } from 'vitest';
import { parse, evaluate, exact, showQ, derivative, show, integrate, realRoots, compute, checkClaim, readTask } from './mathEngine';
import { solveMath, routeByRules } from './askPrime';
import { ModelRouter } from './modelRouter';

describe('parser and evaluation', () => {
  it('handles precedence, right-associative powers, unary minus, implicit multiplication and percent', () => {
    expect(evaluate(parse('2+3*4^2'))).toBe(50); expect(evaluate(parse('2^3^2'))).toBe(512); expect(evaluate(parse('-2^2'))).toBe(-4); expect(evaluate(parse('2x+3(x+1)'), { x: 2 })).toBe(13); expect(evaluate(parse('50%*80'))).toBe(40); expect(evaluate(parse('√16 + 3²'))).toBe(13);
  });
  it('rejects anything that is not maths (no code can run)', () => { for (const bad of ['process.exit()', 'x; y', '`ls`', 'a.b', 'x = 1']) expect(() => evaluate(parse(bad), { x: 1, y: 1, a: 1 })).toThrow(); for (const name of ['constructor', 'toString', '__proto__']) expect(() => evaluate(parse(name), {})).toThrow(/Unknown value/); });
});
describe('exact arithmetic', () => {
  it('fractions and decimals are exact', () => { expect(showQ(exact(parse('0.1+0.2'))!)).toBe('3/10 = 0.3'); expect(showQ(exact(parse('2/3+5/7'))!)).toMatch(/^29\/21 = 1\.380952380952…$/); expect(exact(parse('2^100'))!.n.toString()).toBe('1267650600228229401496703205376'); expect(exact(parse('sqrt(2)'))).toBeNull(); expect(() => exact(parse('1/0'))).toThrow(/zero/); });
});
describe('calculus', () => {
  const close = (f: string, g: string, xs = [-1.7, -0.3, 0.6, 1.4, 2.5]) => { for (const x of xs) expect(evaluate(parse(f), { x })).toBeCloseTo(evaluate(parse(g), { x }), 9); };
  it('symbolic derivatives are right (product, quotient, chain, exponentials, logs, trig)', () => {
    close(show(derivative(parse('x^2*sin(x)'), 'x')), '2*x*sin(x)+x^2*cos(x)'); close(show(derivative(parse('ln(x^2+1)'), 'x')), '2*x/(x^2+1)'); close(show(derivative(parse('exp(3x)/x'), 'x')), '(3*x*exp(3*x)-exp(3*x))/x^2');
    close(show(derivative(parse('x^x'), 'x')), 'x^x*(ln(x)+1)', [0.4, 1.3, 2.2]); close(show(derivative(parse('atan(x)+tan(x)'), 'x')), '1/(1+x^2)+1/cos(x)^2'); expect(show(derivative(parse('5'), 'x'))).toBe('0');
  });
  it('definite integrals and roots are accurate', () => {
    expect(integrate((x) => x * x, 0, 3)).toBeCloseTo(9, 9); expect(integrate(Math.sin, 0, Math.PI)).toBeCloseTo(2, 9); expect(integrate((x) => Math.exp(-x * x), -6, 6)).toBeCloseTo(Math.sqrt(Math.PI), 8);
    expect(realRoots((x) => x * x - 5 * x + 6)).toEqual([2, 3]); expect(realRoots((x) => (x - 2) ** 2)).toEqual([2]); expect(realRoots((x) => x ** 3)).toEqual([0]); expect(realRoots((x) => x * x + 1)).toEqual([]);
  });
});
describe('reading questions and checking claims', () => {
  it('reads common written forms', () => {
    expect(readTask('solve x^2 - 5x + 6 = 0')).toMatchObject({ kind: 'solve' }); expect(readTask('What is the derivative of sin(x)*x?')).toMatchObject({ kind: 'derivative', expr: 'sin(x)*x' }); expect(readTask('integrate x^2 from 0 to 3')).toMatchObject({ kind: 'integral', from: 0, to: 3 });
    expect(compute(readTask('15% of 2,650')!).answer).toBe('795/2 = 397.5'); expect(readTask('who won the match')).toBeNull(); expect(routeByRules('calculate 2/3 + 5/7').intent).toBe('math'); expect(routeByRules('simplify (x^2-1)/(x-1)').intent).toBe('math');
  });
  it('catches wrong claimed answers and accepts right ones', () => {
    expect(checkClaim({ kind: 'solve', equation: 'x^2-5x+6=0' }, 'x = 2 or x = 4').check!.correct).toBe(false); expect(checkClaim({ kind: 'solve', equation: 'x^2-5x+6=0' }, 'x=3, x=2').check!.correct).toBe(true);
    expect(checkClaim({ kind: 'derivative', expr: 'x^3' }, '3x^2').check!.correct).toBe(true); expect(checkClaim({ kind: 'derivative', expr: 'x^3' }, '3x').check!.correct).toBe(false);
    expect(checkClaim({ kind: 'integral', expr: 'x^2', from: 0, to: 3 }, '9').check!.correct).toBe(true); expect(checkClaim({ kind: 'evaluate', expr: '0.1+0.2' }, '0.30000000000000004').check!.correct).toBe(true);
    expect(compute({ kind: 'antiderivative', expr: '2x*cos(x^2)', claimed: 'sin(x^2)' }).check!.correct).toBe(true); expect(compute({ kind: 'antiderivative', expr: '2x', claimed: 'x^3' }).check!.correct).toBe(false);
  });
  it('a model answer that is wrong is corrected by calculation; with no model, unreadable questions get a clear message', async () => {
    const r = new ModelRouter(); r.register({ id: 'f:1', provider: 'f', tier: 3, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async () => JSON.stringify({ kind: 'solve', equation: 'x^2 - 7x + 10 = 0', answer: 'x = 2, x = 6', explanation: 'factor' }) });
    const out = await solveMath('find the numbers whose square minus seven times them plus ten is zero', r); expect(out.source).toBe('model-checked'); expect(out.result!.check!.correct).toBe(false); expect(out.result!.answer).toBe('x = 2, x = 5');
    expect((await solveMath('solve x^2 = 9', null)).result!.answer).toBe('x = -3, x = 3'); await expect(solveMath('find the numbers whose square is nine', null)).rejects.toThrow(/form the maths engine can read/);
  });
});
