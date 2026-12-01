/**
 * Reads the MetaTrader 5 trade history report (History tab → right-click → Report → HTML).
 * Uses the "Positions" section: open time, symbol, buy/sell, volume, entry, S/L, T/P, close time, close price, profit.
 * MT5 writes these files as UTF-16; plain UTF-8 also works.
 */
export interface Mt5Trade { openTime: number; closeTime: number | null; symbol: string; direction: 'long' | 'short'; volume: number; entry: number; sl: number; tp: number; exit: number; profit: number }

const DATE = /^(\d{4})\.(\d{2})\.(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
const num = (s: string) => { const v = parseFloat(String(s || '').replace(/\s/g, '').replace(/,(?=\d{3}\b)/g, '')); return Number.isFinite(v) ? v : 0; };
const toUtc = (s: string, offsetH: number): number | null => { const m = DATE.exec(s.trim()); if (!m) return null; return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - offsetH * 3_600_000; };

export function decodeReport(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  if (b.length > 3 && b[1] === 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(buf);
  return new TextDecoder('utf-8').decode(buf);
}

/** Parse rows (arrays of cell texts) from an MT5 report; stops at the "Orders" section. Pure, so it is unit tested. */
export function parseRows(rows: string[][], brokerUtcOffset = 2): Mt5Trade[] {
  const out: Mt5Trade[] = [];
  let started = false;
  for (const raw of rows) {
    const cells = raw.map((c) => c.replace(/ /g, ' ').trim()).filter((c) => c !== '');
    const joined = cells.join(' ').toLowerCase();
    if (/^positions\b/.test(joined)) { started = true; continue; }
    if (started && /^(orders|deals|working orders)\b/.test(joined)) break;
    if (!cells.length || !DATE.test(cells[0])) continue;
    const ti = cells.findIndex((c) => /^(buy|sell)$/i.test(c));
    if (ti < 2) continue;
    const ci = cells.findIndex((c, k) => k > ti && DATE.test(c));
    if (ci < 0) continue;
    const openTime = toUtc(cells[0], brokerUtcOffset); if (openTime === null) continue;
    out.push({ openTime, closeTime: toUtc(cells[ci], brokerUtcOffset), symbol: cells[ti - 1], direction: /buy/i.test(cells[ti]) ? 'long' : 'short', volume: num(cells[ti + 1]), entry: num(cells[ti + 2]), sl: num(cells[ti + 3]), tp: num(cells[ti + 4]), exit: num(cells[ci + 1]), profit: num([...cells].reverse().find((c) => c !== '') || '0') });
  }
  return out;
}

export function parseMt5Html(html: string, brokerUtcOffset = 2): Mt5Trade[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = [...doc.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('td,th')].filter((td) => !/\bhidden\b/.test(td.className)).map((td) => td.textContent || ''));
  return parseRows(rows, brokerUtcOffset);
}
