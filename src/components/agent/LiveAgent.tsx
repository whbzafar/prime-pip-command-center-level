import React, { useEffect, useRef, useState } from 'react';
import { agentApi, queuePush } from '../../utils/agentCloud';
import { loadNotes, saveNotes, retrieve, type Note } from '../../utils/agentMemory';

/**
 * Prime Agent · REALTIME. One open voice line to Gemini Live:
 *  - you speak, it answers in a natural voice within about a second, and you can interrupt it any time;
 *  - share your screen (canvas, MT5, a course video) and it sees a frame every second;
 *  - while talking it can act: store lessons, build and backtest rules, start the live market watch, read the market, build pages.
 * The server only issues a short-lived token; audio and video go straight from your browser to Google.
 */
interface Props { onRule: (rule: any) => void; onRunBacktest: () => void; onPage?: (p: { title: string; html: string }) => void }
interface Line { who: 'you' | 'agent' | 'tool'; text: string; at: number }

const VOICES = ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Orus'];
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';

const TOOLS = [{ functionDeclarations: [
  { name: 'save_lesson', description: 'Store one distinct concept the teacher just taught, in clear standalone words with his exact numbers.', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, text: { type: 'STRING' }, tags: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['title', 'text'] } },
  { name: 'make_rule', description: 'Turn the taught setup into a strict testable rule. rule_json is a JSON object: {name, direction:"long"|"short", entry:[conditions], stop:{atrPeriod, atrMult}, targetR, maxBars}. Conditions: price_above_ema{period}, price_below_ema{period}, ema_cross_up{fast,slow}, ema_cross_down{fast,slow}, rsi_below{period,level}, rsi_above{period,level}, breakout_high{lookback}, breakout_low{lookback}, atr_above_avg{period,mult}, hours_utc{from,to}, liquidity_sweep_low{swing,lookback}, liquidity_sweep_high{swing,lookback}, bos_up{swing}, bos_down{swing}, choch_up{swing}, choch_down{swing}, fvg_retest_bull{maxAge}, fvg_retest_bear{maxAge}, ob_retest_bull{swing,maxAge}, ob_retest_bear{swing,maxAge}, macd_cross_up{fast,slow,signal}, macd_cross_down{fast,slow,signal}, bb_below_lower{period,mult}, bb_above_upper{period,mult}, adx_above{period,level}, stoch_below{period,level}, stoch_above{period,level}, engulfing_bull{}, engulfing_bear{}, pinbar_bull{ratio}, pinbar_bear{ratio}. Smart-money mapping: a liquidity sweep = wick beyond the last confirmed swing and close back inside (typical swing 2-3, lookback 30-60); FVG retest = price taps an unfilled fair value gap; order block retest = price retests the last opposite candle before a break of structure; BOS/CHoCH = first close beyond the last swing (CHoCH when the previous break was the other way). Only encode what was taught; ask about anything missing instead.', parameters: { type: 'OBJECT', properties: { rule_json: { type: 'STRING' } }, required: ['rule_json'] } },
  { name: 'run_backtest', description: 'Backtest the current rule on real XAUUSD history (results appear in the Rule lab).', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'start_market_watch', description: 'Start live XAUUSD watching of all saved rules with spoken alerts.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'read_market', description: 'Get the live gold price and, for each saved rule, which conditions are met right now with real values.', parameters: { type: 'OBJECT', properties: { timeframe: { type: 'STRING', enum: ['m15', 'h1', 'h4'] } } } },
  { name: 'committee_review', description: 'Before acting on a setup, convene the trade committee: a bull analyst, a bear analyst and a risk manager argue from the live condition values and the teacher\'s rules; the chair says take, wait or skip. Use when he asks "should I take it", "what do you think of this setup" or before any trade idea.', parameters: { type: 'OBJECT', properties: { rule_name: { type: 'STRING' }, timeframe: { type: 'STRING', enum: ['m15', 'h1', 'h4'] } } } },
  { name: 'search_memory', description: 'Search the lessons the teacher taught before.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] } },
  { name: 'export_mt5', description: 'Generate the MetaTrader 5 Expert Advisor (.mq5) for a saved rule by name, and download it for the teacher.', parameters: { type: 'OBJECT', properties: { rule_name: { type: 'STRING' } }, required: ['rule_name'] } },
  { name: 'build_page', description: 'Build a self-contained HTML page or small tool (inline CSS/JS, under 60KB).', parameters: { type: 'OBJECT', properties: { title: { type: 'STRING' }, html: { type: 'STRING' } }, required: ['title', 'html'] } },
] }];

function systemText(notes: Note[], rules: any[]) {
  const mem = notes.slice(0, 40).map((n) => `- ${n.title}: ${n.text.slice(0, 400)}`).join('\n').slice(0, 14000);
  return `You are Prime Agent, the live trading apprentice of Wahab, founder of PrimePipFX (he mainly trades XAUUSD gold).
You are in a real-time voice call. Speak naturally and briefly (1-3 sentences unless asked for more). Always reply in the language Wahab is speaking (Urdu, Roman Urdu, English, Hindi or any other); switch when he switches.
When he teaches: confirm what you understood in one sentence, ask at most one sharp question, and call save_lesson for each distinct concept. When he asks you to build, test, watch or check the market: call the tool immediately, then tell him what happened. Never invent prices, results or rules; use read_market for live prices and search_memory for what he taught. You never place real trades.
If his screen is shared you see it as images: describe only what is really visible.

WHAT HE HAS TAUGHT YOU SO FAR:
${mem || '(nothing yet)'}

HIS SAVED RULES:
${rules.slice(0, 12).map((r) => `- ${r.name} (${r.direction}): ${JSON.stringify(r.entry)}`).join('\n') || '(none)'}`;
}

const b64 = (buf: ArrayBuffer) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=[];}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){const s=Math.max(-1,Math.min(1,c[k]));this.b.push(s<0?s*0x8000:s*0x7fff);}if(this.b.length>=1600){this.port.postMessage(new Int16Array(this.b).buffer,[]);this.b=[];}}return true;}}registerProcessor('pcm16',P);`;

export const LiveAgent: React.FC<Props> = ({ onRule, onRunBacktest, onPage }) => {
  const [state, setState] = useState<'off' | 'connecting' | 'live' | 'error'>('off');
  const [speaking, setSpeaking] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [screen, setScreen] = useState(false);
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem('ppfx_live_voice') || 'Kore'; } catch { return 'Kore'; } });
  const [lines, setLines] = useState<Line[]>([]);
  const [err, setErr] = useState('');
  const [model, setModel] = useState('');
  const ws = useRef<WebSocket | null>(null);
  const inCtx = useRef<AudioContext | null>(null);
  const outCtx = useRef<AudioContext | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const disp = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const frameTimer = useRef<any>(null);
  const playHead = useRef(0);
  const sources = useRef<AudioBufferSourceNode[]>([]);
  const resumeHandle = useRef<string | null>(null);
  const wanted = useRef(false);
  const modelIdx = useRef(0);
  const rulesRef = useRef<any[]>([]);
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [lines.length]);
  useEffect(() => () => { wanted.current = false; stopAll(); }, []);
  useEffect(() => { try { rulesRef.current = JSON.parse(localStorage.getItem('primepip_agent_lessons_v1') || '[]').map((l: any) => l.rule).filter((r: any) => r?.name); } catch { rulesRef.current = []; } }, [state]);

  const add = (who: Line['who'], text: string) => setLines((x) => {
    const last = x[x.length - 1];
    if (last && last.who === who && who !== 'tool' && Date.now() - last.at < 4000) return [...x.slice(0, -1), { ...last, text: last.text + text, at: Date.now() }];
    return [...x, { who, text, at: Date.now() }].slice(-80);
  });
  const send = (o: any) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(o)); };

  const flushPlayback = () => { sources.current.forEach((s) => { try { s.stop(); } catch { /* */ } }); sources.current = []; playHead.current = 0; setSpeaking(false); };
  const play = (data: string) => {
    const ctx = outCtx.current; if (!ctx) return;
    const bin = atob(data); const n = bin.length / 2; const buf = ctx.createBuffer(1, n, 24000); const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) { const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); ch[i] = (v >= 0x8000 ? v - 0x10000 : v) / 0x8000; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
    const t = Math.max(ctx.currentTime + 0.02, playHead.current); src.start(t); playHead.current = t + buf.duration;
    sources.current.push(src); setSpeaking(true);
    src.onended = () => { sources.current = sources.current.filter((s) => s !== src); if (!sources.current.length) setSpeaking(false); };
  };

  // ── tools the agent calls while talking ──
  const runTool = async (name: string, args: any): Promise<any> => {
    try {
      if (name === 'save_lesson') {
        const n: Note = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: String(args.title || 'Lesson').slice(0, 100), text: String(args.text || '').slice(0, 3000), tags: Array.isArray(args.tags) ? args.tags.slice(0, 8) : [], at: Date.now(), source: screen ? 'screen' : 'taught' };
        const all = [n, ...loadNotes()]; saveNotes(all); queuePush({ notes: all }); window.dispatchEvent(new Event('ppfx-notes-changed')); add('tool', `💾 Learned: ${n.title}`);
        return { saved: true, totalLessons: all.length };
      }
      if (name === 'make_rule') {
        let rule: any; try { rule = JSON.parse(args.rule_json); } catch { return { error: 'rule_json is not valid JSON' }; }
        const v = await fetch('/api/agent/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule }) }).then((r) => r.json());
        if (!v.ok) return { error: 'rule incomplete', ask: (v.questions || []).map((q: any) => q.ask) };
        onRule(v.rule); add('tool', `⚙️ Rule built: ${v.rule.name}`); return { built: true, rule: v.rule };
      }
      if (name === 'run_backtest') { onRunBacktest(); add('tool', '▶️ Backtest started in the Rule lab'); return { started: true, note: 'Results appear in the Rule lab in a few seconds.' }; }
      if (name === 'start_market_watch') { window.dispatchEvent(new Event('ppfx-agent-watch')); add('tool', '📡 Live Market Watch started'); return { started: true }; }
      if (name === 'read_market') {
        const tf = ['m15', 'h1', 'h4'].includes(args.timeframe) ? args.timeframe : 'h1';
        const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=400&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
        if (!h?.ok) return { error: 'live candles unavailable' };
        const j = await fetch('/api/agent/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tf, candles: h.candles, rules: rulesRef.current }) }).then((r) => r.json());
        add('tool', `📈 Read market: gold ${j.price?.toFixed?.(2)}`);
        return { price: j.price, timeframe: tf, marketStale: j.stale, setups: (j.scans || []).map((s: any) => ({ name: s.name, met: `${s.met}/${s.total}`, ready: s.ready, checks: s.checks.map((c: any) => `${c.ok ? 'OK' : 'NO'}: ${c.text}`), plan: s.plan, history: s.history })) };
      }
      if (name === 'committee_review') {
        const tf = ['m15', 'h1', 'h4'].includes(args.timeframe) ? args.timeframe : 'h1';
        const want = rulesRef.current.filter((r) => !args.rule_name || String(r.name).toLowerCase() === String(args.rule_name).toLowerCase());
        if (!want.length) return { error: 'no saved rule with that name' };
        const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=400&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
        const sc = await fetch('/api/agent/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tf, candles: h.candles, rules: want.slice(0, 1) }) }).then((r) => r.json());
        const setup = sc.scans?.[0]; if (!setup) return { error: 'could not read the setup' };
        const j = await agentApi('/committee', { setup, price: sc.price, lang: 'the language Wahab is speaking' });
        add('tool', `🏛 Committee: ${String(j.verdict).toUpperCase()} — ${j.reason}`);
        return { verdict: j.verdict, reason: j.reason, bull: j.bull, bear: j.bear, risk: j.risk };
      }
      if (name === 'search_memory') { const r = retrieve(loadNotes(), String(args.query || ''), 6); return { lessons: r.map((n) => ({ title: n.title, text: n.text.slice(0, 800) })) }; }
      if (name === 'export_mt5') {
        const r = rulesRef.current.find((x) => String(x.name).toLowerCase() === String(args.rule_name || '').toLowerCase()) || rulesRef.current[0];
        if (!r) return { error: 'no saved rule yet' };
        const j = await fetch('/api/agent/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule: r, target: 'mql5' }) }).then((x) => x.json());
        if (!j.ok) return { error: 'rule incomplete' };
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j.code], { type: 'text/plain' })); a.download = j.filename; a.click();
        add('tool', `🤖 MT5 Expert Advisor downloaded: ${j.filename}`);
        return { downloaded: j.filename, howToUse: 'Copy into MT5 > File > Open Data Folder > MQL5/Experts, compile in MetaEditor, test in Strategy Tester, then attach to an XAUUSD chart on a demo account.' };
      }
      if (name === 'build_page') { const p = { title: String(args.title || 'Page').slice(0, 80), html: String(args.html || '').slice(0, 60000) }; onPage?.(p); add('tool', `🌐 Built page: ${p.title}`); return { built: true }; }
      return { error: `unknown tool ${name}` };
    } catch (e: any) { return { error: e?.message || 'tool failed' }; }
  };

  const onMessage = async (ev: MessageEvent) => {
    let m: any; try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : await (ev.data as Blob).text()); } catch { return; }
    if (m.setupComplete) { setState('live'); setErr(''); return; }
    if (m.sessionResumptionUpdate?.newHandle) resumeHandle.current = m.sessionResumptionUpdate.newHandle;
    if (m.goAway) { add('tool', '↻ Refreshing the connection…'); reconnect(); return; }
    const sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) flushPlayback();
      for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data && String(p.inlineData.mimeType || '').startsWith('audio')) play(p.inlineData.data);
      if (sc.inputTranscription?.text) { add('you', sc.inputTranscription.text); setHearing(true); }
      if (sc.outputTranscription?.text) { add('agent', sc.outputTranscription.text); setHearing(false); }
      if (sc.turnComplete) setHearing(false);
    }
    if (m.toolCall?.functionCalls?.length) {
      const functionResponses = [];
      for (const fc of m.toolCall.functionCalls) functionResponses.push({ id: fc.id, name: fc.name, response: { result: await runTool(fc.name, fc.args || {}) } });
      send({ toolResponse: { functionResponses } });
    }
  };

  const connect = async () => {
    setState('connecting'); setErr('');
    let tok: any;
    try { tok = await agentApi('/live/token', { model: ['gemini-3.1-flash-live-preview', 'gemini-3.8-live', 'gemini-2.5-flash-native-audio-preview-12-2025'][modelIdx.current] }); } catch (e: any) { setState('error'); setErr(e.message); return; }
    setModel(tok.model);
    const sock = new WebSocket(`${WS}?access_token=${encodeURIComponent(tok.token)}`); ws.current = sock;
    let ready = false;
    sock.onopen = () => {
      const notes = loadNotes();
      sock.send(JSON.stringify({ setup: {
        model: `models/${tok.model}`,
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
        systemInstruction: { parts: [{ text: systemText(notes, rulesRef.current) }] },
        tools: TOOLS,
        inputAudioTranscription: {}, outputAudioTranscription: {},
        contextWindowCompression: { slidingWindow: {} },
        sessionResumption: resumeHandle.current ? { handle: resumeHandle.current } : {},
      } }));
    };
    sock.onmessage = (e) => { if (!ready && String(e.data).includes('setupComplete')) ready = true; void onMessage(e); };
    sock.onclose = (e) => {
      if (ws.current !== sock) return;
      if (!ready && wanted.current && modelIdx.current < 2) { modelIdx.current++; void connect(); return; } // that model is not available: try the next one
      if (wanted.current && ready) { reconnect(); return; }
      if (wanted.current) { setState('error'); setErr(`The live connection closed${e.reason ? `: ${e.reason}` : ''}. Press Start again.`); wanted.current = false; stopAll(); }
    };
  };
  const reconnect = () => { const old = ws.current; ws.current = null; try { old?.close(); } catch { /* */ } if (wanted.current) void connect(); };

  const startAudio = async () => {
    mic.current = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new AudioContext({ sampleRate: 16000 }); inCtx.current = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(ctx, 'pcm16');
    node.port.onmessage = (e) => send({ realtimeInput: { audio: { data: b64(e.data), mimeType: 'audio/pcm;rate=16000' } } });
    ctx.createMediaStreamSource(mic.current).connect(node);
    outCtx.current = new AudioContext({ sampleRate: 24000 });
  };
  const start = async () => {
    wanted.current = true; modelIdx.current = 0; resumeHandle.current = null; setLines([]);
    try { await startAudio(); } catch (e: any) { setState('error'); setErr(e?.name === 'NotAllowedError' ? 'Microphone permission was declined.' : `Microphone could not start: ${e?.message || e}`); wanted.current = false; return; }
    await connect();
  };
  function stopAll() {
    clearInterval(frameTimer.current);
    try { ws.current?.close(); } catch { /* */ } ws.current = null;
    mic.current?.getTracks().forEach((t) => t.stop()); mic.current = null;
    disp.current?.getTracks().forEach((t) => t.stop()); disp.current = null; setScreen(false);
    flushPlayback(); try { inCtx.current?.close(); outCtx.current?.close(); } catch { /* */ } inCtx.current = null; outCtx.current = null;
  }
  const stop = () => { wanted.current = false; stopAll(); setState('off'); };

  const toggleScreen = async () => {
    if (screen) { clearInterval(frameTimer.current); disp.current?.getTracks().forEach((t) => t.stop()); disp.current = null; setScreen(false); return; }
    try {
      const s = await (navigator.mediaDevices as any).getDisplayMedia({ video: { frameRate: 2 }, audio: false }); disp.current = s; setScreen(true);
      s.getVideoTracks()[0].addEventListener('ended', () => { clearInterval(frameTimer.current); setScreen(false); });
      setTimeout(() => { if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => undefined); } }, 50);
      const c = document.createElement('canvas');
      frameTimer.current = setInterval(() => {
        const v = video.current; if (!v || !v.videoWidth || ws.current?.readyState !== 1) return;
        const w = Math.min(1024, v.videoWidth), h = Math.round((v.videoHeight * w) / v.videoWidth); c.width = w; c.height = h;
        c.getContext('2d')!.drawImage(v, 0, 0, w, h);
        send({ realtimeInput: { video: { data: c.toDataURL('image/jpeg', 0.6).split(',')[1], mimeType: 'image/jpeg' } } });
      }, 1000);
      add('tool', '🖥 Screen shared: the agent now sees it every second.');
    } catch { setErr('Screen sharing was not started (declined, or not supported on this device; use a laptop).'); }
  };
  const typeMsg = (t: string) => { if (!t.trim()) return; add('you', t); send({ realtimeInput: { text: t } }); };
  const [typed, setTyped] = useState('');

  const live = state === 'live';
  return (
    <div className="rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/[0.07] via-slate-950 to-cyan-500/[0.06] p-4" data-testid="live-agent">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">⚡ Realtime Agent <span className="ml-1 text-xs font-normal text-slate-400">instant voice · sees your screen · acts while it talks</span></h2>
        <select value={voice} disabled={live} onChange={(e) => { setVoice(e.target.value); try { localStorage.setItem('ppfx_live_voice', e.target.value); } catch { /* */ } }} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm">{VOICES.map((v) => <option key={v}>{v}</option>)}</select>
        {state !== 'off' && state !== 'error' && <button onClick={toggleScreen} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm">{screen ? '■ Stop screen' : '🖥 Share screen'}</button>}
        <button data-testid="live-toggle" onClick={state === 'off' || state === 'error' ? start : stop} className={`rounded-xl px-5 py-2 text-sm font-black ${state === 'off' || state === 'error' ? 'bg-gradient-to-r from-fuchsia-400 to-cyan-400 text-black' : 'bg-rose-500 text-white'}`}>
          {state === 'off' || state === 'error' ? '🎙 Start realtime call' : state === 'connecting' ? 'Connecting… (tap to cancel)' : '■ End call'}
        </button>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
        <span className={`rounded-full px-3 py-1 font-bold ${live ? (speaking ? 'bg-cyan-400/20 text-cyan-200' : hearing ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/10 text-slate-200') : 'bg-white/5 text-slate-400'}`}>
          {live ? (speaking ? '🔊 Speaking (just talk to interrupt)' : hearing ? '👂 Hearing you…' : '● Live, listening') : state === 'connecting' ? '◌ Connecting…' : 'Off'}</span>
        {model && live && <span className="text-slate-500">{model}</span>}
        {screen && <span className="text-emerald-300">🖥 screen is shared with the agent</span>}
      </div>
      {err && <p className="mb-2 text-sm text-rose-300">{err}</p>}
      {screen && <video ref={video} muted playsInline className="mb-2 max-h-36 rounded-lg border border-white/10" />}
      <div className="max-h-72 min-h-[90px] space-y-1.5 overflow-y-auto rounded-xl bg-black/25 p-3 text-sm">
        {lines.length === 0 && <p className="text-slate-500">Press <b>Start realtime call</b> and just talk, in any language. Teach a lesson, share your canvas or MT5, ask "what do you see?", "read the market", "build this rule and backtest it", "watch the market for me". It answers instantly and you can cut in at any moment.</p>}
        {lines.map((l, i) => <div key={i} dir="auto" className={l.who === 'you' ? 'text-cyan-100' : l.who === 'tool' ? 'text-xs text-emerald-300' : 'text-slate-100'}><span className="mr-1 text-[10px] uppercase tracking-wider text-slate-500">{l.who === 'you' ? 'You' : l.who === 'tool' ? 'Action' : 'Agent'}</span>{l.text}</div>)}
        <div ref={bottom} />
      </div>
      {live && <div className="mt-2 flex gap-2"><input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { typeMsg(typed); setTyped(''); } }} placeholder="…or type here while on the call" className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" /><button onClick={() => { typeMsg(typed); setTyped(''); }} className="rounded-xl bg-cyan-500 px-3 text-sm font-bold text-black">Send</button></div>}
      <p className="mt-2 text-[11px] text-slate-500">Uses Google Gemini Live (free tier limits apply). Your voice and shared screen go directly to Google while the call is on. Works in Chrome and Edge, on PC and phone (screen sharing needs a PC).</p>
    </div>
  );
};
export default LiveAgent;
