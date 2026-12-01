/** Shared voice for Prime Agent, Tutor and Coach: natural server voice first, device voice as a backup; one speaker at a time. */
let audio: HTMLAudioElement | null = null; let seq = 0;
export const LANGS: { code: string; name: string }[] = [
  ['en-US', 'English'], ['ur-PK', 'اردو Urdu'], ['hi-IN', 'हिन्दी Hindi'], ['pa-IN', 'ਪੰਜਾਬੀ Punjabi'], ['ar-SA', 'العربية Arabic'], ['fa-IR', 'فارسی Persian'], ['bn-BD', 'বাংলা Bengali'],
  ['tr-TR', 'Türkçe Turkish'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['pt-BR', 'Português'], ['ru-RU', 'Русский'], ['id-ID', 'Indonesia'], ['ms-MY', 'Melayu'], ['zh-CN', '中文'],
].map(([code, name]) => ({ code, name }));
export const langName = (code: string) => (LANGS.find((l) => l.code === code)?.name || 'English').replace(/^[^A-Za-z]*\s*/, '') || 'English';
export function stopSpeaking() { seq++; try { audio?.pause(); } catch { /* */ } window.speechSynthesis?.cancel(); }
export async function speak(text: string, lang: string, onState?: (speaking: boolean) => void): Promise<void> {
  const id = ++seq; const clean = text.replace(/https?:\/\/\S+/g, '').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1400);
  if (!clean) return; onState?.(true);
  const m = /^(.{12,220}?[.!?۔؟])\s+(.+)$/.exec(clean); const parts = m ? [m[1], m[2]] : [clean];
  const blobs = parts.map((p) => fetch('/api/agent/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: p.slice(0, 900), lang }) }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('tts')))));
  blobs.forEach((b) => b.catch(() => undefined));
  try {
    for (const b of blobs) {
      const blob = await b; if (id !== seq) return;
      await new Promise<void>((ok, bad) => { const url = URL.createObjectURL(blob); audio = audio || new Audio(); audio.src = url; audio.onended = () => { URL.revokeObjectURL(url); ok(); }; audio.onerror = () => { URL.revokeObjectURL(url); bad(new Error('audio')); }; audio.play().catch(bad); });
      if (id !== seq) return;
    }
  } catch {
    if (id !== seq) return;
    await new Promise<void>((ok) => { const s = window.speechSynthesis; if (!s) return ok(); const u = new SpeechSynthesisUtterance(clean.slice(0, 700)); u.lang = lang; const v = s.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang.split('-')[0])); if (v) u.voice = v; u.onend = () => ok(); u.onerror = () => ok(); s.cancel(); s.speak(u); });
  } finally { if (id === seq) onState?.(false); }
}
/** Listen once until the speaker pauses; resolves with the words heard ('' if nothing). */
export function listenOnce(lang: string, onPartial?: (t: string) => void): { promise: Promise<string>; stop: () => void } {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return { promise: Promise.reject(new Error('Voice input needs Chrome or Edge. You can type instead.')), stop: () => undefined };
  const r = new SR(); r.lang = lang; r.continuous = true; r.interimResults = true; let text = ''; let t: any;
  const promise = new Promise<string>((resolve, reject) => {
    r.onresult = (e: any) => { let fin = '', int = ''; for (let i = 0; i < e.results.length; i++) { const tr = e.results[i][0].transcript; if (e.results[i].isFinal) fin += tr + ' '; else int += tr; } text = fin; onPartial?.((fin + int).trim()); clearTimeout(t); t = setTimeout(() => { try { r.stop(); } catch { /* */ } }, 1800); };
    r.onerror = (e: any) => { if (e?.error === 'not-allowed') reject(new Error('Microphone permission was declined.')); };
    r.onend = () => { clearTimeout(t); resolve(text.trim()); };
    try { r.start(); } catch (e) { reject(e); }
  });
  return { promise, stop: () => { try { r.stop(); } catch { /* */ } } };
}
export const savedLang = () => { try { return localStorage.getItem('primepip_agent_lang') || 'en-US'; } catch { return 'en-US'; } };
