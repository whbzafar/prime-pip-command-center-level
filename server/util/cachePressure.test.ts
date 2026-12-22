import { it, expect } from 'vitest';
import { shouldTrimCaches, deferPineTrim } from './cachePressure';
const usage = (rss=480,heap=240) => ({rss:rss*2**20,heapUsed:heap*2**20});
it('keeps compiled studies on a healthy Micro VM, even with no container cap',()=>{
  expect(shouldTrimCaches(usage(),null,960,310,512)).toBe(false);
  expect(shouldTrimCaches(usage(),null,960,135,512)).toBe(true);
  expect(shouldTrimCaches(usage(630),null,960,310,512)).toBe(true);
  expect(shouldTrimCaches(usage(),null,960,310,280)).toBe(true);
});
it('honours physical and container pressure independently',()=>{
  expect(shouldTrimCaches(usage(),{limit:2048,free:1200},1024,140,512)).toBe(true);
  expect(shouldTrimCaches(usage(),{limit:1024,free:110},12288,9000,512)).toBe(true);
  expect(shouldTrimCaches(usage(),{limit:512,free:180},12288,9000,512)).toBe(true);
  expect(shouldTrimCaches(usage(310,170),{limit:512,free:155},12288,9000,512)).toBe(false);
});
it('falls back conservatively without telemetry',()=>{
  expect(shouldTrimCaches(usage(),null,1024,Infinity,512)).toBe(true);
});

it('allows at most two soft trims on Micro, never during a critical shortage',()=>{
  expect(deferPineTrim(0,usage(),null,960,150,512)).toBe(true);
  expect(deferPineTrim(1,usage(),null,960,150,512)).toBe(true);
  expect(deferPineTrim(2,usage(),null,960,150,512)).toBe(false);
  expect(deferPineTrim(0,usage(),null,960,110,512)).toBe(false);
  expect(deferPineTrim(0,usage(),{limit:900,free:90},960,200,512)).toBe(false);
  expect(deferPineTrim(0,usage(),null,960,200,275)).toBe(false);
  expect(deferPineTrim(0,usage(700),null,960,200,512)).toBe(false);
  expect(deferPineTrim(0,usage(300,160),null,512,200,512)).toBe(false);
});
