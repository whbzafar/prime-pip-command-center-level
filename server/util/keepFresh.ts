/**
 * One result for everybody: young ones come from memory, an older one is served at once while a single refresh runs behind it, and only the
 * very first visitor after a start has to wait. A refresh that fails keeps the earlier result, but never longer than `keepMs`.
 */
export function keepFresh<T>(build: () => Promise<T>, { freshMs, keepMs, usable = () => true }: { freshMs: number; keepMs: number; usable?: (v: T) => boolean }): () => Promise<T> {
  let kept: { at: number; value: T } | null = null, running: Promise<T> | null = null;
  return async () => {
    const age = kept ? Date.now() - kept.at : Infinity; if (kept && age < freshMs) return kept.value;
    running ??= build().then((value) => { if (usable(value)) kept = { at: Date.now(), value }; return value; }).finally(() => { running = null; });
    if (kept && age < keepMs) { running.catch(() => undefined); return kept.value; }
    return running;
  };
}
