import { describe, it, expect } from 'vitest';
import { journalStats, mergeNotes, retrieve, tutorPrompt, playbookPrompt } from './studio.js';

describe('agent studio', () => {
  it('merges notes from two devices: newest copy wins, deletions apply', () => {
    const a = [{ id: '1', title: 'A', text: 'old', tags: [], at: 1 }, { id: '2', title: 'B', text: 'b', tags: [], at: 1 }];
    const b = [{ id: '1', title: 'A', text: 'new', tags: [], at: 5 }, { id: '3', title: 'C', text: 'c', tags: [], at: 2 }];
    const m = mergeNotes(a, b, ['2']);
    expect(m.map((x) => x.id)).toEqual(['1', '3']); expect(m[0].text).toBe('new');
  });
  it('finds Urdu and English lessons', () => {
    const notes = [{ id: '1', title: 'لندن بریک آؤٹ', text: 'ایشین ہائی ٹوٹنے پر خرید', tags: [], at: 1 }, { id: '2', title: 'RSI', text: 'rsi below 30 buy', tags: [], at: 1 }];
    expect(retrieve(notes, 'لندن بریک آؤٹ کب')[0].id).toBe('1');
    expect(retrieve(notes, 'when rsi below 30')[0].id).toBe('2');
  });
  it('journal stats are exact: rule breaks cost, revenge trades, over-risk', () => {
    const t = [
      { date: '2026-12-01', time: '09:00', result: 'LOSS', rMultiple: -1, session: 'London', violatedRules: ['No HTF alignment'], riskPercent: 3 },
      { date: '2026-12-01', time: '10:00', result: 'LOSS', rMultiple: -1, session: 'London', violatedRules: ['No HTF alignment'] },
      { date: '2026-12-02', time: '09:00', result: 'WIN', rMultiple: 2, session: 'New York' },
      { date: '2026-12-03', time: '09:00', result: 'WIN', rMultiple: 3, session: 'New York' },
    ];
    const s = journalStats(t);
    expect(s.trades).toBe(4); expect(s.winRate).toBe(50); expect(s.totalR).toBe(3);
    expect(s.ruleBreaks.trades).toBe(2); expect(s.ruleBreaks.totalR).toBe(-2); expect(s.ruleBreaks.cleanTotalR).toBe(5);
    expect(s.ruleBreaks.top[0]).toEqual({ rule: 'No HTF alignment', count: 2 });
    expect(s.afterLoss).toEqual({ trades: 1, losses: 1 }); expect(s.overRisk).toBe(1);
  });
  it('tutor and playbook prompts forbid invention and carry the lessons', () => {
    const notes = [{ id: '1', title: 'London breakout', text: 'buy above Asian high', tags: [], at: 1 }];
    const t = tutorPrompt('what is london breakout', notes, [], [], 'Urdu');
    expect(t).toContain('ONLY from Wahab'); expect(t).toContain('buy above Asian high'); expect(t).toContain('Urdu');
    expect(playbookPrompt(notes, [], 'English')).toContain('Never invent');
  });
});

import { committeePrompt } from './studio.js';
describe('committee', () => {
  it('feeds real condition values and the taught risk rules, and forbids invention', () => {
    const p = committeePrompt({ name: 'SBT sweep', direction: 'long', met: 2, total: 3, ready: false, checks: [{ ok: false, text: 'No FVG' }], plan: { entry: 1, stop: 0, target: 3 }, history: null }, 3655.4, [{ id: '1', title: 'SBT risk', text: 'Risk 1% at 1:2', tags: [], at: 1 }], 'Urdu');
    expect(p).toContain('MISSING: No FVG'); expect(p).toContain('3655.4'); expect(p).toContain('Risk 1% at 1:2'); expect(p).toContain('Never invent'); expect(p).toContain('Urdu');
  });
});

import { bridgeScript } from './studio.js';
describe('MT5 bridge program', () => {
  it('embeds the server and private token, refuses real accounts by default and only runs known jobs', () => {
    const s = bridgeScript('https://primepipfx.site', 'abc123');
    expect(s).toContain('SERVER = "https://primepipfx.site"'); expect(s).toContain('TOKEN = "abc123"');
    expect(s).toContain('ALLOW_REAL = "--allow-real" in sys.argv'); expect(s).toContain('real_blocked()');
    expect(s).toContain('RUN = {"deploy_ea": deploy, "place_order": order, "close_position": close, "get_history": history}');
  });
});
