import { useEffect, useState } from 'react';

export interface MarketDriver { label: string; impact: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; note: string }
export interface MarketPart { name: string; weight: number; score: number | null; detail: string }
export interface MarketRecord {
  symbol?: string; name?: string; price: number | null; priceDate?: string | null; priceSource?: string | null;
  score: number | null; bias: string; coverage: number; parts: MarketPart[]; drivers: MarketDriver[]; method: string;
  [key: string]: any;
}
export interface MarketFundamentals {
  ok: boolean; updatedAt?: string; status?: Record<string, string>;
  commodities?: Record<string, MarketRecord>; indices?: Record<string, MarketRecord>; crypto?: Record<string, MarketRecord>; stocks?: Record<string, MarketRecord>;
}

/** Live, server-refreshed market fundamentals (commodities, indices, crypto, stocks). Re-reads every 5 minutes. */
export function useMarketFundamentals(): { data: MarketFundamentals | null; loading: boolean } {
  const [data, setData] = useState<MarketFundamentals | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch('/api/fundamental/market');
        const j = await r.json();
        if (alive && j?.ok) setData(j);
      } catch { /* keep the last data */ }
      if (alive) setLoading(false);
    };
    void load();
    const t = setInterval(load, 5 * 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return { data, loading };
}

export const fmt = (n: unknown, d = 2, suffix = ''): string => (typeof n === 'number' && Number.isFinite(n) ? `${n.toFixed(d)}${suffix}` : '—');
export const ageLabel = (iso?: string): string => {
  if (!iso) return 'not yet refreshed';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};
