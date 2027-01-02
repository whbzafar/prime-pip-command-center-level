import { expect, it } from 'vitest'
import { matchLine, moveLine, type LineOrder } from './replayOrder'

const draft: LineOrder = { side: 1, trigger: 100, sl: 98, tp: 104, spread: 0.1 }
const buy = { ...draft, placed: { lots: 1, rising: false } }
const sell: LineOrder = { ...buy, side: -1, sl: 102, tp: 96, placed: { lots: 1, rising: true } }
const bar = { open: 101, high: 105, low: 100, close: 101 }

it('moves the whole bracket and rejects invalid or locked edits', () => {
  expect(moveLine(draft,'trigger',102.119,2)).toMatchObject({trigger:102.12,sl:100.12,tp:106.12})
  expect(moveLine(draft,'sl',100,2)).toBeNull()
  expect(moveLine(draft,'tp',100.1,2)).toBeNull()
  expect(moveLine(buy,'sl',99,2)).toBeNull()
})
it('ignores drafts and untouched prices', () => {
  expect(matchLine(draft,bar)).toBeNull()
  expect(matchLine(buy,{...bar,low:100.01})).toBeNull()
})
it('fills on touch without claiming a previous high or low', () => {
  expect(matchLine(buy,bar)).toEqual({price:100.1,exit:null})
  expect(matchLine(sell,{open:99,high:100,low:95,close:99})).toEqual({price:100,exit:null})
  expect(matchLine(buy,{...bar,close:104})?.exit?.reason).toBe('TP')
})
it('handles both breakout directions and ambiguous candles', () => {
  expect(matchLine({...buy,placed:sell.placed},{...bar,open:99,low:99})?.exit?.price).toBe(104)
  expect(matchLine({...sell,placed:buy.placed},{open:101,low:95,high:101,close:97})?.exit?.price).toBe(96)
  expect(matchLine(buy,{...bar,low:97,close:104})?.exit?.reason).toBe('SL')
})
it('uses the opening quote for gaps, including through a stop', () => {
  expect(matchLine(buy,{...bar,open:97,low:96})).toEqual({price:97.1,exit:{price:97,reason:'SL'}})
  expect(matchLine(sell,{...bar,open:101})?.price).toBe(101)
})
