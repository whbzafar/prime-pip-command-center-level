import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * PRIME POINTER — share your screen, ask (typing or voice) "where do I click to …?", and Prime marks the spot on the live preview and says it.
 * One picture is sent only when you press Ask. Words written on screen are found by OCR on the Prime server; if an AI model is configured
 * it can also find icons, and its boxes are checked against the written text (boxes it could not check are drawn dashed and labelled "unverified").
 * The marks appear on this preview inside Prime — a web page cannot draw on your real desktop.
 */
const api = async (path: string, method = 'GET', body?: unknown) => { try { const r = await fetch(`/api/agent/core${path}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); return r.ok ? j : { ok: false, error: j.error || `Error ${r.status}` }; } catch { return { ok: false, error: 'Could not reach the Prime server.' }; } };
const rtl = (s: string) => /[\u0600-\u06ff]/.test(s);

export const PrimeGuide: React.FC = () => {
  const [open, setOpen] = useState(false); const [status, setStatus] = useState<any>(null); const [sharing, setSharing] = useState(false); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const [speak, setSpeak] = useState(true); const [listening, setListening] = useState(false);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const rec = useRef<any>(null); const clearT = useRef<any>(null); const escAt = useRef(0);

  useEffect(() => { if (open && !status) void api('/guide/status').then((s) => setStatus(s.ok ? s : { ok: false })); }, [open, status]);
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setSharing(false); setRes(null); try { window.speechSynthesis?.cancel(); } catch { /* none */ } }, []);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); try { window.speechSynthesis?.cancel(); } catch { /* none */ } clearTimeout(clearT.current); }, []);
  useEffect(() => { if (!sharing) return; const k = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const n = Date.now(); if (n - escAt.current < 800) stop(); escAt.current = n; }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [sharing, stop]);

  const share = async () => {
    setErr(''); if (!navigator.mediaDevices?.getDisplayMedia) { setErr('Your browser cannot share the screen. Use Chrome, Edge or Firefox on a computer.'); return; }
    try { const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); stream.current = s; s.getVideoTracks()[0].addEventListener('ended', stop); setSharing(true); setTimeout(() => { if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => undefined); } }, 0); }
    catch { setErr('Screen sharing was cancelled, so nothing is shared.'); }
  };
  const frame = (): string | null => { const v = video.current; if (!v || !v.videoWidth) return null; const sc = Math.min(1, 1600 / v.videoWidth); const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc); c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); };
  const ask = async (text = q) => {
    const question = text.trim(); if (!question || busy) return; setErr(''); const img = frame(); if (!img) { setErr('Share your screen first, then ask.'); return; }
    setBusy(true); setRes(null); const r = await api('/guide/look', 'POST', { image: img, question }); setBusy(false); if (!r.ok) { setErr(r.error || 'Could not read the screen.'); return; }
    setRes(r); clearTimeout(clearT.current); clearT.current = setTimeout(() => setRes((x: any) => (x ? { ...x, targets: [] } : x)), 25_000);
    if (speak && r.answer) { try { const u = new SpeechSynthesisUtterance(String(r.answer).slice(0, 400)); u.lang = rtl(r.answer) ? 'ur-PK' : 'en-US'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch { /* no voice */ } }
  };
  const talk = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) { setErr('Voice needs Chrome or Edge. Please type the question.'); return; }
    if (listening) { try { rec.current?.stop(); } catch { /* ignore */ } setListening(false); return; } const r = new SR(); r.continuous = false; r.interimResults = false; r.lang = 'en-US';
    r.onresult = (e: any) => { const t = String(e.results?.[0]?.[0]?.transcript || '').trim(); if (t) { setQ(t); void ask(t); } }; r.onend = () => setListening(false); r.onerror = () => setListening(false); rec.current = r; try { r.start(); setListening(true); } catch { setListening(false); }
  };

  return (
    <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.06] to-transparent p-4" data-testid="prime-guide">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="pg-toggle">
        <span><b className="text-cyan-200">Prime Pointer</b> <span className="text-sm text-slate-400">— share your screen and ask where to click; it marks the spot and tells you</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="rounded-xl border border-cyan-400/20 bg-black/20 p-3 text-xs text-slate-300" data-testid="pg-honest">
            One picture is sent only when you press <b>Ask</b>; nothing is stored. {status?.vision ? <>An AI model is on: <b>the picture is also sent to the AI provider this server uses</b> so it can find icons. Its boxes are checked against written text.</> : <>Words written on the screen are found by text reading on this server{status?.ocr ? '' : ' (not installed here)'}; the picture goes nowhere else. Icons without text need an AI model.</>} Marks appear on this preview, not on your real desktop. Press Esc twice to stop sharing.
          </p>
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert" data-testid="pg-error">{err}</p>}
          {!sharing ? <button type="button" className="rounded-lg bg-cyan-500/80 px-3 py-2 font-semibold text-black" onClick={share} data-testid="pg-start">Share my screen</button> : (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black" data-testid="pg-stage">
                <video ref={video} muted playsInline className="block w-full" data-testid="pg-video" />
                {(res?.targets || []).map((t: any, i: number) => (
                  <div key={i} data-testid={`pg-box-${i + 1}`} className={`pointer-events-none absolute animate-pulse rounded border-2 ${t.grounded ? 'border-emerald-400' : 'border-amber-300 border-dashed'}`} style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%`, width: `${t.w * 100}%`, height: `${t.h * 100}%`, boxShadow: '0 0 0 2px rgba(0,0,0,.6)' }}>
                    <span className={`absolute -top-5 left-0 whitespace-nowrap rounded px-1 text-xs font-bold text-black ${t.grounded ? 'bg-emerald-400' : 'bg-amber-300'}`}>{i + 1}{t.grounded ? '' : ' · unverified'}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ask(); }} placeholder='e.g. Where is the "Export" button?' className="min-w-[14rem] flex-1 rounded-lg border border-white/10 bg-black/30 p-2" data-testid="pg-question" dir="auto" maxLength={500} />
                <button type="button" className="rounded-lg bg-cyan-500/80 px-3 py-2 font-semibold text-black disabled:opacity-50" disabled={busy || !q.trim()} onClick={() => void ask()} data-testid="pg-ask">{busy ? 'Looking…' : 'Ask'}</button>
                <button type="button" className={`rounded-lg border px-3 py-2 ${listening ? 'border-rose-400 text-rose-200' : 'border-white/15'}`} onClick={talk} aria-pressed={listening} data-testid="pg-mic">{listening ? '● Listening…' : '🎤 Voice'}</button>
                <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} data-testid="pg-speak" /> Speak answers</label>
                <button type="button" className="rounded-lg border border-white/15 px-3 py-2" onClick={() => setRes((x: any) => (x ? { ...x, targets: [] } : x))} data-testid="pg-clear">Clear marks</button>
                <button type="button" className="rounded-lg border border-rose-400/40 px-3 py-2 text-rose-200" onClick={stop} data-testid="pg-stop">Stop sharing</button>
              </div>
              {res && <div className="rounded-lg bg-black/30 p-2" role="status" data-testid="pg-answer" dir="auto"><p>{res.answer}</p><p className="mt-1 text-xs text-slate-400">How: {res.method === 'ocr' ? 'text found on screen' : res.method === 'model+ocr' ? `AI model${res.model ? ` (${res.model})` : ''}, checked against written text` : res.method === 'model' ? 'AI model only (text reading unavailable)' : 'nothing could be read'}{(res.notes || []).map((n: string, i: number) => <span key={i} className="block text-amber-200">{n}</span>)}</p></div>}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
