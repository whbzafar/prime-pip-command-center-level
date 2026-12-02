/** Prime Agent memory: notes kept in this browser, retrieved by keyword relevance (no cloud, no cost). */
export interface Note { id: string; title: string; text: string; tags: string[]; at: number; source: 'taught' | 'screen' | 'manual' }
const KEY = 'primepip_agent_memory_v1';
export interface AgentChat { id: string; title: string; createdAt: number; updatedAt: number; greeted?: boolean; lines: { who: 'you' | 'agent' | 'tool'; text: string; at: number }[] }
export const AGENT_CHAT_LIMIT = 30;
const CHAT_LINES_LIMIT = 80;
const STOP = new Set('the a an and or of to in on at is are was were be it this that for with as by from if then when how what why do does i you we they he she my your our not no yes can will would should could into over under than'.split(' '));

const scopedKey = (base: string, scope?: string) => scope ? `${base}:${encodeURIComponent(scope)}` : base;
const DELETED_CHATS_KEY = 'primepip_agent_deleted_chats_v1';
export const loadNotes = (scope?: string): Note[] => { try { const notes = JSON.parse(localStorage.getItem(scopedKey(KEY, scope)) || '[]'); return Array.isArray(notes) ? notes : []; } catch { return []; } };
export const saveNotes = (n: Note[], scope?: string) => { try { localStorage.setItem(scopedKey(KEY, scope), JSON.stringify(n.slice(0, 500))); return true; } catch { return false; } };
export const loadDeletedChats = (scope: string): string[] => {
  try {
    const ids = JSON.parse(localStorage.getItem(scopedKey(DELETED_CHATS_KEY, scope)) || '[]');
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string').slice(-2000) : [];
  } catch { return []; }
};
export const saveDeletedChats = (ids: string[], scope: string) => {
  try {
    const key = scopedKey(DELETED_CHATS_KEY, scope);
    const existing = loadDeletedChats(scope);
    localStorage.setItem(key, JSON.stringify([...new Set([...existing, ...ids])].slice(-2000)));
    return true;
  } catch { return false; }
};
export const clearDeletedChats = (ids: string[], scope: string) => {
  try {
    const deleted = new Set(ids);
    localStorage.setItem(scopedKey(DELETED_CHATS_KEY, scope), JSON.stringify(loadDeletedChats(scope).filter((id) => !deleted.has(id))));
  } catch { /* Keep pending deletions for the next sync. */ }
};
export function mergeChats(local: AgentChat[], remote: AgentChat[], deleted: string[] = []): AgentChat[] {
  const removed = new Set(deleted);
  const byId = new Map<string, AgentChat>();
  for (const chat of [...local, ...remote]) {
    if (!chat?.id || removed.has(chat.id)) continue;
    const old = byId.get(chat.id);
    if (!old || (chat.updatedAt || 0) >= (old.updatedAt || 0)) byId.set(chat.id, chat);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, AGENT_CHAT_LIMIT);
}
export const loadChats = (scope: string): AgentChat[] => {
  try {
    const chats = JSON.parse(localStorage.getItem(scopedKey('primepip_agent_chats_v1', scope)) || '[]');
    if (!Array.isArray(chats)) return [];
    return chats.slice(0, AGENT_CHAT_LIMIT).filter((chat): chat is AgentChat =>
      !!chat && typeof chat.id === 'string' && Array.isArray(chat.lines),
    ).map((chat) => ({
      id: chat.id.slice(0, 80),
      title: String(chat.title || 'New chat').slice(0, 100),
      createdAt: Number(chat.createdAt) || Date.now(),
      updatedAt: Number(chat.updatedAt) || Date.now(),
      ...(chat.greeted ? { greeted: true } : {}),
      lines: chat.lines.slice(-CHAT_LINES_LIMIT).filter((line: any) =>
        line && ['you', 'agent', 'tool'].includes(line.who) && typeof line.text === 'string',
      ).map((line: any) => ({ who: line.who, text: line.text.slice(0, 1500), at: Number(line.at) || Date.now() })),
    }));
  } catch { return []; }
};
export const saveChats = (chats: AgentChat[], scope: string) => {
  try {
    const safe = chats.slice(0, AGENT_CHAT_LIMIT).map((chat) => ({
      ...chat,
      title: chat.title.slice(0, 100),
      lines: chat.lines.slice(-CHAT_LINES_LIMIT).map((line) => ({ ...line, text: line.text.slice(0, 1500) })),
    }));
    localStorage.setItem(scopedKey('primepip_agent_chats_v1', scope), JSON.stringify(safe));
    return true;
  } catch { return false; }
};
export const memoryKeyFor = (scope?: string) => scopedKey(KEY, scope);

export function tokens(s: string): string[] {
  // Unicode-aware so Urdu, Hindi, Arabic and every other script are searchable too.
  return (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((t) => t.length > 1 && !STOP.has(t)).map((t) => (t.length > 4 && t.endsWith('s') && /^[a-z]+$/.test(t) ? t.slice(0, -1) : t));
}

/** Top-k notes for a question: title/tag matches weigh more; rarer words weigh more. Returns [] when nothing matches. */
export function retrieve(notes: Note[], query: string, k = 6): Note[] {
  const q = Array.from(new Set(tokens(query)));
  if (!q.length || !notes.length) return [];
  const docs = notes.map((n) => ({ n, body: new Set(tokens(n.text)), head: new Set(tokens(`${n.title} ${n.tags.join(' ')}`)) }));
  const df = (t: string) => docs.filter((d) => d.body.has(t) || d.head.has(t)).length;
  const scored = docs.map((d) => {
    let s = 0;
    for (const t of q) { const idf = Math.log(1 + notes.length / (1 + df(t))); if (d.head.has(t)) s += 3 * idf; if (d.body.has(t)) s += idf; }
    return { n: d.n, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.n.at - a.n.at);
  return scored.slice(0, k).map((x) => x.n);
}

/** Spoken/typed control phrases. Exact, short commands only — a long sentence that merely contains "start" is teaching. */
export function parseCommand(msg: string): 'act' | 'learn' | 'ask' | null {
  const t = msg.trim().toLowerCase().replace(/[.!]+$/g, '');
  if (t.split(/\s+/).length > 5) return null;
  if (/^(start|perform|go|do it|begin|start now|perform now|shuru karo|shuru kero|ab shuru karo|شروع کرو|شروع کریں|शुरू करो)$/.test(t)) return 'act';
  if (/^(just )?keep learning$|^learn( mode)?$|^just learn$|^keep learning mode$/.test(t)) return 'learn';
  if (/^(test me|quiz me|exam( me)?|ask mode)$/.test(t)) return 'ask';
  return null;
}
