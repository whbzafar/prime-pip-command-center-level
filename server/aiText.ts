/* One place that asks the free AI providers for JSON: Gemini first (several models, short retries), then Groq / OpenRouter if their keys exist.
   Returns null when nobody answers, so callers can fall back to rules instead of failing. */
import { aiKey, freeModels } from './agent/aiKeys.js';
const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const COMPAT = [
  { name: 'groq', key: () => aiKey('GROQ_API_KEY'), url: 'https://api.groq.com/openai/v1/chat/completions', get models() { return freeModels('groq', ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']); } },
  { name: 'openrouter', key: () => aiKey('OPENROUTER_API_KEY'), url: 'https://openrouter.ai/api/v1/chat/completions', get models() { return freeModels('openrouter', ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free']); } },
];
const transient = (m: string) => /\b(429|500|502|503|504)\b|overload|high demand|unavailable|timeout/i.test(m);

export const aiProvidersAvailable = (ai: any | null) => Boolean(ai) || COMPAT.some((c) => c.key());

export async function askJson(ai: any | null, prompt: string, temperature = 0.3, budgetMs = 40_000): Promise<{ text: string; model: string } | null> {
  const started = Date.now();
  if (ai) {
    for (const model of GEMINI_MODELS) {
      for (let attempt = 0; attempt < 2 && Date.now() - started < budgetMs; attempt++) {
        try {
          const r = await Promise.race([ai.models.generateContent({ model, contents: prompt, config: { temperature, responseMimeType: 'application/json' } }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 25_000))]) as any;
          const text = String(r?.text || '').trim();
          if (text) return { text, model };
          break;
        } catch (e: any) { if (!transient(String(e?.message || e))) break; await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); }
      }
    }
  }
  for (const c of COMPAT) {
    if (!c.key()) continue;
    for (const model of c.models) {
      if (Date.now() - started > budgetMs + 20_000) return null;
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 35_000);
      try {
        const r = await fetch(c.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key()}` }, body: JSON.stringify({ model, temperature, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }) });
        if (!r.ok) continue;
        const j: any = await r.json(); const text = String(j?.choices?.[0]?.message?.content || '').trim();
        if (text) return { text, model: `${c.name}/${model}` };
      } catch { /* next model */ } finally { clearTimeout(t); }
    }
  }
  return null;
}
