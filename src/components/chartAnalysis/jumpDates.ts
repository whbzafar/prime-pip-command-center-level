/** Dates on the chart are UTC (the chart's own time zone), so the picker is read and written in UTC too. */
export const EARLIEST = '1900-01-01';
const pad = (n: number) => String(n).padStart(2, '0');

/** "2020-03-09" + "14:30" → UTC ms. No time given = the start of that day. Returns null for anything that is not a real date. */
export function parseJump(date: string, time = ''): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim()); if (!d) return null;
  const t = /^(\d{2}):(\d{2})/.exec(time.trim());
  const at = Date.UTC(+d[1], +d[2] - 1, +d[3], t ? +t[1] : 0, t ? +t[2] : 0);
  const back = new Date(at);
  return back.getUTCFullYear() === +d[1] && back.getUTCMonth() === +d[2] - 1 && back.getUTCDate() === +d[3] ? at : null;
}
export const toDateInput = (at: number) => { const d = new Date(at); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const toTimeInput = (at: number) => { const d = new Date(at); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

/** What is wrong with a chosen date, in plain words; null when it can be opened. */
export function jumpProblem(at: number | null, now = Date.now()): string | null {
  if (at === null) return 'Choose a date first.';
  if (at > now) return 'That date is in the future. Choose today or earlier.';
  return null;
}

export type Step = '1w' | '1m' | '1y' | '5y';
export const STEPS: Array<{ id: Step; label: string }> = [{ id: '1w', label: '1 week ago' }, { id: '1m', label: '1 month ago' }, { id: '1y', label: '1 year ago' }, { id: '5y', label: '5 years ago' }];
/** A calendar step back. 31 March minus one month is 28/29 February, not 3 March. */
export function stepBack(from: number, step: Step): number {
  if (step === '1w') return from - 7 * 86_400_000;
  const d = new Date(from); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (step === '1m' ? 1 : step === '1y' ? 12 : 60));
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}
