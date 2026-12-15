/**
 * STRATEGY SPEC — one validated description of a trading idea that every Prime Agent tool shares:
 * the screen reader produces it, the Pine Script generator prints it, the backtester runs it.
 * Anything not expressible here is handled by free-form Pine writing (pineWriter) instead.
 */
export type PriceName = 'open' | 'high' | 'low' | 'close' | 'volume' | 'hl2' | 'hlc3' | 'ohlc4';
export type IndKind = 'sma' | 'ema' | 'rsi' | 'atr' | 'macd' | 'bb' | 'stoch' | 'adx' | 'highest' | 'lowest' | 'volsma';
export interface Indicator {
  id: string; kind: IndKind; output?: string; length?: number; source?: PriceName;
  mult?: number; fast?: number; slow?: number; signal?: number; smooth?: number; dSmooth?: number;
}
export type Operand = { ind: string; ago?: number } | { price: PriceName; ago?: number } | { value: number };
export type CmpOp = '>' | '<' | '>=' | '<=' | 'crosses_above' | 'crosses_below';
export interface Condition { left: Operand; op: CmpOp; right: Operand }
export interface StopRule { type: 'atr' | 'percent' | 'points'; value: number; atr?: string }
export interface TargetRule { type: 'rr' | 'atr' | 'percent' | 'points'; value: number; atr?: string }
export interface StrategySpec {
  name: string; kind: 'strategy' | 'indicator'; direction: 'long' | 'short' | 'both';
  indicators: Indicator[]; longEntry: Condition[]; shortEntry: Condition[]; longExit: Condition[]; shortExit: Condition[];
  stop?: StopRule; target?: TargetRule; sizePercent: number; session?: { startHour: number; endHour: number };
  /** things the person did not show or say, filled with a default and listed so they can be corrected */
  assumptions: string[]; notes?: string;
}

export const RESERVED = new Set(['open', 'high', 'low', 'close', 'volume', 'time', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'na', 'true', 'false', 'and', 'or', 'not', 'if', 'else', 'for', 'to', 'by', 'in', 'while', 'switch', 'var', 'varip', 'import', 'export', 'method', 'type', 'enum', 'int', 'float', 'bool', 'string', 'color', 'line', 'label', 'box', 'table', 'array', 'map', 'matrix', 'ta', 'math', 'str', 'strategy', 'input', 'plot', 'hline', 'alert', 'log', 'request', 'syminfo', 'timeframe', 'session', 'barstate', 'bar_index', 'dayofweek', 'month', 'year', 'hour', 'minute', 'second', 'indicator', 'library', 'continue', 'break', 'series', 'simple', 'const', 'nz', 'fixnan', 'timestamp', 'time_close', 'last_bar_index',
  // names the Pine generator creates itself
  'stopnow', 'tpnow', 'rr', 'stopdist', 'tpdist', 'insession', 'sessioninput', 'longsignal', 'shortsignal', 'longexit', 'shortexit', 'stop_mult', 'stop_pct', 'stop_pts', 'target_mult', 'target_pct', 'target_pts']);
const KINDS: IndKind[] = ['sma', 'ema', 'rsi', 'atr', 'macd', 'bb', 'stoch', 'adx', 'highest', 'lowest', 'volsma'];
const OUTPUTS: Partial<Record<IndKind, string[]>> = { macd: ['line', 'signal', 'hist'], bb: ['upper', 'mid', 'lower'], stoch: ['k', 'd'], adx: ['adx', 'plus', 'minus'] };
const PRICES: PriceName[] = ['open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4'];
const OPS: CmpOp[] = ['>', '<', '>=', '<=', 'crosses_above', 'crosses_below'];
export const PRICE_ONLY_OVERLAY: IndKind[] = ['sma', 'ema', 'bb', 'highest', 'lowest'];

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const int = (x: unknown, lo: number, hi: number, d: number) => (isNum(x) && Number.isInteger(x) && x >= lo && x <= hi ? x : d);

function operand(o: any, ids: Set<string>, path: string, err: string[]): Operand | null {
  if (!o || typeof o !== 'object') { err.push(`${path}: missing`); return null; }
  const ago = o.ago === undefined ? undefined : int(o.ago, 0, 50, -1);
  if (ago === -1) { err.push(`${path}.ago must be a whole number from 0 to 50`); return null; }
  if (typeof o.ind === 'string') { if (!ids.has(o.ind)) { err.push(`${path}: unknown indicator "${o.ind}"`); return null; } return ago ? { ind: o.ind, ago } : { ind: o.ind }; }
  if (typeof o.price === 'string') { if (!PRICES.includes(o.price as PriceName)) { err.push(`${path}: unknown price "${o.price}"`); return null; } return ago ? { price: o.price as PriceName, ago } : { price: o.price as PriceName }; }
  if (isNum(o.value)) return { value: o.value };
  err.push(`${path}: needs ind, price or value`); return null;
}
function conds(list: any, ids: Set<string>, path: string, err: string[]): Condition[] {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) { err.push(`${path}: must be a list`); return []; }
  if (list.length > 8) err.push(`${path}: at most 8 conditions`);
  const out: Condition[] = [];
  list.slice(0, 8).forEach((c, i) => {
    const p = `${path}[${i}]`; if (!c || !OPS.includes(c.op)) { err.push(`${p}.op must be one of ${OPS.join(', ')}`); return; }
    const l = operand(c.left, ids, `${p}.left`, err), r = operand(c.right, ids, `${p}.right`, err);
    if (l && r) { if ('value' in l && 'value' in r) err.push(`${p}: compares two fixed numbers`); else out.push({ left: l, op: c.op, right: r }); }
  });
  return out;
}

export interface SpecResult { ok: boolean; spec?: StrategySpec; errors: string[] }
export function validateSpec(input: any): SpecResult {
  const err: string[] = []; const s = input;
  if (!s || typeof s !== 'object') return { ok: false, errors: ['The spec must be an object.'] };
  const name = typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 60).replace(/["\\\n\r]/g, '') : 'Prime Strategy';
  const kind = s.kind === 'indicator' ? 'indicator' : 'strategy';
  const direction = ['long', 'short', 'both'].includes(s.direction) ? s.direction : 'both';
  const inds: Indicator[] = []; const ids = new Set<string>();
  if (!Array.isArray(s.indicators)) err.push('indicators must be a list (it can be empty if the rules use price only)');
  else if (s.indicators.length > 12) err.push('At most 12 indicators.');
  for (const [i, x] of (Array.isArray(s.indicators) ? s.indicators.slice(0, 12) : []).entries()) {
    const p = `indicators[${i}]`;
    if (!x || typeof x.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(x.id)) { err.push(`${p}.id must be 1-24 letters, digits or _ and start with a letter`); continue; }
    if (RESERVED.has(x.id.toLowerCase()) || /^(long|short)_[cx]\d+$/i.test(x.id)) { err.push(`${p}.id "${x.id}" is a reserved Pine word; pick another`); continue; }
    if (ids.has(x.id)) { err.push(`${p}.id "${x.id}" is used twice`); continue; }
    if (!KINDS.includes(x.kind)) { err.push(`${p}.kind must be one of ${KINDS.join(', ')}`); continue; }
    const k = x.kind as IndKind; const outs = OUTPUTS[k]; const out = outs ? (outs.includes(x.output) ? x.output : outs[0]) : undefined;
    const ind: Indicator = { id: x.id, kind: k };
    if (out) ind.output = out;
    if (k === 'macd') { ind.fast = int(x.fast, 2, 200, 12); ind.slow = int(x.slow, 3, 400, 26); ind.signal = int(x.signal, 1, 100, 9); if (ind.fast >= ind.slow) { err.push(`${p}: MACD fast must be below slow`); continue; } ind.source = PRICES.includes(x.source) ? x.source : 'close'; }
    else {
      ind.length = int(x.length, 1, 500, k === 'rsi' || k === 'atr' || k === 'adx' ? 14 : k === 'bb' || k === 'stoch' || k === 'volsma' ? 20 : k === 'highest' || k === 'lowest' ? 20 : 20);
      if (['sma', 'ema', 'rsi', 'bb', 'highest', 'lowest'].includes(k)) ind.source = PRICES.includes(x.source) && x.source !== 'volume' ? x.source : (k === 'highest' ? 'high' : k === 'lowest' ? 'low' : 'close');
      if (k === 'bb') ind.mult = isNum(x.mult) && x.mult > 0 && x.mult <= 10 ? x.mult : 2;
      if (k === 'stoch') { ind.smooth = int(x.smooth, 1, 50, 3); ind.dSmooth = int(x.dSmooth, 1, 50, 3); }
    }
    ids.add(ind.id); inds.push(ind);
  }
  const SUFFIX = ['len', 'fast', 'slow', 'sig', 'k', 'mid', 'up', 'lo', 'sm', 'dsm', 'p', 'm', 'a', 's', 'h'];
  for (const x of inds) for (const y of inds) if (x !== y && SUFFIX.some((sfx) => x.id.toLowerCase() === `${y.id.toLowerCase()}_${sfx}`)) err.push(`indicator id "${x.id}" clashes with a name made from "${y.id}"; rename one`);
  const longEntry = conds(s.longEntry, ids, 'longEntry', err), shortEntry = conds(s.shortEntry, ids, 'shortEntry', err);
  const longExit = conds(s.longExit, ids, 'longExit', err), shortExit = conds(s.shortExit, ids, 'shortExit', err);
  if (direction !== 'short' && !longEntry.length) err.push('A long side needs at least one entry condition (longEntry).');
  if (direction !== 'long' && !shortEntry.length) err.push('A short side needs at least one entry condition (shortEntry).');
  let stop: StopRule | undefined, target: TargetRule | undefined;
  const atrOf = (v: any) => (typeof v === 'string' && inds.some((i) => i.id === v && i.kind === 'atr') ? v : inds.find((i) => i.kind === 'atr')?.id);
  if (s.stop) {
    if (!['atr', 'percent', 'points'].includes(s.stop.type) || !isNum(s.stop.value) || s.stop.value <= 0) err.push('stop needs type (atr, percent or points) and a value above 0');
    else if (s.stop.type === 'atr') { const a = atrOf(s.stop.atr); if (!a) err.push('An ATR stop needs an indicator of kind "atr" in the list.'); else stop = { type: 'atr', value: s.stop.value, atr: a }; }
    else stop = { type: s.stop.type, value: s.stop.value };
  }
  if (s.target) {
    if (!['rr', 'atr', 'percent', 'points'].includes(s.target.type) || !isNum(s.target.value) || s.target.value <= 0) err.push('target needs type (rr, atr, percent or points) and a value above 0');
    else if (s.target.type === 'atr') { const a = atrOf(s.target.atr); if (!a) err.push('An ATR target needs an indicator of kind "atr" in the list.'); else target = { type: 'atr', value: s.target.value, atr: a }; }
    else if (s.target.type === 'rr' && !stop) err.push('A risk:reward target needs a stop.');
    else target = { type: s.target.type, value: s.target.value };
  }
  if (kind === 'strategy' && !stop) err.push('A strategy needs a stop-loss. Prime Agent does not generate strategies without one.');
  let session: StrategySpec['session'];
  if (s.session) { if (isNum(s.session.startHour) && isNum(s.session.endHour) && Number.isInteger(s.session.startHour) && Number.isInteger(s.session.endHour) && s.session.startHour >= 0 && s.session.startHour <= 23 && s.session.endHour >= 0 && s.session.endHour <= 24 && s.session.startHour !== s.session.endHour) session = { startHour: s.session.startHour, endHour: s.session.endHour }; else err.push('session needs whole-number startHour (0-23) and endHour (0-24), different from each other (UTC)'); }
  const sizePercent = isNum(s.sizePercent) && s.sizePercent > 0 && s.sizePercent <= 100 ? s.sizePercent : 10;
  const assumptions = Array.isArray(s.assumptions) ? s.assumptions.filter((a: unknown) => typeof a === 'string').map((a: string) => a.slice(0, 200)).slice(0, 12) : [];
  if (err.length) return { ok: false, errors: err };
  return { ok: true, errors: [], spec: { name, kind, direction, indicators: inds, longEntry, shortEntry, longExit, shortExit, stop, target, sizePercent, session, assumptions, notes: typeof s.notes === 'string' ? s.notes.slice(0, 600) : undefined } };
}

/** JSON schema handed to models that must return a spec (used by the screen reader). */
export const SPEC_PROMPT = `StrategySpec JSON:
{"name":str,"kind":"strategy"|"indicator","direction":"long"|"short"|"both",
 "indicators":[{"id":"ema_fast","kind":"sma|ema|rsi|atr|macd|bb|stoch|adx|highest|lowest|volsma","output":"(macd: line|signal|hist; bb: upper|mid|lower; stoch: k|d; adx: adx|plus|minus)","length":int,"source":"close|open|high|low|hl2|hlc3|ohlc4","mult":num(bb),"fast":int,"slow":int,"signal":int(macd),"smooth":int,"dSmooth":int(stoch)}],
 "longEntry":[Condition], "shortEntry":[Condition], "longExit":[Condition], "shortExit":[Condition],
 "stop":{"type":"atr|percent|points","value":num,"atr":"id of an atr indicator"},
 "target":{"type":"rr|atr|percent|points","value":num,"atr":"id"},
 "sizePercent":num(1-100), "session":{"startHour":0-23,"endHour":1-24 (UTC)}, "assumptions":[str], "notes":str}
Condition: {"left":Operand,"op":">|<|>=|<=|crosses_above|crosses_below","right":Operand}
Operand: {"ind":"<indicator id>","ago":0-50} | {"price":"open|high|low|close|volume|hl2|hlc3|ohlc4","ago":0-50} | {"value":number}
All entry conditions in a list must be true together (AND). Exit lists close an open trade when all are true.`;
