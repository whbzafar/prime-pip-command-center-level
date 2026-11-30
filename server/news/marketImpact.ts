/**
 * MARKET-IMPACT READER — turns a headline (+ the feed's own summary) into a plain-language market read:
 * which assets it most plausibly pushes up or down (USD, Gold, EUR, GBP, JPY, CHF, Oil, Indices, Bitcoin),
 * how strongly, and WHY.
 *
 * Honest by design: this is a transparent keyword/theme model — NOT a prediction and NOT AI guesswork.
 *  - A direction is only given when a clear theme is present in the text.
 *  - Opposing themes cancel to "MIXED" instead of being forced one way.
 *  - Negated phrases ("no rate cut", "denies attack") are ignored.
 *  - A headline with no market theme says so plainly ("no clear market link").
 * Educational only — not financial advice.
 */

export type Asset = 'USD' | 'XAUUSD' | 'EUR' | 'GBP' | 'JPY' | 'CHF' | 'OIL' | 'INDICES' | 'BTC';
export type Dir = 'BULLISH' | 'BEARISH';

export interface AssetImpact { asset: Asset; label: string; dir: Dir | 'MIXED'; strength: 'STRONG' | 'MODERATE' | 'WEAK' }
export interface MarketRead {
  assets: AssetImpact[];
  /** Short plain-English reasons, strongest first (max 2). */
  why: string[];
  /** Gold-specific view (the asset most students trade). `null` when the headline does not clearly move gold. */
  gold: { dir: Dir | 'MIXED'; strength: AssetImpact['strength'] } | null;
  directional: boolean;
  note: string;
}

export const ASSET_LABEL: Record<Asset, string> = { USD: 'USD', XAUUSD: 'Gold', EUR: 'EUR', GBP: 'GBP', JPY: 'JPY', CHF: 'CHF', OIL: 'Oil', INDICES: 'Stocks', BTC: 'Bitcoin' };

interface Theme { id: string; re: RegExp; w: number; fx: Partial<Record<Asset, 1 | -1>>; why: string }

// w = weight of the theme (1 weak, 2 clear, 3 very clear). fx: +1 = pushes the asset up, -1 = pushes it down.
const THEMES: Theme[] = [
  { id: 'hawkish', w: 2, re: /\b(rate hikes?|hikes? (interest )?rates?|raises? (interest )?rates?|hawkish|higher for longer|hot(ter)?[- ](cpi|inflation)|inflation (rises|jumps|accelerates|surges|hotter)|(stronger|better)[- ]than[- ]expected (jobs|payrolls|data|gdp|retail)|payrolls? (beat|beats|top|tops|surge|surges)|treasury yields? (rise|rises|jump|jumps|surge|surges|climb|climbs|spike))/i,
    fx: { USD: 1, XAUUSD: -1, INDICES: -1 }, why: 'Hawkish signals (higher rates / hot data) lift the dollar and yields, which weighs on gold and stocks.' },
  { id: 'dovish', w: 2, re: /\b(rate cuts?|cuts? (interest )?rates?|slash(es)? (interest )?rates?|dovish|(softer|weaker|cooler)[- ]than[- ]expected|inflation (cools|eases|slows|falls|drops)|payrolls? (miss|misses|disappoint|disappoints|weak)|weak(er)? (jobs|payrolls|labou?r)|unemployment (rises|jumps|climbs)|treasury yields? (fall|falls|drop|drops|slide|slides|tumble|tumbles))/i,
    fx: { USD: -1, XAUUSD: 1, INDICES: 1 }, why: 'Dovish signals (rate cuts / soft data) weaken the dollar and yields, which supports gold and stocks.' },
  { id: 'escalation', w: 2, re: /\b(war|invasion|invades?|missiles?|air ?strikes?|strikes? on|attacks?|attacked|explosions?|nuclear|coup|terror(ist|ism)?|escalat(e|es|ion|ing)|retaliat(e|es|ion|ory)|bombing|bombs?|drone (strike|attack)s?|ceasefire (collapse[sd]?|violat\w+|broken|breaks?)|shelling|hostilities)\b/i,
    fx: { XAUUSD: 1, USD: 1, JPY: 1, CHF: 1, OIL: 1, INDICES: -1 }, why: 'Rising geopolitical tension sends money to safe havens (gold, yen, franc, dollar) and oil up; stocks usually slip.' },
  { id: 'deescalation', w: 2, re: /\b(cease-?fire (agreed|holds|announced|deal|talks)|agree[sd]? (a )?cease-?fire|peace (deal|talks|agreement|plan)|truce|de-?escalat(e|es|ion|ing)|talks (resume|progress)|hostages? (released|freed)|deal reached)\b/i,
    fx: { XAUUSD: -1, OIL: -1, INDICES: 1, JPY: -1 }, why: 'Easing tension reduces safe-haven demand (gold, yen) and the oil risk premium, and helps stocks.' },
  { id: 'tariff', w: 1, re: /\b(tariffs?|trade war|sanctions?|embargo(es)?|export (ban|controls?))\b/i,
    fx: { USD: 1, INDICES: -1, XAUUSD: 1 }, why: 'New tariffs / sanctions raise risk and uncertainty: usually dollar and gold supportive, stocks softer.' },
  { id: 'tradeease', w: 2, re: /\b(trade deal|tariffs? (cut|cuts|removed|paused|eased|delayed|rolled back|suspended)|lifts? sanctions)\b/i,
    fx: { INDICES: 1, XAUUSD: -1, USD: -1 }, why: 'Easing trade barriers lifts risk appetite: stocks up, safe havens (gold, dollar) lighter.' },
  { id: 'oilup', w: 2, re: /\b(opec\+? (cuts?|cutting|slash\w*|extends? cuts?)|output cuts?|production cuts?|supply (disruption|outage|cut|shortage)|pipeline (attack|outage|explosion)|refinery (fire|attack|outage)|strait of hormuz|(oil|crude|brent|wti)( prices?)? (surges?|jumps?|rallies|rallies|climbs?|spikes?|soars?)|(crude )?inventories (draw|fall|drop|decline))\b/i,
    fx: { OIL: 1 }, why: 'Tighter oil supply (or a price surge) points to higher oil.' },
  { id: 'oildown', w: 2, re: /\b(opec\+? (raise|raises|increase|increases|boost|boosts|hike|hikes)|(oil|crude|brent|wti)( prices?)? (falls?|slides?|drops?|tumbles?|slumps?|sinks?|plunges?)|(crude )?inventories (build|rise|jump|climb)|oversupply|supply glut)\b/i,
    fx: { OIL: -1 }, why: 'Looser oil supply (or a price slide) points to lower oil.' },
  { id: 'riskoff', w: 2, re: /\b(recession|downgrades?|bank run|defaults?|debt crisis|contagion|sell-?off|plunges?|crash(es)?|tumbles?|rout|panic|stocks? (fall|slide|drop|sink|tumble|slump))\b/i,
    fx: { XAUUSD: 1, INDICES: -1, JPY: 1, CHF: 1, BTC: -1 }, why: 'Risk-off mood: money leaves stocks and crypto for safe havens (gold, yen, franc).' },
  { id: 'riskon', w: 1, re: /\b(record high|all-?time high|stocks? (rally|rise|climb|jump|surge|gain)|rallies|risk appetite|relief rally)\b/i,
    fx: { INDICES: 1, BTC: 1 }, why: 'Risk-on mood supports stocks and crypto.' },
  { id: 'usdup', w: 2, re: /\b(dollar (rises|rise|climbs|jumps|strengthens|surges|gains|firms|rallies)|(us )?dollar index (rises|jumps|climbs)|dxy (rises|jumps|climbs|gains))\b/i,
    fx: { USD: 1, XAUUSD: -1 }, why: 'A stronger dollar usually pressures gold (priced in dollars).' },
  { id: 'usddown', w: 2, re: /\b(dollar (falls|fall|slides|weakens|drops|slumps|slips|tumbles|retreats)|(us )?dollar index (falls|drops|slides)|dxy (falls|drops|slides|slips))\b/i,
    fx: { USD: -1, XAUUSD: 1 }, why: 'A weaker dollar usually supports gold (priced in dollars).' },
  { id: 'goldup', w: 1, re: /\bgold (rises|climbs|jumps|surges|rallies|gains|hits (a )?record|extends gains|advances)\b/i,
    fx: { XAUUSD: 1 }, why: 'Gold is already rising on the day — momentum, not a new cause.' },
  { id: 'golddown', w: 1, re: /\bgold (falls|slides|drops|slumps|tumbles|slips|retreats|extends losses|declines)\b/i,
    fx: { XAUUSD: -1 }, why: 'Gold is already falling on the day — momentum, not a new cause.' },
  { id: 'cbgold', w: 2, re: /\b(central banks? (are )?(buy|buys|buying|purchas\w+|add\w*)( more)? gold|gold (purchases|buying|reserves) (rise|rises|increase|increases|surge|surges|jump|jumps)|record central[- ]bank (gold )?(buying|purchases))\b/i,
    fx: { XAUUSD: 1 }, why: 'Central-bank gold buying is steady real demand for gold.' },
  { id: 'jpyup', w: 2, re: /\b(boj (hikes?|raises?|hawkish)|yen (surges?|jumps?|strengthens?|rallies|soars?)|(japan|tokyo) (intervenes?|intervention))\b/i,
    fx: { JPY: 1 }, why: 'BoJ tightening or yen strength points to a stronger yen.' },
  { id: 'jpydown', w: 2, re: /\b(boj (holds|stays|dovish|keeps)|yen (slides?|weakens?|falls?|drops?|slumps?|sinks?))\b/i,
    fx: { JPY: -1 }, why: 'A cautious BoJ or yen weakness points to a softer yen.' },
  { id: 'eurup', w: 2, re: /\b(ecb (hikes?|raises?|hawkish)|euro (rises?|jumps?|climbs?|strengthens?|gains?))\b/i,
    fx: { EUR: 1 }, why: 'A hawkish ECB or euro strength points to a stronger euro.' },
  { id: 'eurdown', w: 2, re: /\b(ecb (cuts?|dovish|slash\w*)|euro (falls?|slides?|drops?|weakens?|slumps?))\b/i,
    fx: { EUR: -1 }, why: 'A dovish ECB or euro weakness points to a softer euro.' },
  { id: 'gbpup', w: 2, re: /\b(boe (hikes?|raises?|hawkish)|(sterling|pound) (rises?|jumps?|climbs?|strengthens?|gains?))\b/i,
    fx: { GBP: 1 }, why: 'A hawkish BoE or sterling strength points to a stronger pound.' },
  { id: 'gbpdown', w: 2, re: /\b(boe (cuts?|dovish)|(sterling|pound) (falls?|slides?|drops?|weakens?|slumps?))\b/i,
    fx: { GBP: -1 }, why: 'A dovish BoE or sterling weakness points to a softer pound.' },
  { id: 'btcup', w: 2, re: /\b(bitcoin (etf )?(inflows?|rallies|rally|surges?|jumps?|hits? (a )?record|climbs?)|crypto rally|etf inflows?)\b/i,
    fx: { BTC: 1 }, why: 'Fresh crypto inflows / rally points to higher Bitcoin.' },
  { id: 'btcdown', w: 2, re: /\b(bitcoin (falls?|slides?|plunges?|tumbles?|crash(es)?|slumps?)|crypto (sell-?off|crash|rout)|etf outflows?)\b/i,
    fx: { BTC: -1 }, why: 'Crypto selling / outflows points to lower Bitcoin.' },
];

// A matched phrase is ignored when it is clearly negated just before it ("no rate cut", "denies attack", "rules out hike").
const NEG = /\b(no|not|never|without|denies|denied|rules? out|ruled out|unlikely|fears? of|false|rumou?rs? of|fake)\s+(\w+\s+){0,2}$/i;

function matchTheme(t: Theme, text: string): boolean {
  const m = new RegExp(t.re.source, 'ig');
  let x: RegExpExecArray | null;
  while ((x = m.exec(text))) {
    const before = text.slice(Math.max(0, x.index - 28), x.index);
    if (!NEG.test(before)) return true;
    if (m.lastIndex === x.index) m.lastIndex++;
  }
  return false;
}

const strengthOf = (n: number): AssetImpact['strength'] => (n >= 4 ? 'STRONG' : n >= 2 ? 'MODERATE' : 'WEAK');

export function readMarketImpact(title: string, summary = ''): MarketRead {
  // Title counts fully; the feed summary only confirms (a theme found only in the summary has its weight halved).
  const inTitle = THEMES.filter((t) => matchTheme(t, title));
  const titleIds = new Set(inTitle.map((t) => t.id));
  const inSummary = THEMES.filter((t) => !titleIds.has(t.id) && summary && matchTheme(t, summary));
  const used: { t: Theme; w: number }[] = [...inTitle.map((t) => ({ t, w: t.w })), ...inSummary.map((t) => ({ t, w: Math.max(1, Math.floor(t.w / 2)) }))];

  const pos: Partial<Record<Asset, number>> = {}, neg: Partial<Record<Asset, number>> = {};
  for (const { t, w } of used) for (const [a, s] of Object.entries(t.fx) as [Asset, 1 | -1][]) {
    const bucket = s > 0 ? pos : neg;
    bucket[a] = (bucket[a] || 0) + w;
  }
  const assets: AssetImpact[] = [];
  for (const a of Object.keys(ASSET_LABEL) as Asset[]) {
    const p = pos[a] || 0, n = neg[a] || 0;
    if (!p && !n) continue;
    // Opposing evidence of similar size → MIXED, never forced.
    if (p && n && Math.min(p, n) / Math.max(p, n) > 0.5) { assets.push({ asset: a, label: ASSET_LABEL[a], dir: 'MIXED', strength: 'WEAK' }); continue; }
    const net = Math.abs(p - n);
    assets.push({ asset: a, label: ASSET_LABEL[a], dir: p > n ? 'BULLISH' : 'BEARISH', strength: strengthOf(net) });
  }
  const order: Record<AssetImpact['strength'], number> = { STRONG: 0, MODERATE: 1, WEAK: 2 };
  assets.sort((a, b) => order[a.strength] - order[b.strength] || (a.asset === 'XAUUSD' ? -1 : b.asset === 'XAUUSD' ? 1 : 0));
  const g = assets.find((a) => a.asset === 'XAUUSD');
  const why = used.sort((a, b) => b.w - a.w).slice(0, 2).map((u) => u.t.why);
  return {
    assets, why,
    gold: g ? { dir: g.dir, strength: g.strength } : null,
    directional: assets.some((a) => a.dir !== 'MIXED'),
    note: assets.length ? 'Rule-based read of the headline — a guide to the likely direction, not a prediction.' : 'No clear market link in this headline — it is unlikely to move gold or the dollar by itself.',
  };
}
