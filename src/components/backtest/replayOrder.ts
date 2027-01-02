export type LineOrder = {
  side: 1 | -1
  trigger: number
  spread: number
  sl: number
  tp: number
  // Frozen at placement. Drafts follow the ticket's risk settings.
  placed?: { lots: number, rising: boolean }
}
export type Level = 'trigger' | 'sl' | 'tp'
export const fillPrice = (o: LineOrder, bid = o.trigger) => bid + (o.side === 1 ? o.spread : 0)

export function moveLine(o: LineOrder, key: Level, value: number, digits: number): LineOrder | null {
  if (o.placed) return null
  const round = (v: number) => Number(v.toFixed(digits))
  const next = { ...o, [key]: round(value) }
  if (key === 'trigger') {
    next.sl = round(o.sl + next.trigger - o.trigger)
    next.tp = round(o.tp + next.trigger - o.trigger)
  }
  if (![next.trigger, next.sl, next.tp].every(v => Number.isFinite(v) && v > 0)) return null
  const price = round(fillPrice(next))
  return next.side * (next.trigger - next.sl) > 0 && next.side * (next.tp - price) > 0 ? next : null
}

// Trigger on chart bid. At a gap the first available quote is the open.
// OHLC cannot prove the order of extremes. Count the stop first and never
// award a limit order a target which may have preceded the entry.
export function matchLine(o: LineOrder, bar: { open: number, high: number, low: number, close: number }) {
  if (!o.placed) return null
  const up = o.placed.rising
  if (up ? bar.high < o.trigger : bar.low > o.trigger) return null
  const atOpen = up ? bar.open >= o.trigger : bar.open <= o.trigger
  const bid = atOpen ? bar.open : o.trigger
  const price = fillPrice(o, bid)
  const buy = o.side === 1
  const throughStop = buy ? bid <= o.sl : bid >= o.sl
  const throughTarget = buy ? bid >= o.tp : bid <= o.tp
  const stopped = buy ? bar.low <= o.sl : bar.high >= o.sl
  const certain = atOpen || up === buy
  const target = buy ? (certain ? bar.high : bar.close) >= o.tp : (certain ? bar.low : bar.close) <= o.tp
  const exit = throughStop || throughTarget
    ? { price: bid, reason: throughStop ? 'SL' as const : 'TP' as const }
    : stopped ? { price: o.sl, reason: 'SL' as const }
    : target ? { price: o.tp, reason: 'TP' as const } : null
  return { price, exit }
}
