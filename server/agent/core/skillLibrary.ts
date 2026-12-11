import { runGenome, compareGenomes, type Genome, type Case } from './genome.js';

export type SkillState = 'discovered' | 'learned' | 'practiced' | 'tested' | 'validated' | 'available' | 'deprecated';
const NEXT: Record<SkillState, SkillState[]> = { discovered: ['learned', 'deprecated'], learned: ['practiced', 'deprecated'], practiced: ['tested', 'deprecated'], tested: ['validated', 'practiced', 'deprecated'], validated: ['available', 'deprecated'], available: ['deprecated', 'tested'], deprecated: [] };

export interface Skill {
  id: string; name: string; domain: string; description: string; objectives: string[];
  inputs: Record<string, string>; outputs: string; preconditions: string[]; dependencies: string[];
  procedure: Genome; exceptions: string[]; failureConditions: string[]; permissions: string[]; sources: string[];
  tests: Array<Case & { heldOut?: boolean; note?: string }>;
  state: SkillState; version: number; history: Array<{ at: number; version: number; change: string }>;
  lastEvaluation?: { at: number; accuracy: number; heldOutAccuracy: number | null; cases: number };
}

export class SkillLibrary {
  private skills = new Map<string, Skill>();
  add(s: Omit<Skill, 'state' | 'version' | 'history' | 'lastEvaluation'>): Skill {
    if (this.skills.has(s.id)) throw new Error('Skill id already exists');
    if (!s.tests.length) throw new Error('A skill needs at least one test case');
    const skill: Skill = { ...s, state: 'discovered', version: 1, history: [{ at: Date.now(), version: 1, change: 'created' }] };
    this.skills.set(s.id, skill); return skill;
  }
  /** Re-inserts a stored skill exactly as saved (state and evaluation included). */
  restore(s: Skill) { if (!s?.id || !s.procedure || !Array.isArray(s.tests)) throw new Error('Invalid stored skill'); this.skills.set(s.id, s); }
  get(id: string) { return this.skills.get(id); }
  transition(id: string, to: SkillState): Skill {
    const s = this.skills.get(id); if (!s) throw new Error('Unknown skill');
    if (!NEXT[s.state].includes(to)) throw new Error(`Illegal transition ${s.state} -> ${to}`);
    if (to === 'validated' && !(s.lastEvaluation && s.lastEvaluation.accuracy === 1 && s.lastEvaluation.heldOutAccuracy === 1)) throw new Error('Validation needs a passing evaluation including held-out cases');
    s.state = to; s.history.push({ at: Date.now(), version: s.version, change: `state -> ${to}` }); return s;
  }
  /** Runs every test; stores the result. Held-out cases are those marked heldOut. */
  evaluate(id: string): Skill['lastEvaluation'] {
    const s = this.skills.get(id); if (!s) throw new Error('Unknown skill');
    const all = compareGenomes([s.procedure], s.tests)[0].accuracy;
    const held = s.tests.filter((t) => t.heldOut); const heldAcc = held.length ? compareGenomes([s.procedure], held)[0].accuracy : null;
    s.lastEvaluation = { at: Date.now(), accuracy: all, heldOutAccuracy: heldAcc, cases: s.tests.length };
    return s.lastEvaluation;
  }
  update(id: string, procedure: Genome, change: string) {
    const s = this.skills.get(id); if (!s) throw new Error('Unknown skill');
    s.procedure = procedure; s.version++; s.state = 'practiced'; s.lastEvaluation = undefined; s.history.push({ at: Date.now(), version: s.version, change });
  }
  /** Only validated/available skills are returned, best keyword match first. */
  find(query: string, limit = 5): Skill[] {
    const q = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
    return [...this.skills.values()].filter((s) => s.state === 'validated' || s.state === 'available')
      .map((s) => { const hay = `${s.name} ${s.domain} ${s.description}`.toLowerCase(); return { s, score: q.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0) }; })
      .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.s);
  }
  execute(id: string, input: Record<string, unknown>) {
    const s = this.skills.get(id); if (!s) throw new Error('Unknown skill');
    if (s.state !== 'validated' && s.state !== 'available') throw new Error(`Skill is ${s.state}; only validated skills run`);
    return runGenome(s.procedure, input);
  }
  /** Chain: output of `first` becomes the named input of `second`. */
  compose(firstId: string, secondId: string, feed: string, input: Record<string, unknown>) {
    const a = this.execute(firstId, input); if (!a.ok) return a;
    return this.execute(secondId, { ...input, [feed]: a.value });
  }
  export() { return JSON.stringify([...this.skills.values()]); }
  static import(json: string) { const lib = new SkillLibrary(); for (const s of JSON.parse(json) as Skill[]) lib.skills.set(s.id, s); return lib; }
  list() { return [...this.skills.values()].map((s) => ({ id: s.id, name: s.name, domain: s.domain, state: s.state, version: s.version, evaluation: s.lastEvaluation })); }
}
