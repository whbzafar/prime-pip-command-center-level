/**
 * Per-student drawing sync. Drawings are always kept in localStorage first (instant, works offline); this module
 * mirrors every symbol's drawing document to the student's account so the "last session" follows them to any
 * device or browser. The newest save (by timestamp) wins.
 */
const AT_KEY = (t: string) => `ppfx_drawings_at:${t}`;
type Remote = Record<string, { doc: unknown; at: number }>;
let remote: Promise<Remote | null> | null = null;
const timers = new Map<string, number>();
const pending = new Map<string, string>();

export const localAt = (t: string) => { try { return Number(localStorage.getItem(AT_KEY(t))) || 0; } catch { return 0; } };
export const markLocal = (t: string, at = Date.now()) => { try { localStorage.setItem(AT_KEY(t), String(at)); } catch { /* ignore */ } return at; };

/** All of the student's saved drawing documents (fetched once per page load; null when signed out / offline). */
export function fetchRemote(force = false): Promise<Remote | null> {
  if (!remote || force) {
    remote = fetch('/api/charts/drawings', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((j) => (j?.ok ? (j.docs as Remote) : null)).catch(() => null)
      .then((m) => { if (!m) remote = null; return m; }); // never cache a failure (e.g. signed-in state not ready yet)
  }
  return remote;
}

function send(t: string, json: string, keepalive = false) {
  const at = localAt(t) || Date.now();
  let doc: unknown; try { doc = JSON.parse(json); } catch { return; }
  fetch(`/api/charts/drawings/${encodeURIComponent(t)}`, {
    method: 'PUT', credentials: 'include', keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc, at }),
  }).then(() => { remote?.then((m) => { if (m) m[t] = { doc, at }; }); }).catch(() => {});
}

/** Debounced upload of one symbol's drawings. */
export function pushRemote(t: string, json: string) {
  pending.set(t, json);
  window.clearTimeout(timers.get(t));
  timers.set(t, window.setTimeout(() => { const j = pending.get(t); pending.delete(t); if (j) send(t, j); }, 1500));
}

/** Send anything still waiting (tab closing / chart unmounting). */
export function flushRemote() {
  for (const [t, j] of pending) { window.clearTimeout(timers.get(t)); send(t, j, true); }
  pending.clear();
}
