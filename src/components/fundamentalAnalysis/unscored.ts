/** Groups the assets that have no score so the banner can say exactly which ones and why (never a guess: the reason is the scorer's own message). */
export interface UnscoredAsset { symbol: string; name: string; assetClass: string; score: number | null; summary?: string }
export interface UnscoredGroup { assetClass: string; assets: { symbol: string; name: string; reason: string }[] }

const LABEL: Record<string, string> = { FOREX: 'Forex', COMMODITIES: 'Commodities', INDICES: 'Indices', STOCKS: 'Stocks', CRYPTO: 'Crypto', INDIA: 'India', JOBS: 'Jobs' };
export const classLabel = (c: string) => LABEL[c] || c.charAt(0) + c.slice(1).toLowerCase();

export function unscoredGroups(assets: UnscoredAsset[]): UnscoredGroup[] {
  const by = new Map<string, UnscoredGroup>();
  for (const a of assets) {
    if (a.score != null) continue;
    const g = by.get(a.assetClass) || { assetClass: a.assetClass, assets: [] };
    g.assets.push({ symbol: a.symbol, name: a.name, reason: (a.summary || 'Not enough live data to score this yet.').trim() });
    by.set(a.assetClass, g);
  }
  return [...by.values()].sort((x, y) => y.assets.length - x.assets.length);
}
