import type { ModelAdapter, ModelRequest } from './modelRouter.js';

/**
 * FREE MODEL PROVIDERS — every OpenAI-compatible endpoint with a free tier, plus a local model server.
 * A provider is registered only when its key (or local URL) is present. Model lists can be overridden per provider with
 * an env var (e.g. GROQ_MODELS="model-a,model-b") because free-tier model names change; nothing here is hard-wired forever.
 * Keys are read at call time and never logged or returned by any route.
 */
export interface ProviderDef { id: string; label: string; url: string; keyEnv: string | null; urlEnv?: string; modelsEnv: string; models: Array<{ id: string; tier: 1 | 2 | 3; context: number; vision?: boolean }>; local?: boolean; signup: string }
export const PROVIDERS: ProviderDef[] = [
  { id: 'groq', label: 'Groq', url: 'https://api.groq.com/openai/v1/chat/completions', keyEnv: 'GROQ_API_KEY', modelsEnv: 'GROQ_MODELS', models: [{ id: 'llama-3.3-70b-versatile', tier: 3, context: 128_000 }, { id: 'llama-3.1-8b-instant', tier: 1, context: 128_000 }], signup: 'https://console.groq.com/keys (free)' },
  { id: 'cerebras', label: 'Cerebras', url: 'https://api.cerebras.ai/v1/chat/completions', keyEnv: 'CEREBRAS_API_KEY', modelsEnv: 'CEREBRAS_MODELS', models: [{ id: 'llama-3.3-70b', tier: 3, context: 64_000 }], signup: 'https://cloud.cerebras.ai (free tier)' },
  { id: 'mistral', label: 'Mistral', url: 'https://api.mistral.ai/v1/chat/completions', keyEnv: 'MISTRAL_API_KEY', modelsEnv: 'MISTRAL_MODELS', models: [{ id: 'mistral-small-latest', tier: 2, context: 32_000 }], signup: 'https://console.mistral.ai (free experiment plan)' },
  { id: 'openrouter', label: 'OpenRouter (free models)', url: 'https://openrouter.ai/api/v1/chat/completions', keyEnv: 'OPENROUTER_API_KEY', modelsEnv: 'OPENROUTER_MODELS', models: [{ id: 'meta-llama/llama-3.3-70b-instruct:free', tier: 3, context: 64_000 }, { id: 'google/gemma-3-27b-it:free', tier: 2, context: 64_000, vision: true }], signup: 'https://openrouter.ai/keys (free models need no credit)' },
  { id: 'github', label: 'GitHub Models', url: 'https://models.github.ai/inference/chat/completions', keyEnv: 'GITHUB_MODELS_TOKEN', modelsEnv: 'GITHUB_MODELS', models: [{ id: 'openai/gpt-4.1-mini', tier: 3, context: 64_000, vision: true }], signup: 'a GitHub fine-grained token with "models: read" (free, rate-limited)' },
  { id: 'local', label: 'Local model (Ollama / llama.cpp server)', url: '', keyEnv: null, urlEnv: 'LOCAL_LLM_URL', modelsEnv: 'LOCAL_LLM_MODELS', models: [{ id: 'qwen2.5:7b-instruct', tier: 2, context: 32_000 }], local: true, signup: 'install Ollama or llama.cpp on any machine, then set LOCAL_LLM_URL=http://host:11434/v1/chat/completions' },
];

type Env = Record<string, string | undefined>;
export const modelsFor = (p: ProviderDef, env: Env) => { const o = (env[p.modelsEnv] || '').split(',').map((s) => s.trim()).filter(Boolean); return o.length ? o.map((id, i) => ({ id, tier: (i === 0 ? 3 : 2) as 1 | 2 | 3, context: p.models[0].context, vision: false })) : p.models; };
export const providerReady = (p: ProviderDef, env: Env) => (p.keyEnv ? !!env[p.keyEnv] : true) && (p.urlEnv ? !!env[p.urlEnv] : !!p.url);

export function openAiCompatAdapter(p: ProviderDef, m: { id: string; tier: 1 | 2 | 3; context: number; vision?: boolean }, env: Env, f: typeof fetch = fetch, timeoutMs = 60_000): ModelAdapter {
  return {
    id: `${p.id}:${m.id}`, provider: p.id, tier: m.tier, local: !!p.local, contextTokens: m.context, vision: !!m.vision, json: true, costPer1kUsd: 0,
    complete: async (req: ModelRequest) => {
      const url = p.urlEnv ? env[p.urlEnv] : p.url; const key = p.keyEnv ? env[p.keyEnv] : undefined; if (!url || (p.keyEnv && !key)) throw new Error(`${p.label} is not configured`);
      const user: any = req.images?.length && m.vision ? [{ type: 'text', text: req.prompt }, ...req.images.map((d) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${d}` } }))] : req.prompt;
      const body: any = { model: m.id, temperature: req.temperature ?? 0.2, messages: [...(req.system ? [{ role: 'system', content: req.system }] : []), { role: 'user', content: user }] };
      if (req.schema) body.response_format = { type: 'json_object' };
      const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(p.id === 'openrouter' ? { 'HTTP-Referer': 'https://primepipfx.site', 'X-Title': 'Prime Agent' } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) { const t = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120); throw new Error(`${p.label} HTTP ${r.status}${t ? `: ${t}` : ''}`); }
      const j: any = await r.json(); const text = String(j?.choices?.[0]?.message?.content ?? '').trim(); if (!text) throw new Error(`${p.label} returned an empty answer`); return text;
    },
  };
}

/** Registers every configured provider on the router. Returns what was registered and what is missing (names only, no secrets). */
export function registerFreeProviders(router: { register(a: ModelAdapter): void }, env: Env = process.env, f: typeof fetch = fetch) {
  const registered: string[] = []; const missing: Array<{ provider: string; needs: string; signup: string }> = [];
  for (const p of PROVIDERS) {
    if (!providerReady(p, env)) { missing.push({ provider: p.label, needs: (p.keyEnv || p.urlEnv)!, signup: p.signup }); continue; }
    for (const m of modelsFor(p, env)) { try { router.register(openAiCompatAdapter(p, m, env, f)); registered.push(`${p.id}:${m.id}`); } catch { /* already registered */ } }
  }
  return { registered, missing };
}
