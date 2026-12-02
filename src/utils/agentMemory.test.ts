import { afterEach, describe, it, expect, vi } from 'vitest';
import { loadChats, loadNotes, parseCommand, retrieve, saveChats, saveNotes, type AgentChat, type Note } from './agentMemory';
const n = (id: string, title: string, text: string, tags: string[] = []): Note => ({ id, title, text, tags, at: 1, source: 'taught' });
const notes = [
  n('1', 'London breakout', 'Buy gold when it closes above the Asian high during London session with strong ATR.', ['london', 'breakout']),
  n('2', 'Risk rule', 'Never risk more than 1 percent per trade and stop after two losses.'),
  n('3', 'Imbalance check', 'If MT5 long/short ratio is skewed, investigate positioning before trusting the trend.', ['mt5']),
];
describe('retrieve', () => {
  it('finds the relevant note', () => expect(retrieve(notes, 'how do I trade the london breakout?')[0].id).toBe('1'));
  it('returns nothing when nothing was taught about it', () => expect(retrieve(notes, 'explain quantum entanglement')).toEqual([]));
  it('matches plurals and tags', () => expect(retrieve(notes, 'mt5 ratios imbalance')[0].id).toBe('3'));
});
describe('parseCommand', () => {
  it('reads short commands', () => { expect(parseCommand('Start')).toBe('act'); expect(parseCommand('just keep learning')).toBe('learn'); expect(parseCommand('quiz me')).toBe('ask'); });
  it('ignores teaching sentences', () => expect(parseCommand('when price starts to rise I wait for a pullback')).toBeNull());
});

describe('account-scoped agent memory', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('keeps chat transcripts and learned notes separate for different students', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    const chat: AgentChat = { id: 'chat-1', title: 'My setup', createdAt: 1, updatedAt: 2, lines: [{ who: 'you', text: 'Wait for the close', at: 2 }] };
    saveChats([chat], 'student:one');
    saveNotes([n('one-note', 'My rule', 'Only enter on close')], 'student:one');
    expect(loadChats('student:one')).toEqual([chat]);
    expect(loadChats('student:two')).toEqual([]);
    expect(loadNotes('student:one').map((note) => note.id)).toEqual(['one-note']);
    expect(loadNotes('student:two')).toEqual([]);
  });
});

import { retrieve as r3, type Note as N3 } from './agentMemory';
import { it as it3, expect as ex3 } from 'vitest';
it3('finds Urdu notes (non-Latin scripts are searchable)', () => {
  const notes: N3[] = [{ id: '1', title: 'لندن اوپن', text: 'لندن کے وقت پر سونا بریک آؤٹ کرتا ہے', tags: [], at: 1, source: 'taught' }, { id: '2', title: 'RSI', text: 'rsi below 30', tags: [], at: 2, source: 'taught' }];
  ex3(r3(notes, 'لندن بریک آؤٹ')[0]?.id).toBe('1');
});
