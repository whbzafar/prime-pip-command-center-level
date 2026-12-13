import { describe, expect, it } from 'vitest';
import { editHistory,changeChat, conversations, listChats, type PersonalSpace } from './conversations';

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

it('retains custom titles, checks revisions and clears only chats',()=>{
const s={history:[{who:'you',text:'hi',at:1}],memories:[{text:'keep',at:2}]};
const renamed=editHistory(s,{id:'original',revision:1,title:'  My course  '});
const next=changeChat(renamed,'original',2,s.history);
expect(listChats(conversations(next))[0].title).toEqual('My course');
expect(()=>editHistory(next,{clearAll:true,expected:[['original',2]]})).toThrow();
const clear=editHistory(next,{clearAll:true,expected:[['original',3]]});
expect(clear.memories).toEqual(s.memories);expect(conversations(clear)).toEqual([]);
});
