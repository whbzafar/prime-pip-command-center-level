import type { KLineData } from 'klinecharts';
export function importBars(csv: string, step: number, now = Date.now()): KLineData[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const keys = header
    .toLowerCase()
    .split(',')
    .map((x) => x.trim());
  if (!/^(time|timestamp),open,high,low,close(,volume)?$/.test(keys.join(',')))
    throw Error('Expected time,open,high,low,close and optional volume.');
  if (!lines.length || lines.length > 250000 || !Number.isFinite(step) || step <= 0)
    throw Error('Choose up to 250,000 rows and a supported timeframe.');
  const rows: KLineData[] = [];
  let previous = 0;
  for (const [i, line] of lines.entries()) {
    const fields = line.split(',').map((x) => x.trim());
    const t = fields[0];
    const timestamp = /^\d{10}$/.test(t)
      ? Number(t) * 1000
      : /^\d{13}$/.test(t)
        ? Number(t)
        : /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(t)
          ? Date.parse(t)
          : NaN;
    const [open, high, low, close, volume = 0] = fields.slice(1).map(Number);
    if (
      fields.length !== keys.length ||
      fields.some((x) => !x) ||
      ![timestamp, open, high, low, close, volume].every(Number.isFinite) ||
      volume < 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      timestamp <= previous ||
      (previous && step < 86400000 && (timestamp - previous) % step !== 0)
    )
      throw Error('Invalid candle, ordering or interval at row ' + (i + 2));
    previous = timestamp;
    if (timestamp + step <= now) rows.push({ timestamp, open, high, low, close, volume });
  }
  if (rows.length < 2) throw Error('At least two closed bars are required.');
  return rows;
}
