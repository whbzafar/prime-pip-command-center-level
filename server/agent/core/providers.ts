import { FIRST_WORD, ModelBusy, TooLarge, type ModelAdapter, type ModelRequest } from './modelRouter.js';

/**
 * FREE MODEL PROVIDERS — OpenAI-compatible services with a free allowance, plus a local model server.
 * Checked in December 2026: Groq and OpenRouter are free without a card. GitHub Models closed on 30 July 2026, and Cerebras and Mistral no longer
 * have a free plan, so those two are used only when their key is already set and are never suggested.
 *
 * Free model names change often. Each entry has a `family`: the service's own model list is read when a key is added and twice a day, and the newest
 * free member of the family is used. The name written here is only the starting point.
 * Keys are read at call time and never logged or returned by any route.
 */
export interface FreeModel { id: string; tier: 1 | 2 | 3; context: number; vision?: boolean; json?: boolean; maker?: string; family?: RegExp }
export interface ProviderDef { id: string; label: string; url: string; keyEnv: string | null; urlEnv?: string; modelsEnv: string; models: FreeModel[]; local?: boolean; signup: string; /** Address that answers 401 for a wrong key. */ checkUrl?: string; suggest?: boolean; /** Its list marks free models with a price of zero. Elsewhere the free plan covers models that also have a list price. */ freeByPrice?: boolean }
export const PROVIDERS: ProviderDef[] = [
  { id: 'groq', label: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions', checkUrl: 'https://api.groq.com/openai/v1/models', keyEnv: 'GROQ_API_KEY', modelsEnv: 'GROQ_MODELS', suggest: true, signup: 'https://console.groq.com/keys',
    // The free plan allows 8,000 tokens a minute, so longer requests are left to other models instead of failing here.
    models: [
      { id: 'openai/gpt-oss-120b', tier: 3, context: 7_500, maker: 'OpenAI', family: /^openai\/gpt-oss-1\d\db$/ },
      { id: 'qwen/qwen3.8-27b', tier: 2, context: 7_500, maker: 'Alibaba', family: /^qwen\/qwen[\d.]+-\d+b$/ },
      { id: 'openai/gpt-oss-20b', tier: 1, context: 7_500, maker: 'OpenAI', family: /^openai\/gpt-oss-20b$/ },
    ] },
  { id: 'openrouter', label: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', checkUrl: 'https://openrouter.ai/api/v1/key', keyEnv: 'OPENROUTER_API_KEY', modelsEnv: 'OPENROUTER_MODELS', suggest: true, freeByPrice: true, signup: 'https://openrouter.ai/keys',
    models: [
      { id: 'z-ai/glm-5.3:free', tier: 3, context: 128_000, maker: 'Z.ai', family: /^z-ai\/glm-[\d.]+:free$/ },
      { id: 'particle-ai/particle-1:free', tier: 3, context: 128_000, vision: true, maker: 'Particle AI', family: /^particle-ai\/particle-[\d.]+:free$/ },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', tier: 3, context: 128_000, json: false, maker: 'NVIDIA', family: /^nvidia\/nemotron-[\d.]+-ultra[\w.-]*:free$/ },
      { id: 'nvidia/nemotron-3.5-super-vl:free', tier: 2, context: 128_000, vision: true, maker: 'NVIDIA', family: /^nvidia\/nemotron-[\d.]+-super-vl[\w.-]*:free$/ },
      { id: 'recursive/flint-v1.1:free', tier: 2, context: 128_000, json: false, maker: 'Recursive', family: /^recursive\/flint-v[\d.]+:free$/ },
    ] },
  { id: 'cerebras', label: 'Cerebras', url: 'https://api.cerebras.ai/v1/chat/completions', keyEnv: 'CEREBRAS_API_KEY', modelsEnv: 'CEREBRAS_MODELS', models: [{ id: 'gpt-oss-120b', tier: 3, context: 64_000, maker: 'OpenAI' }], signup: 'https://cloud.cerebras.ai' },
  { id: 'mistral', label: 'Mistral', url: 'https://api.mistral.ai/v1/chat/completions', keyEnv: 'MISTRAL_API_KEY', modelsEnv: 'MISTRAL_MODELS', models: [{ id: 'mistral-small-latest', tier: 2, context: 32_000, maker: 'Mistral' }], signup: 'https://console.mistral.ai' },
  { id: 'local', label: 'Local model (Ollama / llama.cpp server)', url: '', keyEnv: null, urlEnv: 'LOCAL_LLM_URL', modelsEnv: 'LOCAL_LLM_MODELS', models: [{ id: 'qwen2.5:7b-instruct', tier: 2, context: 32_000, maker: 'Alibaba' }], local: true, signup: 'install Ollama or llama.cpp on any machine, then set LOCAL_LLM_URL=http://host:11434/v1/chat/completions' },
];

type Env = Record<string, string | undefined>;
/** Settings can change while the server runs (a key added on the page), so they are always read through this. */
export type EnvSource = Env | (() => Env);
const envOf = (e: EnvSource) => (typeof e === 'function' ? e() : e);
export const modelsFor = (p: ProviderDef, env: Env): FreeModel[] => { const o = (env[p.modelsEnv] || '').split(',').map((s) => s.trim()).filter(Boolean); return o.length ? o.map((id, i) => ({ id, tier: (i === 0 ? 3 : 2) as 1 | 2 | 3, context: p.models[0].context, vision: false })) : p.models; };
export const providerReady = (p: ProviderDef, env: Env) => (p.keyEnv ? !!env[p.keyEnv] : true) && (p.urlEnv ? !!env[p.urlEnv] : !!p.url);

/** Which exact model each family stands for now; null = the service no longer offers a free one. */
const current = new Map<string, string | null>();
export const currentModel = (p: ProviderDef, m: FreeModel) => { const c = current.get(`${p.id}:${m.id}`); return c === undefined ? m.id : c; };
/** Reads the service's own list and picks the newest free member of every family. Leaves everything as it is when the list cannot be read. */
export async function refreshModels(p: ProviderDef, env: EnvSource, f: typeof fetch = fetch): Promise<boolean> {
  const key = p.keyEnv ? envOf(env)[p.keyEnv] : undefined; if (!key || !p.models.some((m) => m.family)) return false;
  try {
    const r = await f(p.url.replace(/\/chat\/completions$/, '/models'), { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12_000) }); if (!r.ok) return false;
    const rows: any[] = (await r.json())?.data; if (!Array.isArray(rows) || !rows.length) return false;
    const free = rows.filter((x) => typeof x?.id === 'string' && x.active !== false && (!p.freeByPrice || !x.pricing || (Number(x.pricing.prompt) === 0 && Number(x.pricing.completion) === 0))).sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0));
    for (const m of p.models) if (m.family) current.set(`${p.id}:${m.id}`, free.find((x) => m.family!.test(x.id))?.id ?? (p.freeByPrice ? null : m.id)); // without prices the list cannot say "no longer free", so the known name stays and a real call decides
    return true;
  } catch { return false; }
}
/** 'ok', 'refused' (wrong key) or 'unreachable'. */
export async function checkKey(p: ProviderDef, key: string, f: typeof fetch = fetch): Promise<'ok' | 'refused' | 'unreachable'> {
  try { const r = await f(p.checkUrl || p.url.replace(/\/chat\/completions$/, '/models'), { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12_000) }); return r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'refused' : 'unreachable'; } catch { return 'unreachable'; }
}
export const forgetCurrentModels = () => current.clear();

/** How long to leave a service alone after "too many requests". A used-up daily allowance is not retried every minute. */
function pause(r: Response, body: string): number {
  const h = r.headers.get('retry-after'); const s = h ? (Number(h) || (Date.parse(h) - Date.now()) / 1000) : NaN;
  if (Number.isFinite(s) && s > 0) return Math.min(s * 1000, 6 * 3_600_000);
  return /per.?day|daily|\bRPD\b|\bTPD\b/i.test(body) ? 3_600_000 : 60_000;
}

/** A model that sends nothing for this long has stopped working. */
const QUIET = 50_000;
/** Joins an answer and its continuation; words that were written twice at the seam are left out once. */
export function joinParts(a: string, b: string): string { const t = b.replace(/^\s*<think>[\s\S]*?<\/think>/i, ''); for (let n = Math.min(200, a.length, t.length); n >= 12; n--) if (a.endsWith(t.slice(0, n))) return a + t.slice(n); return a + t; }

export function openAiCompatAdapter(p: ProviderDef, m: FreeModel, env: EnvSource, f: typeof fetch = fetch, timeoutMs = 60_000): ModelAdapter {
  return {
    id: `${p.id}:${m.id}`, provider: p.id, tier: m.tier, local: !!p.local, contextTokens: m.context, vision: !!m.vision, json: true, costPer1kUsd: 0, maker: m.maker,
    available: () => providerReady(p, envOf(env)) && currentModel(p, m) !== null,
    complete: async (req: ModelRequest) => {
      const e = envOf(env); const model = currentModel(p, m);
      const url = p.urlEnv ? e[p.urlEnv] : p.url; const key = p.keyEnv ? e[p.keyEnv] : undefined; if (!url || !model || (p.keyEnv && !key)) throw new Error(`${p.label} is not configured`);
      const user: any = req.images?.length && m.vision ? [{ type: 'text', text: req.prompt }, ...req.images.map((d) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${d}` } }))] : req.prompt;
      const messages: any[] = [...(req.system ? [{ role: 'system', content: req.system }] : []), { role: 'user', content: user }]; const total = req.maxMs ?? timeoutMs; const began = Date.now(); let strict = !!req.schema && m.json !== false;
      const ask = async (stream: boolean): Promise<{ text: string; cut: boolean }> => {
        const body: any = { model, temperature: req.temperature ?? 0.2, messages, ...(stream ? { stream: true } : {}) };
        if (req.think && p.id === 'openrouter') body.reasoning = { effort: req.think }; if (req.think && p.id === 'groq' && /gpt-oss/.test(model)) body.reasoning_effort = req.think;
        if (strict) body.response_format = { type: 'json_object' };
        const quiet = new AbortController(); let alarm = setTimeout(() => quiet.abort(), stream ? Math.min(QUIET, total) : total); let begun = !stream, silent = false; const start = setTimeout(() => { if (!begun) { silent = true; quiet.abort(); } }, Math.min(FIRST_WORD, total)); const signal = AbortSignal.any([quiet.signal, AbortSignal.timeout(Math.max(1000, total - (Date.now() - began)))]);
        try {
          const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(p.id === 'openrouter' ? { 'HTTP-Referer': 'https://primepipfx.site', 'X-Title': 'Prime Agent' } : {}) }, body: JSON.stringify(body), signal });
          if (!r.ok) {
            const t = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300); const msg = `${p.label} HTTP ${r.status}${t ? `: ${t.slice(0, 120)}` : ''}`;
            if (r.status === 413 || /request too large/i.test(t)) { const [, limit, wanted] = /\blimit:? (\d{3,7})\b.{0,20}\brequested:? (\d{3,7})\b/i.exec(t) ?? []; throw new TooLarge(msg, limit && Number(wanted) > Number(limit) ? Number(limit) / Number(wanted) : undefined); }
            if (strict && r.status === 400 && /failed to generate json|json_validate/i.test(t)) { strict = false; return await ask(stream); } // its own JSON check gave up; the answer is checked here anyway
            if (r.status === 429) throw new ModelBusy(msg, pause(r, t)); if (r.status === 401 || r.status === 403) throw new ModelBusy(msg, 15 * 60_000);
            throw new Error(msg);
          }
          if (!stream || !r.body || !/event-stream/i.test(r.headers.get('content-type') || '')) { const j: any = await r.json(); const c = j?.choices?.[0]; return { text: String(c?.message?.content ?? ''), cut: c?.finish_reason === 'length' }; }
          let text = '', cut = false, rest = ''; const read = new TextDecoder();
          for await (const part of r.body as any) {
            clearTimeout(alarm); alarm = setTimeout(() => quiet.abort(), QUIET); rest += read.decode(part, { stream: true }); const lines = rest.split('\n'); rest = lines.pop() ?? '';
            for (const l of lines) { if (!l.startsWith('data:')) continue; const d = l.slice(5).trim(); if (!d || d === '[DONE]') continue; let j: any; try { j = JSON.parse(d); } catch { continue; } if (j.error) throw new ModelBusy(`${p.label}: ${String(j.error.message || 'stopped').slice(0, 120)}`, 45_000); const c = j.choices?.[0]; if (typeof c?.delta?.content === 'string' && c.delta.content) { text += c.delta.content; begun = true; } else if (c?.delta?.reasoning || c?.delta?.reasoning_content) begun = true; // thinking is work too
              if (c?.finish_reason === 'length') cut = true; }
          }
          return { text, cut };
        } catch (e) { if (silent) throw new ModelBusy(`${p.label} had written nothing after ${Math.round(FIRST_WORD / 1000)} s`, 5 * 60_000); throw e; } finally { clearTimeout(alarm); clearTimeout(start); }
      };
      // Long work arrives piece by piece: a model that is still writing is never cut off, one that has gone quiet is.
      const long = total > 60_000; let { text, cut } = await ask(long); text = text.replace(/^\s*<think>[\s\S]*?<\/think>/i, '').trim();
      for (let n = 0; long && cut && text && !req.schema && n < 3 && Date.now() - began < total * 0.7; n++) { // it reached its own length limit: let it go on from there
        messages.splice(req.system ? 2 : 1, messages.length, { role: 'assistant', content: text }, { role: 'user', content: 'Go on exactly where you stopped, in the middle of the sentence if necessary. Do not repeat anything and do not comment.' });
        const more = await ask(true).catch(() => null); if (!more?.text.trim()) break; text = joinParts(text, more.text); cut = more.cut;
      }
      if (!text) throw new Error(`${p.label} returned an empty answer`); return text;
    },
  };
}

/** Registers every provider on the router; one without a key stays unavailable until a key is added. Returns names only, no secrets. */
export function registerFreeProviders(router: { register(a: ModelAdapter): void }, env: EnvSource = process.env, f: typeof fetch = fetch) {
  const registered: string[] = [];
  for (const p of PROVIDERS) for (const m of modelsFor(p, envOf(env))) { try { router.register(openAiCompatAdapter(p, m, env, f)); if (providerReady(p, envOf(env))) registered.push(`${p.id}:${m.id}`); } catch { /* already registered */ } }
  return { registered, missing: missingProviders(env) };
}
export const missingProviders = (env: EnvSource) => PROVIDERS.filter((p) => (p.suggest || p.local) && !providerReady(p, envOf(env))).map((p) => ({ provider: p.label, needs: (p.keyEnv || p.urlEnv)!, signup: p.signup }));
