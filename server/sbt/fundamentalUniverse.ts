import type { AssetResult, MacroSnapshot } from '../macro/types.js';
import { sbtTicker } from '../../src/utils/sbtMarket';
import type { PairState } from './levelEvents.js';

const SHORT_TERM_PILLARS = new Set(['risk', 'sentiment', 'derivatives', 'external']);
export function longTermScore(asset: AssetResult | undefined) {
  const pillars = asset?.pillars.filter(p => !SHORT_TERM_PILLARS.has(p.id) && p.score !== null && p.weight > 0) ?? [];
  const weight = pillars.reduce((sum, p) => sum + p.weight, 0);
  const score = weight ? Math.round(pillars.reduce((sum, p) => sum + p.score! * p.weight, 0) / weight * 10) / 10 : null;
  return { score, pillars: pillars.map(p => p.name) };
}

export type MarketSetup = Pick<PairState, 'symbol' | 'display' | 'market' | 'score' | 'side'>;

export function fundamentalUniverse(snapshot: MacroSnapshot): MarketSetup[] {
  const assets = new Map(snapshot.assets.map(asset => [asset.symbol, asset]));
  const markets = new Map<string, MarketSetup>();
  const add = (symbol: string, display: string, market: string, score: number | null) => {
    if (score === null || !Number.isFinite(score) || score === 0) return;
    const ticker = sbtTicker(symbol);
    markets.set(ticker, { symbol: ticker, display, market, score, side: score > 0 ? 1 : -1 });
  };
  for (const p of snapshot.pairs) {
    const base = longTermScore(assets.get(p.base)).score;
    if (p.assetClass === 'FOREX') {
      const quote = longTermScore(assets.get(p.quote)).score;
      if (base !== null && quote !== null) add(p.symbol, p.display, 'forex', Math.round((base - quote) * 5) / 10);
    } else {
      add(p.symbol, p.display, p.assetClass.toLowerCase(), base);
    }
  }
  for (const [symbol, display] of [['US30', 'US30'], ['US100', 'NAS100'], ['US500', 'S&P 500']]) {
    add(symbol, display, 'indices', longTermScore(assets.get(symbol)).score);
  }
  add('UKOIL', 'Brent Oil', 'energy', longTermScore(assets.get('UKOIL') ?? assets.get('BRENT')).score);
  return [...markets.values()].sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}
