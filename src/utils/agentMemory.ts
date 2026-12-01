/** Prime Agent memory: notes kept in this browser, retrieved by keyword relevance (no cloud, no cost). */
export interface Note { id: string; title: string; text: string; tags: string[]; at: number; source: 'taught' | 'screen' | 'manual' }
const KEY = 'primepip_agent_memory_v1';
const STOP = new Set('the a an and or of to in on at is are was were be it this that for with as by from if then when how what why do does i you we they he she my your our not no yes can will would should could into over under than'.split(' '));

export const loadNotes = (): Note[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export const saveNotes = (n: Note[]) => { try { localStorage.setItem(KEY, JSON.stringify(n.slice(0, 500))); return true; } catch { return false; } };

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
