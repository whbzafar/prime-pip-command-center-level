/**
 * White-label: users never see which AI company or model powers PrimePipFX.
 * Rewrites provider and model names in the user-facing text fields of every API answer.
 */
const RULES: [RegExp, string][] = [
  [/\bGEMINI_API_KEY\b|\bGOOGLE_API_KEY\b/g, 'AI engine key'],
  [/\(?(?:https?:\/\/)?aistudio\.google\.com[^\s)]*\)?|\bgoogle\s+ai\s+studio\b|\bai\s*studio\b/gi, '(the AI settings)'],
  [/\b(?:models\/)?gemini[-\w.]*/gi, 'Prime AI'],
  [/\bgoogle\s+(?:gen(?:erative)?\s*ai|ai|deepmind|vertex(?:\s*ai)?)\b/gi, 'Prime AI'],
  [/\bGEMINI_API_KEY\b|\bGOOGLE_API_KEY\b/g, 'AI engine key'],
  [/\b(?:groq|openrouter)(?:\/[-\w.:]+)?/gi, 'Prime AI backup'],
  [/\b(?:meta-)?llama[-\w.:]*|\bgemma[-\w.:]*/gi, 'Prime AI backup'],
  [/\bGROQ_API_KEY\b|\bOPENROUTER_API_KEY\b/g, 'backup engine key'],
  [/\bnode-edge-tts\b|\bedge tts\b|\bMicrosoft Edge (?:online )?voice\b|ur-PK-\w+Neural|en-US-\w+Neural|\b[a-z]{2}-[A-Z]{2}-\w+Neural\b/g, 'Prime voice'],
];
export const brandText = (s: string) => RULES.reduce((t, [re, to]) => t.replace(re, to), s);
const FIELDS = new Set(['error', 'notice', 'hint', 'note', 'message', 'model', 'engine', 'engineSource', 'detail', 'warning', 'reason']);
export function brandScrub<T>(body: T): T {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const out: any = { ...(body as any) };
  for (const k of Object.keys(out)) {
    const v = out[k];
    if (typeof v === 'string' && (FIELDS.has(k) || /gemini|groq|openrouter|llama|ai studio/i.test(v) && v.length < 400)) out[k] = k === 'model' && /gemini|groq|openrouter|llama|gemma|gpt|claude/i.test(v) ? (/live news/i.test(v) ? brandText(v) : 'Prime AI') : brandText(v);
  }
  return out;
}
