/**
 * PINE LINT — a static checker for Pine Script v6 aimed at the mistakes generated code actually makes (v4/v5 leftovers, removed
 * parameters, bad indentation, undeclared names, implicit bool casts, limits). It is NOT TradingView's compiler: "no errors" means
 * "none of the known mistakes were found", and the script still has to be pasted into the Pine Editor to confirm it compiles.
 * Errors are things TradingView rejects. Warnings are things that are probably wrong or risky.
 */
export interface Finding { line: number; rule: string; message: string; fix?: string }
export interface LintReport { ok: boolean; errors: Finding[]; warnings: Finding[]; stats: { lines: number; plots: number; kind: 'strategy' | 'indicator' | 'library' | 'unknown'; version: number | null }; notCompiledByTradingView: true }

const NS_MEMBERS: Record<string, string[]> = {
  ta: 'accdist alma atr barssince bb bbw cci change cmo cog correlation cross crossover crossunder cum dmi ema falling highest highestbars hma iii kc kcw linreg lowest lowestbars macd max median mfi min mode mom nvi obv percentile_linear_interpolation percentile_nearest_rank percentrank pvi pvt range rising rma roc rsi sar sma stdev stoch supertrend swma tr tsi valuewhen variance vwap vwma wad wma wpr'.split(' '),
  math: 'abs acos asin atan avg ceil cos exp floor log log10 max min pow random round round_to_mintick sign sin sqrt sum tan todegrees toradians pi e phi rphi'.split(' '),
  input: 'int float bool string color source symbol timeframe time price session text_area enum'.split(' '),
};
const NAMESPACES = new Set(['ta', 'math', 'str', 'array', 'matrix', 'map', 'strategy', 'input', 'color', 'request', 'syminfo', 'timeframe', 'barstate', 'session', 'line', 'label', 'box', 'table', 'chart', 'log', 'runtime', 'alert', 'display', 'plot', 'hline', 'shape', 'location', 'size', 'extend', 'format', 'currency', 'dayofweek', 'xloc', 'yloc', 'text', 'font', 'position', 'scale', 'order', 'adjustment', 'backadjustment', 'settlement_as_close', 'splits', 'dividends', 'earnings', 'ticker', 'polyline', 'linefill', 'chart', 'math', 'barmerge', 'label', 'linestyle']);
const GLOBAL_FUNCS = new Set(['indicator', 'strategy', 'library', 'plot', 'plotshape', 'plotchar', 'plotarrow', 'plotcandle', 'plotbar', 'hline', 'fill', 'bgcolor', 'barcolor', 'alertcondition', 'alert', 'nz', 'na', 'fixnan', 'int', 'float', 'bool', 'string', 'color', 'time', 'time_close', 'timestamp', 'hour', 'minute', 'second', 'year', 'month', 'dayofmonth', 'dayofweek', 'weekofyear', 'input', 'max_bars_back', 'bool', 'if', 'for', 'while', 'switch']);
const BUILTIN_VARS = new Set(['open', 'high', 'low', 'close', 'volume', 'time', 'time_close', 'time_tradingday', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'bar_index', 'last_bar_index', 'last_bar_time', 'na', 'true', 'false', 'timenow', 'ask', 'bid', 'dayofweek', 'dayofmonth', 'month', 'year', 'hour', 'minute', 'second', 'weekofyear', 'na']);
const KEYWORDS = new Set(['if', 'else', 'for', 'to', 'by', 'in', 'while', 'switch', 'var', 'varip', 'import', 'export', 'as', 'and', 'or', 'not', 'method', 'type', 'enum', 'int', 'float', 'bool', 'string', 'color', 'series', 'simple', 'const', 'continue', 'break', 'true', 'false', 'array', 'matrix', 'map', 'line', 'label', 'box', 'table', 'linefill', 'polyline', 'chart']);
const TA_BARE = ['sma', 'ema', 'rma', 'wma', 'vwma', 'hma', 'rsi', 'atr', 'stoch', 'macd', 'crossover', 'crossunder', 'cross', 'highest', 'lowest', 'stdev', 'change', 'cci', 'mfi', 'obv', 'bb', 'swma', 'valuewhen', 'barssince', 'mom', 'roc', 'cum', 'sar', 'supertrend', 'tr', 'dmi', 'linreg', 'pivothigh', 'pivotlow', 'highestbars', 'lowestbars', 'falling', 'rising', 'correlation', 'percentrank', 'wpr', 'variance', 'cmo', 'tsi', 'alma', 'vwap'];
const MATH_BARE = ['abs', 'sqrt', 'pow', 'log', 'exp', 'floor', 'ceil', 'round', 'sign', 'sin', 'cos', 'tan', 'avg', 'sum', 'max', 'min', 'random'];

/** blanks comments and string contents but keeps columns, so messages can point at the right line */
function strip(line: string): string {
  let out = '', i = 0, q: string | null = null;
  while (i < line.length) {
    const ch = line[i];
    if (q) { if (ch === '\\') { out += '  '; i += 2; continue; } if (ch === q) { q = null; out += ch; } else out += ' '; i++; continue; }
    if (ch === '"' || ch === "'") { q = ch; out += ch; i++; continue; }
    if (ch === '/' && line[i + 1] === '/') break;
    out += ch; i++;
  }
  return out;
}

function endsInsideString(line: string): boolean {
  let q: string | null = null;
  for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '\\') i++; else if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === '/' && line[i + 1] === '/') return false; }
  return q !== null;
}

export function lintPine(code: string): LintReport {
  const errors: Finding[] = [], warnings: Finding[] = [];
  const E = (line: number, rule: string, message: string, fix?: string) => errors.push({ line, rule, message, fix });
  const W = (line: number, rule: string, message: string, fix?: string) => warnings.push({ line, rule, message, fix });
  const raw = code.replace(/\r/g, '').split('\n'); const lines = raw.map(strip);
  let version: number | null = null, declLine = 0; let kind = 'unknown' as LintReport['stats']['kind'];
  const firstCode = lines.findIndex((l) => l.trim() !== '');
  const vm = raw.slice(0, 12).map((l) => l.match(/^\s*\/\/\s*@version\s*=\s*(\d+)/)).find(Boolean);
  if (!vm) E(1, 'version', 'Missing //@version=6 on the first lines.', 'Add //@version=6 as the first line.');
  else { version = Number(vm[1]); if (version !== 6) E(1, 'version', `//@version=${version} is not v6. Prime Agent writes v6; v5 scripts need the v6 changes (no when=, ta. prefixes, explicit bools).`, 'Use //@version=6 and fix what this report lists.'); }

  // balance of brackets and quotes over the whole file (Pine strings never span lines)
  let depth = { '(': 0, '[': 0 }; raw.forEach((l, n) => {
    if (endsInsideString(l)) E(n + 1, 'quote', 'Unclosed string quote on this line.');
    for (const ch of lines[n]) { if (ch === '(') depth['(']++; if (ch === ')') depth['(']--; if (ch === '[') depth['[']++; if (ch === ']') depth['[']--; }
  });
  if (depth['('] !== 0) E(raw.length, 'brackets', `Unbalanced parentheses (${depth['('] > 0 ? 'missing )' : 'extra )'}).`);
  if (depth['['] !== 0) E(raw.length, 'brackets', `Unbalanced square brackets (${depth['['] > 0 ? 'missing ]' : 'extra ]'}).`);

  // declaration
  lines.forEach((l, n) => { const m = l.match(/^\s*(indicator|strategy|library)\s*\(/); if (m && !declLine) { declLine = n + 1; kind = m[1] as typeof kind; } });
  if (!declLine) E(1, 'declaration', 'No indicator(), strategy() or library() declaration.', 'Add indicator("Name", overlay = true) or strategy("Name", overlay = true) after the version line.');
  else { const pre = lines.slice(0, declLine - 1).find((l) => l.trim() !== '' && !/^\s*import\s/.test(l)); if (pre) E(declLine, 'declaration', 'The indicator()/strategy() call must come before any other code.'); }
  if (lines.filter((l) => /^\s*(indicator|strategy|library)\s*\(/.test(l)).length > 1) E(declLine, 'declaration', 'More than one script declaration.');
  const usesStrategy = lines.some((l) => /(^|[^\w.])strategy\.(entry|exit|order|close|close_all)\s*\(/.test(l));
  if (kind === 'indicator' && usesStrategy) E(declLine, 'strategy-in-indicator', 'strategy.entry/exit/order/close can only be used in a strategy() script, not in indicator().', 'Change indicator( to strategy( or remove the order calls.');
  if (kind === 'strategy' && !usesStrategy) W(declLine, 'no-orders', 'This strategy never places an order (strategy.entry/order), so it will show no trades.');

  // declared names
  const declared = new Set<string>(['_']); const funcs = new Set<string>(); const types = { numeric: new Set<string>() };
  const scopeSeen = new Map<string, number>(); let hasUserTypes = false;
  lines.forEach((l, n) => {
    if (/^\s*(type|enum)\s+\w+/.test(l) || /^\s*import\s/.test(l)) hasUserTypes = true;
    let m = l.match(/^\s*(?:export\s+)?(?:method\s+)?([A-Za-z_]\w*)\s*\(([^)]*)\)\s*=>/);
    if (m) { funcs.add(m[1]); m[2].split(',').forEach((p) => { const nm = p.trim().split(/\s+/).pop()?.split('=')[0].trim(); if (nm) declared.add(nm); }); return; }
    m = l.match(/^\s*\[([^\]]+)\]\s*=/); if (m) { m[1].split(',').forEach((x) => declared.add(x.trim())); return; }
    m = l.match(/^\s*for\s+\[?\s*([A-Za-z_]\w*)(?:\s*,\s*([A-Za-z_]\w*))?\s*\]?\s*(?:=|in)\b/); if (m) { declared.add(m[1]); if (m[2]) declared.add(m[2]); }
    m = l.match(/^(\s*)(?:(?:var|varip)\s+)?(?:(int|float|bool|string|color)\s+|(?:series|simple|const)\s+\w+\s+|[A-Za-z_]\w*(?:<[^>]*>)?\s+)?([A-Za-z_]\w*)\s*(:=|=)(?!=)/);
    if (m && !/^\s*(if|for|while|switch|else)\b/.test(l)) {
      const [, ind, ty, name, op] = m; if (KEYWORDS.has(name) && name !== 'int') return;
      if (op === ':=') { if (!declared.has(name)) E(n + 1, 'reassign-undeclared', `"${name}" is reassigned with := before it is declared with =.`, `Declare it first: float ${name} = na`); }
      else { declared.add(name); if (ty === 'int' || ty === 'float') types.numeric.add(name); if (ind.length === 0) { if (scopeSeen.has(name) && !/^\s*var/.test(l)) E(n + 1, 'redeclare', `"${name}" is already declared on line ${scopeSeen.get(name)}. Use := to change it, or pick another name.`); scopeSeen.set(name, n + 1); } }
    }
  });

  // per-line rules
  let plots = 0;
  lines.forEach((l, n) => {
    const ln = n + 1; if (!l.trim()) return;
    if (/\bwhen\s*=/.test(l) && /strategy\.(entry|exit|order|close|close_all|cancel|cancel_all)\s*\(/.test(l)) E(ln, 'when-removed', 'The when= parameter was removed in v6 and fails to compile.', 'Wrap the call in an if block: if cond \\n    strategy.entry(...)');
    if (/(^|[^\w.])study\s*\(/.test(l)) E(ln, 'study', 'study() was removed. Use indicator().');
    if (/(^|[^\w.])security\s*\(/.test(l)) E(ln, 'security', 'security() was replaced by request.security().');
    if (/\btransp\s*=/.test(l)) E(ln, 'transp', 'The transp= parameter was removed. Use color.new(color, transparency).');
    if (/(^|[^\w.])(tickerid|resolution|isintraday)\b(?!\s*=)/.test(l) && !declared.has((l.match(/(tickerid|resolution|isintraday)/) || [''])[0])) E(ln, 'old-builtin', 'Old built-in name. Use syminfo.tickerid / timeframe.period / timeframe.isintraday.');
    if (/\biff\s*\(/.test(l)) E(ln, 'iff', 'iff() was removed. Use the ternary operator: cond ? a : b.');
    for (const f of TA_BARE) { const re = new RegExp(`(^|[^\\w.])${f}\\s*\\(`); if (re.test(l) && !funcs.has(f) && !declared.has(f)) E(ln, 'ta-prefix', `${f}( needs the ta. prefix in v6.`, `ta.${f}(`); }
    for (const f of MATH_BARE) { const re = new RegExp(`(^|[^\\w.])${f}\\s*\\(`); if (re.test(l) && !funcs.has(f) && !declared.has(f)) E(ln, 'math-prefix', `${f}( needs the math. prefix in v6.`, `math.${f}(`); }
    if (/(==|!=)\s*na\b|\bna\s*(==|!=)/.test(l)) E(ln, 'na-compare', 'Comparing to na with == or != never works. Use na(x) or not na(x).');
    if (/strategy\.exit\s*\(/.test(l) && /\b(profit|limit)\s*=/.test(l) && /\b(profit|limit)\s*=/.test(l.replace(/\bprofit\s*=[^,)]*/, '')) ) W(ln, 'exit-both', 'strategy.exit with both profit= and limit= (or loss= and stop=): v6 evaluates both and uses whichever the price reaches first.');
    if (/lookahead\s*=\s*barmerge\.lookahead_on/.test(l)) W(ln, 'repaint', 'lookahead_on can show future data on historical bars, which makes backtests look better than reality.');
    plots += (l.match(/(^|[^\w.])(plot|plotshape|plotchar|plotarrow|plotcandle|plotbar)\s*\(/g) || []).length;
    // implicit numeric -> bool
    const ifm = l.match(/^\s*(?:else\s+)?if\s+([A-Za-z_]\w*)\s*$/); if (ifm && (types.numeric.has(ifm[1]) || ['bar_index', 'volume', 'close', 'open', 'high', 'low', 'time'].includes(ifm[1]))) E(ln, 'implicit-bool', `"${ifm[1]}" is a number; v6 no longer converts numbers to bool.`, `if ${ifm[1]} != 0   (or an explicit comparison)`);
    if (/\t/.test(l.match(/^\s*/)![0]) && / /.test(l.match(/^\s*/)![0])) W(ln, 'mixed-indent', 'Tabs and spaces are mixed in the indentation.');
  });
  if (plots > 64) E(1, 'plot-limit', `${plots} plot calls; TradingView allows at most 64 per script.`);
  if ((lines.join('\n').match(/request\.security\s*\(/g) || []).length > 40) E(1, 'security-limit', 'More than 40 request.* calls; TradingView allows 40.');

  // blocks: indentation
  for (let n = 0; n < lines.length; n++) {
    const l = lines[n]; if (!l.trim()) continue;
    const starts = /^\s*(?:else\s+if\b.*|if\b.*|else|for\b.*|while\b.*|switch\b.*)$/.test(l) || /=>\s*$/.test(l);
    if (!starts) continue;
    const next = lines.findIndex((x, k) => k > n && x.trim() !== ''); if (next < 0) { E(n + 1, 'empty-block', 'This block has no body.'); continue; }
    const ind = (s: string) => (s.match(/^(\s*)/)![1].replace(/\t/g, '    ')).length; const here = ind(l), body = ind(lines[next]);
    if (body <= here) { if (!/=>\s*\S/.test(l)) E(n + 1, 'empty-block', 'This block has no indented body.'); continue; }
    if (body % 4 !== 0) E(next + 1, 'indent', `Block bodies must be indented by 4 spaces (or a tab); this line uses ${body}. Pine reads other widths as a wrapped line.`, 'Indent with 4 spaces.');
  }

  // unknown names (warnings only: the builtin list is large but not infinite)
  if (!hasUserTypes) {
    const seen = new Set<string>();
    lines.forEach((l, n) => {
      const code = l.replace(/"[^"]*"|'[^']*'/g, '""'); const re = /(?<![\w.#])([A-Za-z_]\w*)/g; let m: RegExpExecArray | null;
      while ((m = re.exec(code))) {
        const name = m[1]; const after = (code.slice(re.lastIndex).match(/^\s*(==|=|\(|\.)/) || [])[1] || '';
        if (KEYWORDS.has(name) || BUILTIN_VARS.has(name) || declared.has(name) || funcs.has(name) || NAMESPACES.has(name)) continue;
        if (after === '=') continue;                                           // named argument
        if (after === '(' && GLOBAL_FUNCS.has(name)) continue;
        if (/^[A-Z]/.test(name)) continue;
        if (seen.has(name)) continue; seen.add(name); W(n + 1, 'unknown-name', `"${name}" is not declared in this script and is not a known built-in. Check the spelling.`);
      }
    });
    lines.forEach((l, n) => { for (const m of l.matchAll(/(^|[^\w.])(ta|math|input)\.([A-Za-z_]\w*)/g)) { const list = NS_MEMBERS[m[2]]; if (list && !list.includes(m[3])) W(n + 1, 'unknown-member', `${m[2]}.${m[3]} is not a function I recognise in v6. Check the TradingView reference.`); } });
  }
  return { ok: errors.length === 0, errors, warnings, stats: { lines: raw.length, plots, kind, version }, notCompiledByTradingView: true };
}

/** Safe mechanical upgrades only (version, study, prefixes, security, transp). Returns what changed. when= is NOT auto-fixed: it needs a human-checked if block. */
export function upgradeToV6(code: string): { code: string; changes: string[] } {
  let c = code.replace(/\r/g, ''); const changes: string[] = [];
  const rep = (re: RegExp, to: string | ((...a: string[]) => string), msg: string) => { const before = c; c = c.replace(re, to as any); if (c !== before) changes.push(msg); };
  rep(/^(\s*)\/\/\s*@version\s*=\s*[1-5]\b/m, '$1//@version=6', 'version set to 6');
  rep(/(^|[^\w.])study\s*\(/g, '$1indicator(', 'study( -> indicator(');
  rep(/(^|[^\w.])security\s*\(/g, '$1request.security(', 'security( -> request.security(');
  rep(/,\s*transp\s*=\s*\d+/g, '', 'removed transp=');
  const lines = c.split('\n'); const own = new Set<string>(); for (const l of lines) { const m = l.match(/^\s*([A-Za-z_]\w*)\s*\(.*\)\s*=>/) || l.match(/^\s*(?:(?:var|int|float|bool|string)\s+)*([A-Za-z_]\w*)\s*=/); if (m) own.add(m[1]); }
  for (const f of TA_BARE) if (!own.has(f)) rep(new RegExp(`(^|[^\\w.])${f}(\\s*\\()`, 'gm'), `$1ta.${f}$2`, `${f}( -> ta.${f}(`);
  for (const f of MATH_BARE) if (!own.has(f)) rep(new RegExp(`(^|[^\\w.])${f}(\\s*\\()`, 'gm'), `$1math.${f}$2`, `${f}( -> math.${f}(`);
  return { code: c, changes };
}
