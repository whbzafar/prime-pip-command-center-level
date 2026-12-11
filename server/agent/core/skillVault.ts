import { SkillLibrary, type Skill } from './skillLibrary.js';
import { VersionedStore, type Kv } from './persist.js';

/**
 * Persistent skills. Two scopes keep data isolated: "g" (validated, staff-curated, readable by every member) and
 * "u:<userId>" (private to one user). A skill's full definition, tests and evaluation results are stored with provenance.
 */
export type Scope = 'g' | `u:${string}`;
const safe = (s: string) => s.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 64);
export const userScope = (id: string): Scope => `u:${safe(id)}` as Scope;

export class SkillVault {
  constructor(private kv: Kv) {}
  private store(scope: Scope) { return new VersionedStore<Skill>(this.kv, `skills/${scope}`); }
  async save(scope: Scope, skill: Skill, by: string, reason: string, source?: string) { return this.store(scope).put(skill.id, skill, { by, reason, source }); }
  async history(scope: Scope, id: string) { return this.store(scope).history(id); }
  async rollback(scope: Scope, id: string, version: number, by: string) { return this.store(scope).rollback(id, version, by); }
  async remove(scope: Scope, id: string) { return this.store(scope).remove(id); }
  /** Rebuilds an in-memory library from disk. A user sees global skills plus only their own. */
  async load(userId?: string): Promise<SkillLibrary> {
    const lib = new SkillLibrary(); const scopes: Scope[] = userId ? ['g', userScope(userId)] : ['g'];
    for (const sc of scopes) for (const { rec } of await this.store(sc).all()) { try { lib.restore(rec.value); } catch { /* corrupt record: skip */ } }
    return lib;
  }
}
