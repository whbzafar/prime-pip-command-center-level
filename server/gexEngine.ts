/* GEX engine: dealer gamma exposure from a real options chain.
   Everything here is pure maths (unit-tested). Inputs are the contracts the exchange reports (strike, expiry, open interest, bid/ask);
   implied volatility is solved from the quoted price and gamma is computed with Black-Scholes, so no vendor "greeks" are trusted blindly.

   Convention (the one used by SqueezeMetrics / SpotGamma style models): customers are net long calls and net long puts that dealers
   sold, so dealers hold +gamma from calls and -gamma from puts. Open interest does not say who is on which side, so these levels are
   ESTIMATES of hedging pressure, not observed dealer inventory. The page says so too. */

export interface Contract { exp: number; strike: number; type: "C" | "P"; oi: number; bid?: number; ask?: number; last?: number; volume?: number; /** shares per contract (100 for standard US options); adjusted contracts must set this */ mult?: number }
export const RATE = 0.04; // fallback risk-free rate
let rateNow = RATE; // replaced by the live 3-month Treasury bill yield when the server has it
export const getRate = () => rateNow;
export const setRate = (r: number) => { if (Number.isFinite(r) && r >= 0 && r <= 0.12) rateNow = r; };
const YEAR_MS = 365 * 24 * 3600_000;

const SQRT2PI = Math.sqrt(2 * Math.PI);
const pdf = (x: number) => Math.exp(-0.5 * x * x) / SQRT2PI;
function cdf(x: number): number { // Abramowitz-Stegun 7.1.26 via erf, accurate to ~1e-7
  const s = x < 0 ? -1 : 1; const z = Math.abs(x) / Math.SQRT2; const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + s * y);
}
export function bsPrice(S: number, K: number, T: number, v: number, type: "C" | "P", r = rateNow): number {
  const sd = v * Math.sqrt(T); const d1 = (Math.log(S / K) + (r + 0.5 * v * v) * T) / sd; const d2 = d1 - sd; const df = Math.exp(-r * T);
  return type === "C" ? S * cdf(d1) - K * df * cdf(d2) : K * df * cdf(-d2) - S * cdf(-d1);
}
export function bsGamma(S: number, K: number, T: number, v: number, r = rateNow): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0;
  const sd = v * Math.sqrt(T); const d1 = (Math.log(S / K) + (r + 0.5 * v * v) * T) / sd; return pdf(d1) / (S * sd);
}
/** Vanna: change of delta per 1.00 change in volatility. Same value for calls and puts. */
export function bsVanna(S: number, K: number, T: number, v: number, r = rateNow): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0;
  const sd = v * Math.sqrt(T); const d1 = (Math.log(S / K) + (r + 0.5 * v * v) * T) / sd; const d2 = d1 - sd; return -pdf(d1) * d2 / v;
}
/** Charm: change of delta per calendar day as time passes (no dividends). */
export function bsCharmDay(S: number, K: number, T: number, v: number, r = rateNow): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0;
  const sd = v * Math.sqrt(T); const d1 = (Math.log(S / K) + (r + 0.5 * v * v) * T) / sd; const d2 = d1 - sd;
  return (-pdf(d1) * (2 * r * T - d2 * sd) / (2 * T * sd)) / 365;
}

/** Implied volatility by bisection; null when the price is outside what the model can produce. */
export function impliedVol(price: number, S: number, K: number, T: number, type: "C" | "P", r = RATE): number | null {
  const intrinsic = Math.max(0, type === "C" ? S - K * Math.exp(-r * T) : K * Math.exp(-r * T) - S);
  if (!(price > intrinsic + 1e-6) || price < 0.005) return null;
  let lo = 0.01, hi = 4;
  if (bsPrice(S, K, T, hi, type, r) < price) return null;
  for (let i = 0; i < 48; i++) { const mid = (lo + hi) / 2; if (bsPrice(S, K, T, mid, type, r) > price) hi = mid; else lo = mid; }
  const v = (lo + hi) / 2; return v > 0.015 && v < 3.9 ? v : null;
}

/** Quote that can be trusted: mid of a sane two-sided market, otherwise the last trade. */
export function quotePrice(c: Pick<Contract, "bid" | "ask" | "last">): number | null {
  const { bid, ask, last } = c;
  if (bid && ask && bid > 0 && ask >= bid && ask - bid <= Math.max(0.35 * ask, 0.05)) return (bid + ask) / 2;
  return last && last > 0 ? last : null;
}

export const timeTo = (exp: number, now: number) => Math.max((exp - now) / YEAR_MS, 1 / (365 * 24)); // floor at one hour so 0DTE gamma stays finite

/* ---------- Generalized Black-Scholes-Merton with cost of carry b (Haug). b = r for a no-dividend stock, r - q with a dividend yield, r - rf for FX, 0 for a future.
   Carry is not guessed: it is read back from the market's own put-call parity for every expiry (see impliedForward), which is how professional desks do it. ---------- */
const dd = (S: number, K: number, T: number, v: number, b: number) => { const sd = v * Math.sqrt(T); const d1 = (Math.log(S / K) + (b + 0.5 * v * v) * T) / sd; return { d1, d2: d1 - sd, sd }; };
export function gbsPrice(S: number, K: number, T: number, v: number, type: "C" | "P", r: number, b: number): number {
  const { d1, d2 } = dd(S, K, T, v, b); const cf = Math.exp((b - r) * T), df = Math.exp(-r * T);
  return type === "C" ? S * cf * cdf(d1) - K * df * cdf(d2) : K * df * cdf(-d2) - S * cf * cdf(-d1);
}
export function gbsDelta(S: number, K: number, T: number, v: number, type: "C" | "P", r: number, b: number): number {
  const { d1 } = dd(S, K, T, v, b); const cf = Math.exp((b - r) * T); return type === "C" ? cf * cdf(d1) : cf * (cdf(d1) - 1);
}
export function gbsGamma(S: number, K: number, T: number, v: number, r: number, b: number): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0; const { d1, sd } = dd(S, K, T, v, b); return Math.exp((b - r) * T) * pdf(d1) / (S * sd);
}
/** Vega per 1.00 of volatility (divide by 100 for one volatility point). */
export function gbsVega(S: number, K: number, T: number, v: number, r: number, b: number): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0; const { d1 } = dd(S, K, T, v, b); return S * Math.exp((b - r) * T) * pdf(d1) * Math.sqrt(T);
}
export function gbsVanna(S: number, K: number, T: number, v: number, r: number, b: number): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0; const { d1, d2 } = dd(S, K, T, v, b); return -Math.exp((b - r) * T) * pdf(d1) * d2 / v;
}
/** Charm: change of delta per calendar day as time passes (delta decay), including carry. */
export function gbsCharmDay(S: number, K: number, T: number, v: number, type: "C" | "P", r: number, b: number): number {
  if (!(S > 0 && K > 0 && T > 0 && v > 0)) return 0; const { d1 } = dd(S, K, T, v, b); const cf = Math.exp((b - r) * T);
  const dd1dT = (b + 0.5 * v * v) / (v * Math.sqrt(T)) - d1 / (2 * T); const delta = type === "C" ? cf * cdf(d1) : cf * (cdf(d1) - 1);
  return -((b - r) * delta + cf * pdf(d1) * dd1dT) / 365;
}
/** Implied volatility from a quoted price (bisection: slow but cannot diverge). Null when the price is outside what the model can produce. */
export function impliedVolG(price: number, S: number, K: number, T: number, type: "C" | "P", r: number, b: number): number | null {
  const df = Math.exp(-r * T), cf = Math.exp((b - r) * T);
  const intrinsic = Math.max(0, type === "C" ? S * cf - K * df : K * df - S * cf);
  if (!(price > intrinsic + 1e-6) || price < 0.005) return null;
  // the same sums as gbsPrice, with everything that does not depend on the volatility worked out once
  const root = Math.sqrt(T), ln = Math.log(S / K); const at = (v: number) => { const sd = v * root; const d1 = (ln + (b + 0.5 * v * v) * T) / sd; const d2 = d1 - sd; return type === "C" ? S * cf * cdf(d1) - K * df * cdf(d2) : K * df * cdf(-d2) - S * cf * cdf(-d1); };
  let lo = 0.01, hi = 4; if (at(hi) < price) return null;
  for (let i = 0; i < 52; i++) { const mid = (lo + hi) / 2; if (at(mid) > price) hi = mid; else lo = mid; }
  const v = (lo + hi) / 2; return v > 0.015 && v < 3.9 ? v : null;
}
/** Forward price for one expiry from put-call parity: F = K + e^{rT}(C - P), the median of the pairs nearest the money. Null when fewer than 2 good pairs exist. */
export function impliedForward(pairs: { K: number; c: number; p: number }[], S: number, T: number, r: number): number | null {
  const near = pairs.filter((x) => Math.abs(x.K / S - 1) <= 0.06).sort((a, b) => Math.abs(a.K - S) - Math.abs(b.K - S)).slice(0, 7);
  if (near.length < 2) return null;
  const f = near.map((x) => x.K + Math.exp(r * T) * (x.c - x.p)).sort((a, b) => a - b); const m = f[Math.floor(f.length / 2)];
  return m > 0 && Math.abs(m / S - 1) < 0.1 ? m : null;
}

export interface Row { strike: number; call: number; put: number; net: number; abs: number; callOi: number; putOi: number }
export interface GexQuality {
  /** every contract the source returned with open interest */ received: number; eligible: number;
  excluded: { expired: number; beyondWindow: number; outsideBand: number; duplicates: number };
  /** eligible contracts without a usable price or implied volatility (they still count for open interest, Max Pain and the put/call ratio, not for gamma) */ noIv: number;
  oiCoverage: number; ivCoverage: number; ivCoverageByOi: number;
  carry: { expiries: number; fromParity: number; assumedZero: number };
  params: { maxDays: number; band: number; rate: number; contractMultiplier: number; minHours: number };
  flags: string[];
}
export interface ExpiryRow { exp: number; dte: number; net: number; abs: number; oi: number; maxPain: number | null; forward: number | null; carryFromParity: boolean; iv: number | null; contracts: number }
export interface GexResult {
  spot: number; asOf: number; contracts: number; used: number; expiries: ExpiryRow[];
  totalNet: number; totalAbs: number; callGex: number; putGex: number;
  rows: Row[]; profile: { spot: number; net: number }[];
  callWall: number | null; putWall: number | null; flip: number | null; magnet: number | null; maxPain: number | null;
  pcrOi: number; callOi: number; putOi: number; expectedMove: { pct: number; abs: number; dte: number } | null;
  nearTermShare: number; regime: "positive" | "negative" | "neutral"; ivAtm: number | null;
  /** $ change in the dealers' hedge (shares x price) for a 1 volatility-point rise; sign convention as for gamma */ vannaNet: number;
  /** $ change in the dealers' hedge from one calendar day passing */ charmNet: number;
  /** dollar delta and dollar vega of the same book under the classic sign convention */ deltaNet?: number; vegaNet?: number;
  /** every price where aggregate gamma changes sign inside +-15% (the flip shown is the nearest) */ flips?: number[]; flipStatus?: "found" | "multiple" | "none";
  /** the sign of the regime flips within +-1% of price, so it is not a stable reading */ uncertain?: boolean;
  /** net GEX under three transparent open-interest sign assumptions */ scenarios?: { classic: number; customersLong: number; customersShort: number; agree: boolean };
  quality?: GexQuality;
  /** strike x expiry net gamma (first 10 expiries, strikes within +-8%) for the heatmap */ heat?: { exp: number; dte: number; cells: { strike: number; net: number }[] }[];
  /** implied volatility by strike for the nearest two expiries (skew) */ skew?: { exp: number; dte: number; pts: { strike: number; iv: number }[] }[];
}

/** $ gamma exposure for a 1% move in the underlying: gamma x open interest x contract multiplier x spot^2 x 1%. */
const dollar = (gamma: number, oi: number, S: number, mult = 100) => gamma * oi * mult * S * S * 0.01;
const MULT = 100; const MIN_HOURS = 1;

type GexOpts = { maxDays?: number; band?: number };
/** The whole calculation in one go (tests and small lists). */
export function computeGex(all: Contract[], spot: number, now: number, opts: GexOpts = {}): GexResult { const g = gexSteps(all, spot, now, opts); for (;;) { const x = g.next(); if (x.done) return x.value; } }
/** The same calculation in small pieces: visitors who are waiting get their turn in between, so a long option list never holds up the server. */
export async function computeGexGently(all: Contract[], spot: number, now: number, opts: GexOpts = {}): Promise<GexResult> { const g = gexSteps(all, spot, now, opts); for (;;) { const x = g.next(); if (x.done) return x.value; await new Promise<void>((next) => setImmediate(next)); } }

function* gexSteps(all: Contract[], spot: number, now: number, opts: GexOpts): Generator<void, GexResult, void> {
  const maxDays = opts.maxDays ?? 45; const band = opts.band ?? 0.18; const r = rateNow;
  // 1) eligibility, with every exclusion counted (nothing is dropped silently)
  const seen = new Set<string>(); const ex = { expired: 0, beyondWindow: 0, outsideBand: 0, duplicates: 0 }; const cs: Contract[] = [];
  for (const c of all) {
    if (!(c.oi > 0 && c.strike > 0)) continue;
    const dk = `${c.exp}:${c.strike}:${c.type}`; if (seen.has(dk)) { ex.duplicates++; continue; } seen.add(dk);
    if (c.exp <= now - 3600_000) { ex.expired++; continue; }
    if (c.exp - now > maxDays * 86400_000) { ex.beyondWindow++; continue; }
    if (Math.abs(c.strike / spot - 1) > band) { ex.outsideBand++; continue; }
    cs.push(c);
  }
  yield;
  // 2) carry per expiry from put-call parity
  const pairsBy = new Map<number, Map<number, { c?: number; p?: number }>>();
  for (const c of all) { if (c.exp <= now || c.exp - now > maxDays * 86400_000) continue; const q = quotePrice(c); if (q === null) continue; const m = pairsBy.get(c.exp) || pairsBy.set(c.exp, new Map()).get(c.exp)!; const e = m.get(c.strike) || {}; if (c.type === "C") e.c = q; else e.p = q; m.set(c.strike, e); }
  const bBy = new Map<number, { b: number; F: number | null }>(); let fromParity = 0, assumed = 0;
  const expSet = [...new Set(cs.map((c) => c.exp))];
  for (const e of expSet) {
    const T = timeTo(e, now); const m = pairsBy.get(e); const pairs: { K: number; c: number; p: number }[] = [];
    if (m) for (const [K, v] of m) if (v.c !== undefined && v.p !== undefined) pairs.push({ K, c: v.c, p: v.p });
    const F = impliedForward(pairs, spot, T, r); const b = F ? Math.log(F / spot) / T : r;
    if (F && Math.abs(b - r) <= 1) { bBy.set(e, { b, F }); fromParity++; } else { bBy.set(e, { b: r, F: null }); assumed++; }
  }
  const bOf = (e: number) => bBy.get(e)!.b;
  // 3) one implied volatility per expiry+strike, from the out-of-the-money (liquid) side, applied to both sides
  const key = (c: Contract) => `${c.exp}:${c.strike}`; const ivBy = new Map<string, number>(); const groups = new Map<string, Contract[]>();
  for (const c of cs) { const k = key(c); (groups.get(k) || groups.set(k, []).get(k)!).push(c); }
  let turn = 0;
  for (const [k, g] of groups) {
    if (++turn % 250 === 0) yield;
    const first = g[0]; const T = timeTo(first.exp, now); const b = bOf(first.exp); const want = first.strike >= spot ? "C" : "P";
    const ordered = [...g].sort((a, b2) => (a.type === want ? -1 : 1) - (b2.type === want ? -1 : 1));
    for (const c of ordered) { const p = quotePrice(c); if (p === null) continue; const v = impliedVolG(p, spot, c.strike, T, c.type, r, b); if (v !== null) { ivBy.set(k, v); break; } }
  }
  const used = cs.filter((c) => ivBy.has(key(c)));
  const mult = (c: Contract) => c.mult ?? MULT;
  const gammaOf = (c: Contract, S: number) => dollar(gbsGamma(S, c.strike, timeTo(c.exp, now), ivBy.get(key(c))!, r, bOf(c.exp)), c.oi, S, mult(c));
  // 4) aggregation by strike and expiry (classic convention: dealers +gamma from calls, -gamma from puts)
  const byStrike = new Map<number, Row>(); const byExp = new Map<number, { net: number; abs: number; oi: number; n: number }>();
  yield;
  let callOi = 0, putOi = 0, callGex = 0, putGex = 0, vannaNet = 0, charmNet = 0, deltaNet = 0, vegaNet = 0;
  for (const c of used) {
    const v = ivBy.get(key(c))!; const T = timeTo(c.exp, now); const b = bOf(c.exp); const m = mult(c); const g = gammaOf(c, spot);
    const sgn = c.type === "C" ? 1 : -1;
    vannaNet += sgn * gbsVanna(spot, c.strike, T, v, r, b) * 0.01 * c.oi * m * spot; charmNet += sgn * gbsCharmDay(spot, c.strike, T, v, c.type, r, b) * c.oi * m * spot;
    deltaNet += sgn * gbsDelta(spot, c.strike, T, v, c.type, r, b) * c.oi * m * spot; vegaNet += sgn * gbsVega(spot, c.strike, T, v, r, b) * 0.01 * c.oi * m;
    const row = byStrike.get(c.strike) || { strike: c.strike, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    if (c.type === "C") { row.call += g; row.callOi += c.oi; callOi += c.oi; callGex += g; } else { row.put -= g; row.putOi += c.oi; putOi += c.oi; putGex -= g; }
    row.net = row.call + row.put; row.abs = row.call - row.put; byStrike.set(c.strike, row);
    const e = byExp.get(c.exp) || { net: 0, abs: 0, oi: 0, n: 0 }; e.net += c.type === "C" ? g : -g; e.abs += g; e.oi += c.oi; e.n++; byExp.set(c.exp, e);
  }
  // open interest of contracts without a usable price still belongs in the put/call ratio and Max Pain
  for (const c of cs) if (!ivBy.has(key(c))) { if (c.type === "C") callOi += c.oi; else putOi += c.oi; }
  yield;
  const rows = [...byStrike.values()].sort((a, b) => a.strike - b.strike);
  const totalNet = callGex + putGex; const totalAbs = callGex - putGex;
  // 5) gamma profile on a grid of hypothetical prices (volatility and carry held), then every sign change refined by bisection
  // The profile needs the whole book about 200 times, so what does not depend on the price is worked out once per contract (same sums as gammaOf).
  const book = used.map((c) => { const v = ivBy.get(key(c))!, T = timeTo(c.exp, now), b = bOf(c.exp); return { K: c.strike, sd: v * Math.sqrt(T), drift: (b + 0.5 * v * v) * T, cf: Math.exp((b - r) * T), oi: c.oi, m: mult(c), call: c.type === "C" }; });
  const netAt = (S: number) => { let n = 0; for (const c of book) { const g = S > 0 && c.sd > 0 ? dollar(c.cf * pdf((Math.log(S / c.K) + c.drift) / c.sd) / (S * c.sd), c.oi, S, c.m) : 0; n += c.call ? g : -g; } return n; };
  const scan: { spot: number; net: number }[] = []; for (let i = -60; i <= 60; i++) { const S = spot * (1 + i * 0.0025); scan.push({ spot: S, net: netAt(S) }); if (i % 4 === 0) yield; }
  const profile = scan.slice(20, 101); const flips: number[] = [];
  for (let i = 1; i < scan.length; i++) {
    const a = scan[i - 1], c = scan[i]; if (!((a.net < 0 && c.net > 0) || (a.net > 0 && c.net < 0))) continue;
    let lo = a.spot, hi = c.spot, nLo = a.net; for (let k = 0; k < 40; k++) { if (k % 4 === 0) yield; const mid = (lo + hi) / 2; const nm = netAt(mid); if ((nm > 0) === (nLo > 0)) { lo = mid; nLo = nm; } else hi = mid; }
    flips.push((lo + hi) / 2);
  }
  const flip = flips.length ? flips.reduce((m2, x) => (Math.abs(x - spot) < Math.abs(m2 - spot) ? x : m2)) : null;
  const flipStatus: GexResult["flipStatus"] = flips.length === 0 ? "none" : flips.length === 1 ? "found" : "multiple";
  const near = rows.filter((x) => Math.abs(x.strike / spot - 1) <= 0.1);
  const up = near.filter((x) => x.strike >= spot * 0.9995), dn = near.filter((x) => x.strike <= spot * 1.0005);
  const callWall = up.length ? up.reduce((m2, x) => (x.call > m2.call ? x : m2)).strike : null;
  const putWall = dn.length ? dn.reduce((m2, x) => (x.put < m2.put ? x : m2)).strike : null;
  const magnet = near.length ? near.reduce((m2, x) => (x.abs > m2.abs ? x : m2)).strike : null;
  // 6) Max Pain: the strike where total intrinsic value paid to option holders at expiry is smallest. Per expiry, and across all expiries.
  const painOf = (list: Contract[]): number | null => {
    const ks = [...new Set(list.map((c) => c.strike))].sort((a, b2) => a - b2); let best: number | null = null, lowest = Infinity;
    for (const K of ks) { let t = 0; for (const c of list) t += c.oi * mult(c) * (c.type === "C" ? Math.max(0, K - c.strike) : Math.max(0, c.strike - K)); if (t < lowest) { lowest = t; best = K; } }
    return best;
  };
  yield; const maxPain = painOf(cs); yield;
  const ivOfExp = (e: number, c0?: Contract) => { const a = used.filter((c) => c.exp === e).sort((x, y) => Math.abs(x.strike - spot) - Math.abs(y.strike - spot))[0]; return a ? ivBy.get(key(a)) ?? null : (c0 ? null : null); };
  const expiries: ExpiryRow[] = [...byExp.entries()].sort((a, b2) => a[0] - b2[0]).map(([exp, e]) => ({ exp, dte: Math.max(0, Math.round(((exp - now) / 86400_000) * 10) / 10), net: e.net, abs: e.abs, oi: e.oi, maxPain: painOf(cs.filter((c) => c.exp === exp)), forward: bBy.get(exp)?.F ?? null, carryFromParity: !!bBy.get(exp)?.F, iv: ivOfExp(exp), contracts: e.n }));
  // 7) expected move from the at-the-money straddle of the first expiry at least ~12 hours away
  let expectedMove: GexResult["expectedMove"] = null; let ivAtm: number | null = null;
  const firstExp = expiries.find((e) => e.dte >= 0.5) || expiries[0];
  if (firstExp) {
    const atm = used.filter((c) => c.exp === firstExp.exp).sort((a, b2) => Math.abs(a.strike - spot) - Math.abs(b2.strike - spot))[0];
    if (atm) {
      const k = atm.strike; const c = used.find((x) => x.exp === firstExp.exp && x.strike === k && x.type === "C"); const p = used.find((x) => x.exp === firstExp.exp && x.strike === k && x.type === "P");
      const pc = c && quotePrice(c); const pp = p && quotePrice(p); ivAtm = ivBy.get(key(atm)) ?? null;
      if (pc && pp) { const abs = pc + pp; expectedMove = { pct: abs / spot, abs, dte: firstExp.dte }; }
    }
  }
  const nearAbs = expiries.filter((e) => e.dte <= 2).reduce((a, e) => a + e.abs, 0);
  const atSpot = profile[40]?.net ?? totalNet;
  const regime: GexResult["regime"] = Math.abs(atSpot) < 0.04 * totalAbs ? "neutral" : atSpot > 0 ? "positive" : "negative";
  yield;
  const lo1 = netAt(spot * 0.99), hi1 = netAt(spot * 1.01); const uncertain = (lo1 > 0) !== (hi1 > 0) && lo1 !== 0 && hi1 !== 0;
  const scenarios = { classic: totalNet, customersLong: -totalAbs, customersShort: totalAbs, agree: false };
  scenarios.agree = Math.sign(scenarios.customersLong) === Math.sign(scenarios.customersShort); // by construction they are opposite: the sign of the book rests on an assumption open interest cannot confirm
  const withOi = cs.length; const oiAll = cs.reduce((a, c) => a + c.oi, 0); const oiIv = used.reduce((a, c) => a + c.oi, 0);
  const flags: string[] = [];
  if (assumed > 0) flags.push(`${assumed} of ${expSet.length} expiries had no usable put-call parity pair, so zero carry was assumed for them`);
  if (cs.length - used.length > 0) flags.push(`${cs.length - used.length} contracts had no usable price or volatility and are excluded from gamma (still counted for open interest and Max Pain)`);
  if (ex.duplicates) flags.push(`${ex.duplicates} duplicate contracts were removed`);
  if (used.length < 40) flags.push("few priced contracts: treat levels with extra care");
  const quality: GexQuality = {
    received: all.filter((c) => c.oi > 0 && c.strike > 0).length, eligible: cs.length, excluded: ex, noIv: cs.length - used.length,
    oiCoverage: all.length ? cs.length / Math.max(1, all.filter((c) => c.oi > 0 && c.strike > 0).length - ex.duplicates) : 0, ivCoverage: withOi ? used.length / withOi : 0, ivCoverageByOi: oiAll ? oiIv / oiAll : 0,
    carry: { expiries: expSet.length, fromParity, assumedZero: assumed }, params: { maxDays, band, rate: r, contractMultiplier: MULT, minHours: MIN_HOURS }, flags,
  };
  const eList = expiries.slice(0, 10);
  const heat = eList.map((e) => { const m = new Map<number, number>(); for (const c of used) if (c.exp === e.exp && Math.abs(c.strike / spot - 1) <= 0.08) m.set(c.strike, (m.get(c.strike) || 0) + (c.type === "C" ? 1 : -1) * gammaOf(c, spot)); return { exp: e.exp, dte: e.dte, cells: [...m.entries()].sort((a, b2) => a[0] - b2[0]).map(([strike, net]) => ({ strike, net })) }; });
  const skew = eList.slice(0, 2).map((e) => { const pts = [...new Set(used.filter((c) => c.exp === e.exp && Math.abs(c.strike / spot - 1) <= 0.12).map((c) => c.strike))].sort((a, b2) => a - b2).map((k) => ({ strike: k, iv: ivBy.get(`${e.exp}:${k}`)! })); return { exp: e.exp, dte: e.dte, pts }; });
  return { heat, skew, spot, asOf: now, contracts: cs.length, used: used.length, expiries, totalNet, totalAbs, callGex, putGex, rows, profile, callWall, putWall, flip, magnet, maxPain, pcrOi: callOi ? putOi / callOi : 0, callOi, putOi, expectedMove, nearTermShare: totalAbs ? nearAbs / totalAbs : 0, regime, ivAtm, vannaNet, charmNet, deltaNet, vegaNet, flips, flipStatus, uncertain, scenarios, quality };
}

/** Plain-language reading of the numbers (rule based, no invented data). */
export function readout(g: GexResult): { headline: string; bias: string; lines: string[] } {
  const f = (n: number | null) => (n === null ? "n/a" : n >= 1000 ? n.toFixed(0) : n.toFixed(2));
  const lines: string[] = [];
  let headline = "Mixed gamma: no strong dealer-hedging edge right now.";
  let bias = "Neutral";
  if (g.regime === "positive") { headline = "Positive gamma: dealer hedging tends to dampen moves, so price often stays in a range and spikes get faded."; bias = "Range / mean-reversion"; }
  if (g.regime === "negative") { headline = "Negative gamma: dealer hedging tends to amplify moves, so breakouts and sell-offs can travel further."; bias = "Momentum / wider swings"; }
  if (g.flip !== null) { const above = g.spot >= g.flip; lines.push(`Gamma flip ${f(g.flip)}: price is ${above ? "above" : "below"} it by ${Math.abs((g.spot / g.flip - 1) * 100).toFixed(2)}%. ${above ? "Losing this level would move the market toward the negative-gamma side." : "Reclaiming this level would move the market toward the positive-gamma side."}`); }
  if (g.callWall !== null) lines.push(`Call wall ${f(g.callWall)}: the strike with the most call gamma. Price often slows or reverses here in positive gamma; a clean break can speed up.`);
  if (g.putWall !== null) lines.push(`Put wall ${f(g.putWall)}: the strike with the most put gamma. Watch for a bounce or, if it breaks, a faster drop.`);
  if (g.magnet !== null) lines.push(`Biggest gamma strike ${f(g.magnet)}: price tends to gravitate to it into expiry.`);
  if (g.expectedMove) lines.push(`Options imply about ±${(g.expectedMove.pct * 100).toFixed(2)}% (±${f(g.expectedMove.abs)}) by the next expiry (${g.expectedMove.dte} days).`);
  if (Number.isFinite(g.vannaNet) && g.vannaNet !== 0) lines.push(g.vannaNet > 0 ? "Vanna is positive: if implied volatility keeps falling, dealer hedging tends to add buying (a tailwind); a volatility spike would reverse that." : "Vanna is negative: if implied volatility falls, dealer hedging tends to add selling; a volatility spike would add buying pressure.");
  if (Number.isFinite(g.charmNet) && g.charmNet !== 0) lines.push(g.charmNet > 0 ? "Charm is positive: as time passes into expiry, dealer hedging tends to add buying (often felt into weekends and expiry days)." : "Charm is negative: as time passes into expiry, dealer hedging tends to add selling.");
  if (g.nearTermShare > 0.4) lines.push(`${Math.round(g.nearTermShare * 100)}% of the gamma expires within 2 days, so these levels can change fast and reset after expiry.`);
  lines.push("A level is a place to watch, not an entry. Wait for your own confirmation (structure break, rejection, retest) before acting.");
  return { headline, bias, lines };
}

/** Combine several chains that track the same market (for example GLD + IAU for gold) into one picture in the base instrument's price terms.
 *  Each part's strikes are rescaled by base spot / its own spot. Dollar gamma per 1% move is scale-free, so the parts simply add. */
export function mergeGex(parts: GexResult[], base: number): GexResult {
  const grid = new Map<number, Row>(); const f = (r: GexResult) => base / r.spot;
  for (const r of parts) for (const row of r.rows) {
    const k = Math.round(row.strike * f(r) * 2) / 2; const a = grid.get(k) || { strike: k, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    a.call += row.call; a.put += row.put; a.callOi += row.callOi; a.putOi += row.putOi; a.net = a.call + a.put; a.abs = a.call - a.put; grid.set(k, a);
  }
  const rows = [...grid.values()].sort((a, b) => a.strike - b.strike);
  const n = Math.min(...parts.map((p) => p.profile.length));
  const profile = Array.from({ length: n }, (_, i) => ({ spot: base * (1 + (i - 40) * 0.0025), net: parts.reduce((a, p) => a + p.profile[i].net, 0) }));
  let flip: number | null = null; let best = Infinity;
  for (let i = 1; i < profile.length; i++) { const a = profile[i - 1], b = profile[i]; if ((a.net <= 0 && b.net > 0) || (a.net >= 0 && b.net < 0)) { const x = a.spot + (b.spot - a.spot) * (0 - a.net) / (b.net - a.net); if (Math.abs(x - base) < best) { best = Math.abs(x - base); flip = x; } } }
  const near = rows.filter((r) => Math.abs(r.strike / base - 1) <= 0.1);
  const up = near.filter((r) => r.strike >= base * 0.9995), dn = near.filter((r) => r.strike <= base * 1.0005);
  const callWall = up.length ? up.reduce((m, r) => (r.call > m.call ? r : m)).strike : null; const putWall = dn.length ? dn.reduce((m, r) => (r.put < m.put ? r : m)).strike : null;
  const magnet = near.length ? near.reduce((m, r) => (r.abs > m.abs ? r : m)).strike : null;
  let maxPain: number | null = null; let pain = Infinity;
  for (const r of rows) { let t = 0; for (const o of rows) t += o.callOi * Math.max(0, r.strike - o.strike) + o.putOi * Math.max(0, o.strike - r.strike); if (t < pain) { pain = t; maxPain = r.strike; } }
  const exp = new Map<number, ExpiryRow>();
  for (const r of parts) for (const e of r.expiries) { const a = exp.get(e.exp) || { exp: e.exp, dte: e.dte, net: 0, abs: 0, oi: 0, maxPain: null, forward: null, carryFromParity: false, iv: null, contracts: 0 }; a.net += e.net; a.abs += e.abs; a.oi += e.oi; a.contracts += e.contracts; a.iv = a.iv ?? e.iv; exp.set(e.exp, a); }
  const expiries = [...exp.values()].sort((a, b) => a.exp - b.exp);
  const totalNet = parts.reduce((a, p) => a + p.totalNet, 0), totalAbs = parts.reduce((a, p) => a + p.totalAbs, 0);
  const lead = [...parts].sort((a, b) => b.callOi + b.putOi - (a.callOi + a.putOi))[0];
  const em = lead.expectedMove ? { pct: lead.expectedMove.pct, abs: lead.expectedMove.pct * base, dte: lead.expectedMove.dte } : null;
  const callOi = parts.reduce((a, p) => a + p.callOi, 0), putOi = parts.reduce((a, p) => a + p.putOi, 0);
  const nearAbs = expiries.filter((e) => e.dte <= 2).reduce((a, e) => a + e.abs, 0); const atSpot = profile[40]?.net ?? totalNet;
  return { spot: base, asOf: Math.max(...parts.map((p) => p.asOf)), contracts: parts.reduce((a, p) => a + p.contracts, 0), used: parts.reduce((a, p) => a + p.used, 0), expiries, totalNet, totalAbs, callGex: parts.reduce((a, p) => a + p.callGex, 0), putGex: parts.reduce((a, p) => a + p.putGex, 0), rows, profile, callWall, putWall, flip, magnet, maxPain, pcrOi: callOi ? putOi / callOi : 0, callOi, putOi, expectedMove: em, nearTermShare: totalAbs ? nearAbs / totalAbs : 0, regime: Math.abs(atSpot) < 0.04 * totalAbs ? "neutral" : atSpot > 0 ? "positive" : "negative", ivAtm: lead.ivAtm, vannaNet: parts.reduce((a, p) => a + (p.vannaNet || 0), 0), charmNet: parts.reduce((a, p) => a + (p.charmNet || 0), 0),
    deltaNet: parts.reduce((a, p) => a + (p.deltaNet || 0), 0), vegaNet: parts.reduce((a, p) => a + (p.vegaNet || 0), 0),
    scenarios: { classic: totalNet, customersLong: -totalAbs, customersShort: totalAbs, agree: false },
    uncertain: parts.some((p) => p.uncertain) || undefined, flipStatus: flip === null ? "none" : "found",
    quality: lead.quality ? { ...lead.quality, eligible: parts.reduce((a, p) => a + (p.quality?.eligible || 0), 0), received: parts.reduce((a, p) => a + (p.quality?.received || 0), 0), noIv: parts.reduce((a, p) => a + (p.quality?.noIv || 0), 0), flags: [...new Set(parts.flatMap((p) => p.quality?.flags || []))].concat("combined from several chains: strikes rescaled by spot ratio (an approximation of the ETF-to-spot link)") } : undefined };
}
