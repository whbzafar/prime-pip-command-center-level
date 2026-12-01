import { describe, it, expect } from 'vitest';
import { parseOutput, buildPrompt } from './chat.js';

const rule = { name: 'r', direction: 'long', entry: [{ type: 'breakout_high', lookback: 10 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 20 };
const ids = new Set(['a1']);

describe('parseOutput (never trust the model)', () => {
  it('learn mode may only save lessons — build/rule actions are dropped', () => {
    const o = parseOutput(JSON.stringify({ reply: 'ok', actions: [{ type: 'save_lesson', title: 't', text: 'x', tags: [] }, { type: 'build_page', title: 'p', html: '<html>' + 'x'.repeat(100) }, { type: 'make_rule', rule }] }), 'learn', ids);
    expect(o.actions.map((a) => a.type)).toEqual(['save_lesson']);
  });
  it('act mode accepts a valid rule and re-validates it', () => {
    expect(parseOutput(JSON.stringify({ reply: 'r', actions: [{ type: 'make_rule', rule }] }), 'act', ids).actions).toHaveLength(1);
    const bad = parseOutput(JSON.stringify({ reply: 'r', actions: [{ type: 'make_rule', rule: { ...rule, targetR: -5 } }] }), 'act', ids);
    expect(bad.actions).toHaveLength(0);
    expect(bad.questions.length).toBeGreaterThan(0);
  });
  it('rejects oversized pages and unknown note ids', () => {
    const o = parseOutput(JSON.stringify({ reply: 'r', usedNotes: ['a1', 'zzz'], actions: [{ type: 'build_page', title: 'p', html: 'x'.repeat(70_000) }] }), 'act', ids);
    expect(o.actions).toHaveLength(0); expect(o.usedNotes).toEqual(['a1']);
  });
  it('survives non-JSON output', () => expect(parseOutput('plain text answer', 'ask', ids).reply).toBe('plain text answer'));
  it('confidence only reported in exam mode', () => {
    expect(parseOutput('{"reply":"r","confidence":"high"}', 'learn', ids).confidence).toBeNull();
    expect(parseOutput('{"reply":"r","confidence":"high"}', 'ask', ids).confidence).toBe('high');
  });
});
describe('buildPrompt', () => {
  it('forbids inventing and includes only supplied notes', () => {
    const p = buildPrompt({ mode: 'ask', message: 'q', memory: [{ id: 'a1', title: 'T', text: 'body' }], history: [] });
    expect(p).toContain('Never invent'); expect(p).toContain('[note a1]');
  });
});

import { buildPrompt as bp, parseOutput as po } from './chat.js';
import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('auto mode + language', () => {
  i2('prompt carries the reply language and auto-mode rules', () => {
    const p = bp({ mode: 'auto', message: 'یہ سیکھو', memory: [], history: [], lang: 'Urdu' });
    e2(p).toContain('MODE=AUTO'); e2(p).toContain('REPLY LANGUAGE: Urdu');
  });
  i2('auto mode may save lessons and build pages', () => {
    const o = po(JSON.stringify({ reply: 'ok', actions: [{ type: 'save_lesson', title: 't', text: 'x', tags: [] }, { type: 'run_backtest' }] }), 'auto', new Set());
    e2(o.actions.map((a) => a.type)).toEqual(['save_lesson', 'run_backtest']);
  });
});
