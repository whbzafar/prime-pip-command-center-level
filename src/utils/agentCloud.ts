import { getStoredToken } from './authClient';

/** Prime Agent cloud memory: notes and rules follow the owner to every device. The browser copy stays as the offline backup. */
export const agentApi = async (path: string, body?: unknown, method?: string): Promise<any> => {
  const t = getStoredToken();
  const r = await fetch(`/api/agent${path}`, { method: method || (body !== undefined ? 'POST' : 'GET'), credentials: 'include', headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({ ok: false, error: `Server answered ${r.status}` }));
  if (!r.ok || j.ok === false) throw Object.assign(new Error(j.error || `Request failed (${r.status})`), { data: j });
  return j;
};

const DEL_NOTES = 'primepip_agent_deleted_notes', DEL_RULES = 'primepip_agent_deleted_rules';
const readList = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
export const markDeleted = (kind: 'note' | 'rule', ids: string[]) => { if (!ids.length) return; const k = kind === 'note' ? DEL_NOTES : DEL_RULES; try { localStorage.setItem(k, JSON.stringify([...new Set([...readList(k), ...ids])].slice(-2000))); } catch { /* */ } };

let timer: any = null; let pending: { notes?: any[]; lessons?: any[] } = {};
const listeners = new Set<(s: string) => void>();
export const onSyncStatus = (fn: (s: string) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = (s: string) => listeners.forEach((f) => f(s));

/** Queue a push (debounced). The server merges by id/name, so devices never overwrite each other. */
export function queuePush(part: { notes?: any[]; lessons?: any[] }) {
  pending = { ...pending, ...part }; clearTimeout(timer); emit('saving…');
  timer = setTimeout(async () => {
    const body = { ...pending, deleted: readList(DEL_NOTES), deletedLessons: readList(DEL_RULES) }; pending = {};
    try { await agentApi('/memory/sync', body); emit(`synced ${new Date().toLocaleTimeString()}`); } catch (e: any) { emit(`not synced: ${e.message}`); }
  }, 1500);
}
export async function pullMemory(): Promise<{ notes: any[]; lessons: any[]; playbook: any; tutorOn: boolean } | null> {
  try { const j = await agentApi('/memory/sync', { deleted: readList(DEL_NOTES), deletedLessons: readList(DEL_RULES) }); emit(`synced ${new Date().toLocaleTimeString()}`); return j.memory; } catch (e: any) { emit(`offline: ${e.message}`); return null; }
}
export async function pullStudentMemory(): Promise<{ notes: any[]; chats: any[]; deletedChats?: string[]; rules: any[] } | null> {
  try { const j = await agentApi('/student/memory'); return j.memory; } catch (e: any) { emit(`offline: ${e.message}`); return null; }
}
export async function pushStudentMemory(data: { notes: any[]; chats?: any[]; deletedChats?: string[]; rules?: any[] }): Promise<void> {
  await agentApi('/student/memory', data);
}
/** Union local + cloud: newest copy of each note wins. */
export function mergeById<T extends { id: string; at?: number }>(a: T[], b: T[]): T[] {
  const m = new Map<string, T>(); for (const x of [...a, ...b]) { if (!x?.id) continue; const c = m.get(x.id); if (!c || (x.at || 0) >= (c.at || 0)) m.set(x.id, x); }
  return [...m.values()].sort((x, y) => (y.at || 0) - (x.at || 0));
}
