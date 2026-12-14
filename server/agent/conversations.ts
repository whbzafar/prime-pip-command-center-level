export interface ChatLine { who: string; text: string; at: number }
export interface Conversation { title?: string; id: string; revision: number; lines: ChatLine[]; updated: number }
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
  return records.map(({ id, title, lines, updated, revision }) => ({
    id, title: title || (lines.find(line => line.who === 'you')?.text || 'Conversation').slice(0, 72),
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
  if (!before && records.length >= 500) throw new ConversationError(409, 'Your history holds 500 chats. Delete a conversation to save another.');
  const next = records.filter(chat => chat.id !== id);
  if (lines !== null) next.push({ id, ...(before?.title ? {title:before.title}:{}), revision: revision + 1, lines, updated: Date.now() });
  return { ...space, history: [], conversations: next };
}

export function editHistory(space:PersonalSpace, action:{title?:unknown;id?:string;revision?:number;clearAll?:boolean;expected?:unknown}):PersonalSpace{
 const records=conversations(space);
 if(action.clearAll===true){
   const expected=listChats(records).map(c=>[c.id,c.revision]);
   if(JSON.stringify(action.expected)!==JSON.stringify(expected))throw new ConversationError(409,'History changed. Reopen it before clearing.');
   return {...space,history:[],conversations:[]};
 }
 const title=typeof action.title==='string'?action.title.trim():'';
 if(!title||title.length>100||/[\x00-\x1f]/.test(title))throw new ConversationError(400,'Use a title of 1 to 100 characters.');
 const chat=records.find(c=>c.id===action.id);
 if(!chat||chat.revision!==action.revision)throw new ConversationError(409,'Refresh history before renaming.');
 return {...space,history:[],conversations:records.map(c=>c===chat?{...c,title,revision:c.revision+1}:c)};
}

export function recall(space:PersonalSpace,active:string,query:string){
 const words=new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>!['the','and','you','how','what','did','our','about','remember','previous','chat','last','earlier','that','from','was'].includes(w))??[]);
 const explicit=/remember|previous|last (chat|time)|earlier|discussed|یاد|پچھلی/i.test(query);
 return conversations(space).filter(c=>c.id!==active).flatMap(c=>c.lines.filter(l=>l.who==='you'||l.who==='agent').map(l=>{
  const line=l.text.slice(0,1000).toLowerCase();
  const hits=[...words].slice(0,16).filter(w=>line.includes(w)).length;
  return {hits,at:l.at,role:l.who,text:l.text.slice(0,450)}
 })).filter(l=>explicit||l.hits>=2).sort((a,b)=>b.hits-a.hits||b.at-a.at).slice(0,5)
}
