import { PROVIDERS, currentModel, type EnvSource } from './core/providers.js';

/**
 * One place where every feature that members use (Ask Prime, the tutor, the coach, news in words…) finds the free AI keys.
 * Without this, a key the owner adds on the Prime Models page would only help the Prime page itself.
 * Keys are read at call time, and never logged or returned.
 */
let source: EnvSource = () => process.env;
export const setAiKeys = (s: EnvSource) => { source = s; };
export const aiKey = (name: string): string | undefined => { try { return (typeof source === 'function' ? source() : source)[name] || process.env[name]; } catch { return process.env[name]; } };

/** The names a service uses today for its best free models, then the names written in the code. Names change often, so the service's own list decides. */
export function freeModels(provider: string, known: string[], vision = false): string[] {
  const p = PROVIDERS.find((x) => x.id === provider); if (!p || !aiKey(p.keyEnv || '')) return known;
  const now = p.models.filter((m) => !vision || m.vision).map((m) => currentModel(p, m)).filter((x): x is string => !!x).slice(0, 3);
  return [...new Set([...now, ...known])];
}
