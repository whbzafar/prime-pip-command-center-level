import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { again, changeIt, mainScreen, putAway, showBetter, showEarlier, showIt, stopIt, type Work } from '../../utils/mainScreen';
import type { Made } from '../../utils/maker/creator';
import { extOf } from '../../utils/maker/check';
import { bytes, KIND, Preview, useUrls } from './MadeFiles';
import './MainScreen.css';

/** What somebody asked Prime for: a small card while it is being made, and the finished thing large on the main screen. Nothing of the Prime Agent category is in it. */
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
const Ticker: React.FC<{ since: number }> = ({ since }) => { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []); return <>{clock(Date.now() - since)}</>; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const Panel: React.FC<{ w: Work; m: Made }> = ({ w, m }) => {
  const box = useRef<HTMLDivElement>(null), back = useRef<Element | null>(null); const urls = useUrls(m.files); const [at, setAt] = useState(0), [wish, setWish] = useState(''); useEffect(() => { setAt(0); setWish(''); }, [m.files]);
  useEffect(() => { back.current = document.activeElement; box.current?.focus(); return () => (back.current as HTMLElement | null)?.focus?.(); }, []); const busy = w.state === 'working'; const i = Math.min(at, m.files.length - 1), f = m.files[i]; const pic = /^(?:glb|stl)$/.test(extOf(f.name)) ? m.files.findIndex((x) => /^(?:png|jpe?g)$/.test(extOf(x.name))) : -1; const others = mainScreen.earlier();
  const keys = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); showIt(false); } if (e.key === 'Tab') { const l = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,video,audio,iframe')]; if (!l.length) return; const end = e.shiftKey ? l[0] : l[l.length - 1]; if (document.activeElement === end || document.activeElement === box.current && e.shiftKey) { e.preventDefault(); (e.shiftKey ? l[l.length - 1] : l[0]).focus(); } } };
  return <div className="pms pms-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) showIt(false); }}>
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pms-title" className="pms-panel" data-testid="main-screen-result" onKeyDown={keys}>
      <header className="pms-head"><div><h2 id="pms-title" dir="auto">{m.program.title}</h2>{m.program.summary && <p dir="auto">{m.program.summary}</p>}</div><button type="button" className="pms-x" aria-label="Close" onClick={() => showIt(false)}><X size={18} aria-hidden /></button></header>
      <div className="pms-body">
        {w.better ? <p className="pms-better" role="status"><span>A better version is ready.</span><button type="button" className="pms-go" onClick={showBetter}>Show it</button></p> : busy && <p className="pms-note" role="status">You can use this version now. Prime is looking at it and may still improve it.</p>}{w.error && <p className="pms-warn" role="alert">{w.error}</p>}
        <Preview f={f} url={urls[i]} stand={pic >= 0 ? urls[pic] : undefined} />
        <ul className="pms-files">{m.files.map((x, k) => <li key={x.name} data-on={k === i}><button type="button" aria-pressed={k === i} onClick={() => setAt(k)}><b>{x.name}</b><small>{KIND[extOf(x.name)] ?? 'File'}, {bytes(x.data.length)}</small></button><a className="pms-b pms-go" href={urls[k]} download={x.name} data-testid="main-screen-download"><Download size={15} aria-hidden />Download</a></li>)}</ul>
        {m.left.length > 0 && <p className="pms-warn">Not perfect yet: {m.left.slice(0, 2).join(' ')}</p>}
        <p className="pms-note">{w.stored ? 'It is also kept in your files.' : mainScreen.isOwner() ? '' : 'Download it to keep it. It is gone when you close this page.'}{m.signed ? ' The free picture service signs its pictures in a corner.' : ''}</p>
        {others.length > 1 && <div className="pms-row" style={{ marginTop: 0 }}>{others.map((x) => <button key={`${x.id}${x.versions}${x.ms}`} type="button" style={{ flex: 'none' }} aria-pressed={x === m} disabled={busy} onClick={() => showEarlier(x)}>{x.program.title.slice(0, 40)}</button>)}</div>}
      </div>
      <form className="pms-foot" onSubmit={(e) => { e.preventDefault(); if (wish.trim().length > 1) changeIt(wish.trim()); }}><label style={{ flex: 1, display: 'flex' }}><span className="sr-only">What should be different?</span><input dir="auto" value={wish} maxLength={1500} disabled={busy} onChange={(e) => setWish(e.target.value)} placeholder="What should be different?" /></label><button className="pms-go" disabled={busy || wish.trim().length < 2}>Change it</button></form>
    </div>
  </div>;
};

export const MainScreen: React.FC = () => {
  const w = useSyncExternalStore(mainScreen.subscribe, mainScreen.get, () => null); if (!w) return null; const busy = w.state === 'working';
  return createPortal(<>
    <section className="pms pms-card" aria-label="What Prime is making" data-testid="main-screen-card" data-state={w.state}>
      {busy && <div ref={mainScreen.setStage} className="pms-stage" aria-hidden />}
      {busy ? <><h3>Prime is making your {w.what}</h3><p role="status">{w.now || 'Working'}, <Ticker since={w.since} /></p><p>Go on working. Keep this page open.</p><div className="pms-row">{w.made && <button type="button" className="pms-go" onClick={() => showIt(true)}>See the first version</button>}<button type="button" onClick={stopIt}>Stop</button></div></>
        : w.state === 'failed' ? <><h3>The {w.what} could not be made</h3><p role="alert">{w.error}</p><div className="pms-row"><button type="button" className="pms-go" onClick={again}>Try again</button><button type="button" onClick={putAway}>Close</button></div></>
        : <><h3>{cap(w.what)} ready</h3><p dir="auto">{w.made?.program.title}</p><div className="pms-row"><button type="button" className="pms-go" onClick={() => showIt(true)}>Open</button><button type="button" onClick={putAway}>Put away</button></div></>}
    </section>
    {w.open && w.made && <Panel w={w} m={w.made} />}
  </>, document.body);
};
export default MainScreen;
