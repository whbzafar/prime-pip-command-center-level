import { readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

/* Voice-over for the live tour videos.
   Primary: Azure AI Speech neural voices (free tier available). Urdu = ur-PK-UzmaNeural (Pakistani Urdu, female).
   Fallbacks (free, no key): Microsoft Edge online voice via node-edge-tts (same Uzma voice), then Google Translate speech (free, keyless, Urdu female), then a keyless service whose Urdu is not guaranteed. */

const timeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
export const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
export const VOICES = {
  ur: { name: 'ur-PK-UzmaNeural', lang: 'ur-PK', label: 'Uzma · Pakistani Urdu, female' },
  en: { name: 'en-US-JennyNeural', lang: 'en-US', label: 'Jenny · English, female' },
} as const;

export const MALE_VOICES = {
  ur: { name: 'ur-PK-AsadNeural', lang: 'ur-PK', label: 'Asad · Pakistani Urdu, male' },
  en: { name: 'en-US-GuyNeural', lang: 'en-US', label: 'Guy · English, male' },
} as const;
export type Gender = 'male' | 'female';
const pick = (lang: 'ur' | 'en', gender: Gender) => (gender === 'male' ? MALE_VOICES : VOICES)[lang];

export function buildSsml(text: string, lang: 'ur' | 'en' = 'ur', gender: Gender = 'female'): string {
  const v = pick(lang, gender);
  return `<speak version='1.0' xml:lang='${v.lang}'><voice xml:lang='${v.lang}' name='${v.name}'><prosody rate='-4%' pitch='+2%'>${escapeXml(text)}</prosody></voice></speak>`;
}

export function voiceStatus() {
  const azure = !!process.env.AZURE_SPEECH_KEY;
  return { azure, region: process.env.AZURE_SPEECH_REGION || 'eastus', voice: VOICES.ur.label, primary: azure ? "Azure AI Speech (recommended)" : "Free voices (Edge Uzma, then Google Urdu) need no key; set AZURE_SPEECH_KEY for the most natural Pakistani Urdu" };
}

/** Free Microsoft Edge online voices (same Uzma voice, no key) through the MIT-licensed node-edge-tts package. */
export let lastEdgeError = "";
export async function edgeSpeech(text: string, lang: "ur" | "en" = "ur", gender: Gender = "female"): Promise<Buffer | null> {
  const path = join(tmpdir(), `pp-tts-${randomUUID()}.mp3`);
  try {
    const { EdgeTTS } = await import("node-edge-tts");
    const v = pick(lang, gender);
    // a touch faster than the default and slightly lower pitch for the male voice: closer to how people really speak
    const tts = new EdgeTTS({ voice: v.name, lang: v.lang, outputFormat: "audio-24khz-96kbitrate-mono-mp3", rate: "+5%", pitch: gender === "male" ? "-3%" : "default" } as any);
    await timeout(tts.ttsPromise(text, path), 25000);
    const buf = await readFile(path);
    if (!buf.length) lastEdgeError = "empty audio"; else lastEdgeError = "";
    return buf.length ? buf : null;
  } catch (e: any) { lastEdgeError = String(e?.message || e?.code || e).slice(0, 200); return null; }
  finally { unlink(path).catch(() => {}); }
}

/** Splits text into pieces of at most `max` characters, at sentence marks first, then at spaces. Pure, so it is unit tested. */
export function splitForTts(text: string, max = 180): string[] {
  const out: string[] = [];
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?۔؟])\s+/);
  let cur = '';
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const s of sentences) {
    if (s.length > max) {
      push();
      for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > max) push(); cur = (cur + ' ' + w).trim(); }
      push();
    } else if ((cur + ' ' + s).trim().length > max) { push(); cur = s; } else cur = (cur + ' ' + s).trim();
  }
  push();
  return out;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
/** Free keyless Urdu or English voice from Google Translate speech (female). Text is cut into short pieces and joined. */
export async function googleSpeech(text: string, lang: 'ur' | 'en' = 'ur'): Promise<Buffer | null> {
  try {
    const parts = splitForTts(text, 180); if (!parts.length) return null;
    const bufs: Buffer[] = [];
    for (const q of parts) {
      const r = await timeout(fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' } }), 15000);
      if (!r.ok || !(r.headers.get('content-type') || '').includes('audio')) return null;
      bufs.push(Buffer.from(await r.arrayBuffer()));
    }
    const all = Buffer.concat(bufs); return all.length > 500 ? all : null;
  } catch { return null; }
}

const trCache = new Map<string, string>();
/** English to Urdu (script) through the free Google Translate web endpoint. Returns the input unchanged when it cannot translate. */
export async function translateUrdu(text: string): Promise<string> {
  const t = text.replace(/\s+/g, ' ').trim(); if (!t) return t;
  const hit = trCache.get(t); if (hit) return hit;
  try {
    const r = await timeout(fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ur&dt=t&q=${encodeURIComponent(t.slice(0, 900))}`, { headers: { 'User-Agent': UA } }), 12000);
    if (!r.ok) return t;
    const j: any = await r.json(); const ur = (j?.[0] || []).map((x: any) => x?.[0] || '').join('').trim();
    if (!/[\u0600-\u06FF]/.test(ur)) return t;
    if (trCache.size > 800) trCache.delete(trCache.keys().next().value as string);
    trCache.set(t, ur); return ur;
  } catch { return t; }
}

export async function urduSpeech(text: string, lang: 'ur' | 'en' = 'ur', trace?: string[], gender: Gender = 'female'): Promise<Buffer | null> {
  const note = (m: string) => { trace?.push(m); };
  const key = process.env.AZURE_SPEECH_KEY; const region = process.env.AZURE_SPEECH_REGION || 'eastus';
  if (key) {
    try {
      const r = await timeout(fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3', 'User-Agent': 'PrimePipFX' },
        body: buildSsml(text, lang, gender),
      }), 20000);
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      note(`azure: HTTP ${r.status}`);
    } catch (e: any) { note(`azure: ${String(e?.message || e).slice(0, 80)}`); }
  }
  let edge = await edgeSpeech(text, lang, gender); for (let k = 0; !edge && k < 3; k++) { await new Promise((r) => setTimeout(r, 700 * (k + 1))); edge = await edgeSpeech(text, lang, gender); }
  if (edge) { note('edge: ok'); return edge; }
  note(`edge: failed (${lastEdgeError || 'no audio'})`);
  const goog = await googleSpeech(text, lang);
  if (goog) { note('google: ok'); return goog; }
  note('google: failed (no audio)');
  try {
    const r = await timeout(fetch(`https://text.pollinations.ai/${encodeURIComponent(text)}?model=openai-audio&voice=nova`), 25000);
    if (r.ok && (r.headers.get('content-type') || '').includes('audio')) { note('pollinations: ok'); return Buffer.from(await r.arrayBuffer()); }
    note(`pollinations: HTTP ${r.status}`);
  } catch (e: any) { note(`pollinations: ${String(e?.message || e).slice(0, 80)}`); }
  return null;
}

/** Natural neural voice per spoken language (free Microsoft Edge voices, no key). Used by Prime Agent live talk. */
export const AGENT_VOICES: Record<string, string> = {
  'en-US': 'en-US-AvaNeural', 'ur-PK': 'ur-PK-UzmaNeural', 'hi-IN': 'hi-IN-SwaraNeural', 'pa-IN': 'pa-IN-OjasNeural', 'ar-SA': 'ar-SA-ZariyahNeural',
  'fa-IR': 'fa-IR-DilaraNeural', 'bn-BD': 'bn-BD-NabanitaNeural', 'ta-IN': 'ta-IN-PallaviNeural', 'te-IN': 'te-IN-ShrutiNeural', 'mr-IN': 'mr-IN-AarohiNeural',
  'gu-IN': 'gu-IN-DhwaniNeural', 'tr-TR': 'tr-TR-EmelNeural', 'es-ES': 'es-ES-ElviraNeural', 'fr-FR': 'fr-FR-DeniseNeural', 'de-DE': 'de-DE-KatjaNeural',
  'it-IT': 'it-IT-ElsaNeural', 'pt-BR': 'pt-BR-FranciscaNeural', 'ru-RU': 'ru-RU-SvetlanaNeural', 'uk-UA': 'uk-UA-PolinaNeural', 'pl-PL': 'pl-PL-ZofiaNeural',
  'nl-NL': 'nl-NL-ColetteNeural', 'id-ID': 'id-ID-GadisNeural', 'ms-MY': 'ms-MY-YasminNeural', 'vi-VN': 'vi-VN-HoaiMyNeural', 'th-TH': 'th-TH-PremwadeeNeural',
  'zh-CN': 'zh-CN-XiaoxiaoNeural', 'ja-JP': 'ja-JP-NanamiNeural', 'ko-KR': 'ko-KR-SunHiNeural', 'sw-KE': 'sw-KE-ZuriNeural', 'he-IL': 'he-IL-HilaNeural',
  'el-GR': 'el-GR-AthinaNeural', 'sv-SE': 'sv-SE-SofieNeural', 'ro-RO': 'ro-RO-AlinaNeural', 'fil-PH': 'fil-PH-BlessicaNeural',
};
/** The same service's male voices, for stories, dialogues and voice-overs. */
export const AGENT_MALE: Record<string, string> = {
  'en-US': 'en-US-AndrewNeural', 'ur-PK': 'ur-PK-AsadNeural', 'hi-IN': 'hi-IN-MadhurNeural', 'ar-SA': 'ar-SA-HamedNeural', 'fa-IR': 'fa-IR-FaridNeural', 'bn-BD': 'bn-BD-PradeepNeural', 'tr-TR': 'tr-TR-AhmetNeural', 'es-ES': 'es-ES-AlvaroNeural', 'fr-FR': 'fr-FR-HenriNeural',
  'de-DE': 'de-DE-ConradNeural', 'it-IT': 'it-IT-DiegoNeural', 'pt-BR': 'pt-BR-AntonioNeural', 'ru-RU': 'ru-RU-DmitryNeural', 'id-ID': 'id-ID-ArdiNeural', 'zh-CN': 'zh-CN-YunxiNeural', 'ja-JP': 'ja-JP-KeitaNeural', 'ko-KR': 'ko-KR-InJoonNeural',
};
export async function agentSpeech(text: string, locale: string, gender: Gender = 'female'): Promise<{ audio: Buffer; engine: string } | null> {
  const voice = (gender === 'male' && AGENT_MALE[locale]) || AGENT_VOICES[locale] || AGENT_VOICES['en-US'];
  const lang = AGENT_VOICES[locale] ? locale : 'en-US';
  const path = join(tmpdir(), `pp-agent-${randomUUID()}.mp3`);
  try {
    const { EdgeTTS } = await import('node-edge-tts');
    const tts = new EdgeTTS({ voice, lang, outputFormat: 'audio-24khz-48kbitrate-mono-mp3', rate: '+4%' } as any);
    await timeout(tts.ttsPromise(text, path), 12000);
    const buf = await readFile(path);
    if (buf.length > 500) return { audio: buf, engine: voice };
  } catch { /* fall through to Google */ } finally { unlink(path).catch(() => {}); }
  // Free fallback: Google Translate speech supports most of these languages.
  try {
    const tl = lang.split('-')[0] === 'fil' ? 'tl' : lang.split('-')[0];
    const parts = splitForTts(text, 180); const bufs: Buffer[] = [];
    for (const q of parts) {
      const r = await timeout(fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' } }), 12000);
      if (!r.ok || !(r.headers.get('content-type') || '').includes('audio')) return null;
      bufs.push(Buffer.from(await r.arrayBuffer()));
    }
    const all = Buffer.concat(bufs); return all.length > 500 ? { audio: all, engine: `google-${tl}` } : null;
  } catch { return null; }
}
