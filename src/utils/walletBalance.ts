/** Read-only balance lookups on public blockchain endpoints, straight from the user's browser (no key, no login, nothing stored on our server). */
export type Net = 'TRC20' | 'ERC20' | 'BEP20';
export const NET_INFO: Record<Net, { label: string; native: string; usdt: string; usdtDecimals: number; rpc?: string; explorer: (a: string) => string }> = {
  TRC20: { label: 'TRON (TRC20)', native: 'TRX', usdt: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', usdtDecimals: 6, explorer: (a) => `https://tronscan.org/#/address/${a}` },
  ERC20: { label: 'Ethereum (ERC20)', native: 'ETH', usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7', usdtDecimals: 6, rpc: 'https://ethereum-rpc.publicnode.com', explorer: (a) => `https://etherscan.io/address/${a}` },
  BEP20: { label: 'BNB Smart Chain (BEP20)', native: 'BNB', usdt: '0x55d398326f99059fF775485246999027B3197955', usdtDecimals: 18, rpc: 'https://bsc-rpc.publicnode.com', explorer: (a) => `https://bscscan.com/address/${a}` },
};
export interface Balance { usdt: number; native: number; at: number }
const fmt = (raw: bigint, dec: number) => Number(raw) / 10 ** dec;
async function j(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`The public node answered ${r.status}`);
  return r.json();
}
export async function fetchBalance(net: Net, address: string): Promise<Balance> {
  const info = NET_INFO[net];
  if (net === 'TRC20') {
    const d = await j(`https://api.trongrid.io/v1/accounts/${encodeURIComponent(address)}`);
    if (!Array.isArray(d?.data) || d.success===false) throw new Error('TRON balance unavailable');
    const acc = d.data[0]; if (d.data.length===0) return { usdt: 0, native: 0, at: Date.now() }; // address never used on-chain
    if(!acc || typeof acc.address!=='string')throw new Error('Missing TRON account');
    let usdt = 0n; for (const t of acc.trc20 || []) if (t[info.usdt] !== undefined) usdt = BigInt(t[info.usdt]);
    return { usdt: fmt(usdt, info.usdtDecimals), native: Number(acc.balance || 0) / 1e6, at: Date.now() };
  }
  const call = (method: string, params: unknown[]) => j(info.rpc!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then((r) => { if (r.error) throw new Error(String(r.error.message || 'node error')); if(typeof r.result!=='string'||!/^0x[0-9a-f]+$/i.test(r.result))throw new Error('Missing balance'); return r.result as string; });
  const [t, n] = await Promise.all([call('eth_call', [{ to: info.usdt, data: '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0') }, 'latest']), call('eth_getBalance', [address, 'latest'])]);
  return { usdt: fmt(BigInt(t || '0x0'), info.usdtDecimals), native: fmt(BigInt(n || '0x0'), 18), at: Date.now() };
}
