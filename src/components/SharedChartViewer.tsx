import {getStoredUser, hasFullAccess} from '../utils/authClient';
import React, { useEffect, useState } from 'react';

const PineMainChart = React.lazy(() => import('./pine/PineMainChart'));

/** Public, read-only page behind a chart share link (/?chart=ID). */
export const SharedChartViewer: React.FC<{ id: string }> = ({ id }) => {
  const [doc, setDoc] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    fetch(`/api/public/charts/${encodeURIComponent(id)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (off) return;
      if (!r.ok) setErr(j.error || 'This chart link is not available'); else setDoc(j);
    }).catch(() => { if (!off) setErr('Could not load the chart'); });
    return () => { off = true; };
  }, [id]);
  const [live,setLive] = useState(false);
  const feed = doc?.feed || doc?.symbol;
  const widget = doc?.engine === 'tv' || (doc?.feed && !hasFullAccess(getStoredUser()));
  const tvSrc = 'https://s.tradingview.com/widgetembed/?symbol='+encodeURIComponent(feed || '')+
    '&interval='+encodeURIComponent(doc?.interval || '60')+'&theme=dark&style=1&hide_side_toolbar=0&allow_symbol_change=1&withdateranges=1&save_image=1';
  const resolveFeed = React.useMemo(() => doc?.feed ? () => doc.feed : undefined,[doc?.feed]);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b1220', display: 'flex', flexDirection: 'column', color: '#e2e8f0', fontFamily: 'system-ui,sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap:'wrap', padding: '8px 14px', borderBottom: '1px solid #1e293b', fontSize: 13 }}>
        <b>Prime Pip FX</b>
        <span style={{ color: '#94a3b8' }}>{doc ? `Shared chart · ${feed} · ${doc.interval}` : 'Shared chart'}</span>
        {doc?.image && <button type="button" onClick={()=>setLive(v=>!v)}
          style={{background:'#0e7490',color:'#fff',border:0,borderRadius:8,padding:'6px 12px',cursor:'pointer'}}>
          {live ? 'Show marked snapshot' : widget ? 'Live chart without markings' : 'Open interactive chart'}
        </button>}
        {doc?.image && !live && <a href={doc.image} download="marked-chart.jpg" style={{color:'#67e8f9'}}>Save image</a>}
        <a href="/" style={{ marginLeft: 'auto', color: '#22d3ee', textDecoration: 'none', fontWeight: 700 }}>Open Prime Pip FX</a>
      </div>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {err && <div style={{ padding: 24, color: '#fca5a5' }}>{err}</div>}
        {!err && !doc && <div style={{ padding: 24, color: '#94a3b8' }}>Loading chart…</div>}
        {doc && doc.image && !live && <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b1220', overflow: 'auto' }}><img src={doc.image} alt={`${doc.symbol} chart`} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /></div>}

        {doc && (live || !doc.image) && widget && <iframe title="Shared chart" src={tvSrc} style={{ width: '100%', height: '100%', border: 0 }} />}
        {doc && (live || !doc.image) && !widget && (
          <React.Suspense fallback={<div style={{ padding: 24, color: '#94a3b8' }}>Loading chart…</div>}>
            <PineMainChart tvFeed={resolveFeed} broker={doc.feed?.split(':')[0]} symbol={doc.symbol} interval={doc.interval} sharedState={doc.state} sharedDoc={doc.drawings ?? doc.state?.charts?.[0]?.drawings ?? { drawings: [] }} viewOnly />
          </React.Suspense>
        )}
      </div>
    </div>
  );
};
export default SharedChartViewer;
