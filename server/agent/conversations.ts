export interface ChatLine { who: string; text: string; at: number }
export interface Conversation { id: string; revision: number; lines: ChatLine[]; updated: number }
export interface PersonalSpace {
  history: ChatLine[];
  memories: { text: string; at: number }[];
  conversations?: Conversation[];
}

export function conversations(space: PersonalSpace): Conversation[] {
  if (space.conversations) return space.conversations;
  if (!space.history.length) return [];
  return [{ id: 'original', revision: 1, lines: space.history, updated: space.history.at(-1)!.at }];
}

export function listChats(records: Conversation[]) {
  return records.map(({ id, lines, updated, revision }) => ({
    id, title: (lines.find(line => line.who === 'you')?.text || 'Conversation').slice(0, 72),
    updated, revision,
  })).sort((a, b) => b.updated - a.updated);
}

export class ConversationError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function changeChat(space: PersonalSpace, id: string, revision: number, lines: ChatLine[] | null): PersonalSpace {
  const records = conversations(space);
  const before = records.find(chat => chat.id === id);
  if ((before?.revision ?? 0) !== revision || (!before && lines === null)) {
    throw new ConversationError(409, 'This chat changed on another device. Reopen it from History.');
  }
  if (!before && records.length >= 50) throw new ConversationError(409, 'Your history holds 50 chats. Delete a conversation to save another.');
  const next = records.filter(chat => chat.id !== id);
  if (lines !== null) next.push({ id, revision: revision + 1, lines, updated: Date.now() });
  return { ...space, history: [], conversations: next };
}
