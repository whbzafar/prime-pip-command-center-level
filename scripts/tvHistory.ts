/**
 * Daily closing bars from TradingView's public chart feed (anonymous, the same feed their website charts use).
 * Used by the GitHub Action collectors because TradingView answers GitHub's runners but not every small host.
 */
import WebSocket from 'ws';

const frame = (o: unknown) => { const s = JSON.stringify(o); return `~m~${s.length}~m~${s}`; };
const rnd = () => Math.random().toString(36).slice(2, 14);

export type Bar = { date: string; close: number };

export async function tvDailyBars(symbol: string, count = 260, timeoutMs = 25_000, tf = '1D'): Promise<Bar[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('wss://data.tradingview.com/socket.io/websocket', { headers: { Origin: 'https://www.tradingview.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } });
    const cs = `cs_${rnd()}`; let buf = ''; let done = false;
    const finish = (err: Error | null, bars?: Bar[]) => { if (done) return; done = true; clearTimeout(timer); try { ws.close(); } catch { /* closed */ } err ? reject(err) : resolve(bars || []); };
    const timer = setTimeout(() => finish(new Error(`TradingView history timed out for ${symbol}`)), timeoutMs);
    const send = (m: string, p: unknown[]) => ws.send(frame({ m, p }));
    ws.on('open', () => {
      send('set_auth_token', ['unauthorized_user_token']);
      send('chart_create_session', [cs, '']);
      send('resolve_symbol', [cs, 'sds_sym_1', `={"symbol":"${symbol}","adjustment":"splits"}`]);
      send('create_series', [cs, 'sds_1', 's1', 'sds_sym_1', tf, count, '']);
    });
    ws.on('error', (e) => finish(e instanceof Error ? e : new Error(String(e))));
    ws.on('message', (raw) => {
      const txt = String(raw);
      for (const part of txt.split(/~m~\d+~m~/)) {
        if (!part) continue;
        if (/^~h~\d+$/.test(part)) { ws.send(`~m~${part.length}~m~${part}`); continue; }
        let j: any; try { j = JSON.parse(part); } catch { continue; }
        if (j?.m === 'symbol_error' || j?.m === 'critical_error') finish(new Error(`TradingView refused ${symbol}: ${part.slice(0, 120)}`));
        if (j?.m === 'timescale_update' || j?.m === 'du') {
          const s = j.p?.[1]?.sds_1?.s; if (Array.isArray(s) && s.length) {
            buf = JSON.stringify(s);
          }
        }
        if (j?.m === 'series_completed' && buf) {
          const s: { v: number[] }[] = JSON.parse(buf);
          finish(null, s.map((x) => ({ date: new Date(x.v[0] * 1000).toISOString().slice(0, 10), close: x.v[4] })).filter((b) => Number.isFinite(b.close)));
        }
      }
    });
  });
}
