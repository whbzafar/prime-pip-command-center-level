import { describe, expect, it } from 'vitest';
import { changeChat, conversations, listChats, type PersonalSpace } from './conversations';

describe('account conversations', () => {
  const lines = [{ who: 'you', text: 'My original question', at: 1 }];
  const legacy: PersonalSpace = { history: lines, memories: [{ text: 'lesson', at: 1 }] };
  it('preserves legacy history and memories when a second chat is saved', () => {
    const state = changeChat(legacy, 'second', 0, [{ ...lines[0], text: 'Second question' }]);
    expect(listChats(conversations(state)).map(c => c.title)).toEqual(['Second question', 'My original question']);
    expect(state.memories).toEqual(legacy.memories);
    expect(conversations(state).find(c => c.id === 'original')?.lines).toEqual(lines);
  });
  it('prevents stale saves from overwriting edits or resurrecting a deleted chat', () => {
    const updated = changeChat(legacy, 'original', 1, lines);
    expect(() => changeChat(updated, 'original', 1, lines)).toThrow(/changed/);
    const deleted = changeChat(updated, 'original', 2, null);
    expect(conversations(deleted)).toEqual([]);
    expect(() => changeChat(deleted, 'original', 2, lines)).toThrow(/changed/);
  });
});
