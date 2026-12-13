import { validate, type Schema } from './schema.js';

export interface ModelRequest { prompt: string; images?: string[]; /* base64 JPEG */ system?: string; needs?: Array<'vision' | 'json' | 'long'>; difficulty?: 'easy' | 'normal' | 'hard'; schema?: Schema; maxCostUsd?: number; /** model ids / providers to skip (used for independent cross-checks) */ exclude?: string[]; excludeProviders?: string[]; temperature?: number }
export interface ModelAdapter {
  id: string; provider: string; tier: 1 | 2 | 3; local: boolean; contextTokens: number;
  vision: boolean; json: boolean; costPer1kUsd: number;
  complete: (req: ModelRequest) => Promise<string>;
}
export interface RouteResult { text: string; json?: unknown; model: string; provider?: string; attempts: Array<{ model: string; ok: boolean; error?: string; ms: number }>; costUsd: number }

const approxTokens = (s: string) => Math.ceil(s.length / 4);

/** Provider-agnostic router: capability filter -> cheapest adequate tier -> automatic fallback, with cost/latency tracking. */
export class ModelRouter {
  private adapters: ModelAdapter[] = [];
  private cooldown = new Map<string, number>();
  readonly stats = new Map<string, { calls: number; fails: number; ms: number; costUsd: number }>();
  register(a: ModelAdapter) { if (this.adapters.some((x) => x.id === a.id)) throw new Error('Duplicate model id'); this.adapters.push(a); }
  capabilities() { return this.adapters.map(({ complete, ...rest }) => ({ ...rest, stats: this.stats.get(rest.id) || null })); }

  candidates(req: ModelRequest): ModelAdapter[] {
    const need = new Set(req.needs || []); if (req.images?.length) need.add('vision'); if (req.schema) need.add('json');
    const tok = approxTokens(`${req.system || ''}${req.prompt}`);
    const want: 1 | 2 | 3 = req.difficulty === 'hard' ? 3 : req.difficulty === 'easy' ? 1 : 2;
    const now = Date.now();
    return this.adapters
      .filter((a) => !(req.exclude || []).includes(a.id) && !(req.excludeProviders || []).includes(a.provider))
      .filter((a) => (!need.has('vision') || a.vision) && a.contextTokens >= tok + 500 && (this.cooldown.get(a.id) || 0) <= now)
      .filter((a) => req.maxCostUsd === undefined || (tok / 1000) * a.costPer1kUsd <= req.maxCostUsd)
      // prefer free/local, then a tier close to the wanted difficulty, then cheaper
      .sort((x, y) => Number(y.local) - Number(x.local) || Math.abs(x.tier - want) - Math.abs(y.tier - want) || x.costPer1kUsd - y.costPer1kUsd);
  }

  async route(req: ModelRequest): Promise<RouteResult> {
    const list = this.candidates(req); const attempts: RouteResult['attempts'] = [];
    if (!list.length) throw new Error('No model can serve this request (capability, context or budget).');
    for (const a of list) {
      const t0 = Date.now(); const st = this.stats.get(a.id) || { calls: 0, fails: 0, ms: 0, costUsd: 0 }; this.stats.set(a.id, st); st.calls++;
      try {
        const text = await a.complete(req); const ms = Date.now() - t0; st.ms += ms;
        const cost = ((approxTokens(req.prompt) + approxTokens(text)) / 1000) * a.costPer1kUsd; st.costUsd += cost;
        let json: unknown;
        if (req.schema) {
          try { json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('model did not return JSON'); }
          const bad = validate(req.schema, json); if (bad.length) throw new Error(`structured output invalid: ${bad[0]}`);
        }
        attempts.push({ model: a.id, ok: true, ms });
        return { text, json, model: a.id, provider: a.provider, attempts, costUsd: cost };
      } catch (e: any) {
        st.fails++; attempts.push({ model: a.id, ok: false, error: String(e?.message || e).slice(0, 160), ms: Date.now() - t0 });
        if (st.fails >= 3 && st.fails / st.calls > 0.5) this.cooldown.set(a.id, Date.now() + 60_000);
      }
    }
    throw new Error(`All models failed: ${attempts.map((x) => `${x.model}: ${x.error}`).join(' | ')}`);
  }
}
