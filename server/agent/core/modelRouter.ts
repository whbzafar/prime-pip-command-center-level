import { RouteHealth } from './routeHealth.js';
import { shorten, validate, type Schema } from './schema.js';

/** The free allowance is used up or the key was refused: do not try this model again before `waitMs` has passed. */
export class ModelBusy extends Error { constructor(message: string, readonly waitMs: number) { super(message); } }
/** The request has more words than this model takes at once. `share` is the part of it that would have fitted, when it says so. */
export class TooLarge extends Error { constructor(message: string, readonly share?: number) { super(message); } }
export interface ModelRequest { /** Texts and lists of the answer that are too long are shortened instead of refused. */ trim?: boolean; /** Longest wait for one model, in ms; after that the next one is asked. */ maxMs?: number; prompt: string; images?: string[]; /* base64 JPEG */ system?: string; needs?: Array<'vision' | 'json' | 'long'>; /** Use only these model ids. */ only?: string[]; difficulty?: 'easy' | 'normal' | 'hard'; schema?: Schema; checkOutput?: (value: unknown) => boolean; maxCostUsd?: number; /** model ids / providers to skip (used for independent cross-checks) */ exclude?: string[]; excludeProviders?: string[]; temperature?: number; /** How long the model may think before it writes. Less thinking leaves more time for long work. */ think?: 'low' | 'medium' }
/** Long work: a model that has given no sign of life by then, not even a thought, loses it. Long before that a second one has started beside it. */
export const FIRST_WORD = 75_000;
export interface ModelAdapter {
  id: string; provider: string; tier: 1 | 2 | 3; local: boolean; contextTokens: number;
  vision: boolean; json: boolean; costPer1kUsd: number;
  complete: (req: ModelRequest) => Promise<string>;
  /** Company that made the model. Answers from different makers are independent of each other. */
  maker?: string;
  /** False while it cannot be used (no key, or no longer offered). Such a model is skipped, never tried. */
  available?: () => boolean;
}
export interface RouteResult { text: string; json?: unknown; model: string; provider?: string; attempts: Array<{ model: string; ok: boolean; error?: string; ms: number }>; costUsd: number }

const approxTokens = (s: string) => Math.ceil(s.length / 4);

/** Provider-agnostic router: capability filter -> cheapest adequate tier -> automatic fallback, with cost/latency tracking. */
/** A model that does not answer in time is left alone for a while and the next one is asked, so one hanging service can never hold up the work. */
export const MODEL_WAIT = 100_000; const ROUTE_WAIT = 170_000;
const inTime = <T,>(p: Promise<T>, ms: number): Promise<T> => new Promise<T>((ok, no) => { const t = setTimeout(() => no(new ModelBusy(`no answer within ${Math.round(ms / 1000)} s`, 120_000)), ms); p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }); });
export class ModelRouter {
  private health = new RouteHealth('tools');
  private group(req: ModelRequest) {
    return [req.difficulty || 'normal', req.images?.length || req.needs?.includes('vision') ? 'vision' : 'text',
      req.checkOutput ? 'checked' : req.schema || req.needs?.includes('json') ? 'json' : 'plain'].join(':');
  }
  private adapters: ModelAdapter[] = [];
  private cooldown = new Map<string, number>(); /** What a model takes at once, learned from its own refusals; asked anew after an hour. */ private room = new Map<string, { tokens: number; until: number }>();
  private fits(a: ModelAdapter, tok: number) { const r = this.room.get(a.id); return a.contextTokens >= tok + 500 && !(r && r.until > Date.now() && tok > r.tokens); }
  readonly stats = new Map<string, { calls: number; fails: number; ms: number; costUsd: number; /** The newest problem, for the owner. */ last?: string; lastAt?: number; /** How often in a row it was busy. */ busy?: number }>();
  register(a: ModelAdapter) { if (this.adapters.some((x) => x.id === a.id)) throw new Error('Duplicate model id'); this.adapters.push(a); }
  /** How long this model still rests after "too many requests" (0 = it can be asked now). */
  restLeft(id: string) { return Math.max(0, (this.cooldown.get(id) || 0) - Date.now()); }
  capabilities() { return this.adapters.filter((a) => a.available?.() !== false).map(({ complete, available, ...rest }) => ({ ...rest, stats: this.stats.get(rest.id) || null })); }

  /** Every model that can do this request at all, resting ones included. */
  able(req: ModelRequest): ModelAdapter[] {
    const need = new Set(req.needs || []); if (req.images?.length) need.add('vision'); if (req.schema) need.add('json'); const tok = approxTokens(`${req.system || ''}${req.prompt}${req.schema ? JSON.stringify(req.schema) : ''}`);
    return this.adapters.filter((a) => a.available?.() !== false && !(req.exclude || []).includes(a.id) && !(req.excludeProviders || []).includes(a.provider) && (!need.has('json') || a.json) && (!need.has('vision') || a.vision) && this.fits(a, tok));
  }

  candidates(req: ModelRequest): ModelAdapter[] {
    const need = new Set(req.needs || []); if (req.images?.length) need.add('vision'); if (req.schema) need.add('json');
    const group = this.group(req);
    const tok = approxTokens(`${req.system || ''}${req.prompt}${req.schema ? JSON.stringify(req.schema) : ""}`);
    const want: 1 | 2 | 3 = req.difficulty === 'hard' ? 3 : req.difficulty === 'easy' ? 1 : 2;
    const now = Date.now();
    return this.adapters
      .filter((a) => a.available?.() !== false && (!req.only || req.only.includes(a.id)) && !(req.exclude || []).includes(a.id) && !(req.excludeProviders || []).includes(a.provider))
      .filter((a) => (!need.has('json') || a.json) && (!need.has('vision') || a.vision) && this.fits(a, tok) && (this.cooldown.get(a.id) || 0) <= now)
      .filter((a) => req.maxCostUsd === undefined || (tok / 1000) * a.costPer1kUsd <= req.maxCostUsd)
      // prefer free/local, then a tier close to the wanted difficulty, then cheaper
      .sort((x, y) => Number(y.local) - Number(x.local) || Math.abs(x.tier - want) - Math.abs(y.tier - want) || x.costPer1kUsd - y.costPer1kUsd || this.health.compare(group, x.id, y.id));
  }

  async route(req: ModelRequest): Promise<RouteResult> {
    const list = this.candidates(req); const attempts: RouteResult['attempts'] = [];
    if (!list.length) throw new Error('No model can serve this request (capability, context or budget).');
    const group = this.group(req);
    let correction = ''; const began = Date.now();
    for (const a of list) {
      const left = Math.max(ROUTE_WAIT, 2 * (req.maxMs ?? 0)) - (Date.now() - began); if (attempts.length && left < 5_000) break; const wait = Math.min(req.maxMs ?? MODEL_WAIT, left);
      const t0 = Date.now(); const st = this.stats.get(a.id) || { calls: 0, fails: 0, ms: 0, costUsd: 0 }; this.stats.set(a.id, st); st.calls++;
      try {
        const system = req.schema ? [req.system, 'Return only JSON satisfying these constraints:', JSON.stringify(req.schema), correction].filter(Boolean).join('\n') : req.system;
        const text = await inTime(a.complete({ ...req, system }), wait);
        correction = '';
        if (!text?.trim()) throw Error('Empty model response');
        const ms = Date.now() - t0;
        const cost = ((approxTokens(req.prompt) + approxTokens(text)) / 1000) * a.costPer1kUsd; st.costUsd += cost;
        let json: unknown;
        if (req.schema) {
          try { json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { correction = 'Previous attempt failed parsing. Return complete JSON without Markdown.'; throw new Error('model did not return JSON'); }
          if (req.trim) json = shorten(req.schema, json);
          const bad = validate(req.schema, json); if (bad.length) {
            // Do not feed arbitrary model-generated keys or rejected content back into instructions.
            correction = 'Recheck required keys, field types and bounds against the constraints.';
            throw new Error(`structured output invalid: ${bad[0]}`);
          }
          if (req.checkOutput && !req.checkOutput(json)) {
            correction = 'Previous output failed application validation. Recheck each component and its dimensions.';
            throw Error('Application validation failed');
          }
        }
        this.health.record(group, a.id, true, ms);
        st.ms += ms; st.busy = 0;
        attempts.push({ model: a.id, ok: true, ms });
        return { text, json, model: a.id, provider: a.provider, attempts, costUsd: cost };
      } catch (e: any) {
        this.health.record(group, a.id, false, 0);
        st.ms += Date.now() - t0;
        st.last = String(e?.message || e).slice(0, 160); st.lastAt = Date.now(); st.fails++; attempts.push({ model: a.id, ok: false, error: String(e?.message || e).slice(0, 160), ms: Date.now() - t0 });
        if (e instanceof TooLarge) { const tok = approxTokens(`${req.system || ''}${req.prompt}${req.schema ? JSON.stringify(req.schema) : ''}`); this.room.set(a.id, { tokens: Math.floor(tok * Math.min(0.95, (e.share ?? 1) * 0.95)), until: Date.now() + 3_600_000 }); continue; } // not ill, only too small for this
        // one that is busy every time is asked less and less often; a momentary overload is forgotten sooner
        if (e instanceof ModelBusy) st.busy = (st.busy ?? 0) + 1; const rest = e instanceof ModelBusy ? Math.max(e.waitMs, Math.min(e.waitMs * 2 ** ((st.busy ?? 1) - 1), e.waitMs <= 30_000 ? 120_000 : 30 * 60_000)) : 0;
        if (rest) this.cooldown.set(a.id, Date.now() + rest);
        else if (!correction && /\b404\b|model is no longer available/i.test(String(e?.message))) this.cooldown.set(a.id, Date.now() + 300000);
        else if (!correction && st.fails >= 3 && st.fails / st.calls > 0.5) this.cooldown.set(a.id, Date.now() + 60_000);
      }
    }
    throw new Error(`All models failed: ${attempts.map((x) => `${x.model}: ${x.error}`).join(' | ')}`);
  }
}
