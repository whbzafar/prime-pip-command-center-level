import React from 'react';
import { fmtP, type LevelEvent } from '../../../server/sbt/levelEvents';

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const liveChatTradeKind = (kind: LevelEvent['kind']) => ['APPROACHING', 'TOUCHED', 'READY', 'ACTIVATED', 'DEACTIVATED'].includes(kind);

export function TradeChatCard({ event }: { event: LevelEvent }) {
  const color = event.kind === 'DEACTIVATED' ? '#a3b0c4' : event.side > 0 ? '#6ee7b7' : '#fda4af';
  const details = [
    ['Model', event.models?.join(' + ')],
    ['Level zone', event.zoneBottom !== undefined && event.zoneTop !== undefined ? `${fmtP(event.zoneBottom)} – ${fmtP(event.zoneTop)}` : ''],
    ['Stop loss', event.stop?.toFixed(event.digits??5)],
    ['Take profit', event.target?.toFixed(event.digits??5)],
  ].filter(([, value]) => Boolean(value));
  return (
    <article aria-label="Live Chat trade alert" style={{ boxSizing: 'border-box', width: '100%', maxWidth: 560, padding: 16,
      border: '1px solid #334155', borderLeft: `3px solid ${color}`, borderRadius: 12, background: '#10192b',
      color: '#e2e8f0', font: '14px/1.5 Arial, sans-serif', overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', alignItems: 'center', color: '#b0c2d8', fontSize: 12 }}>
        <strong style={{ color: '#67e8f9' }}>PrimePipFX Trade Desk</strong><span>Live Chat</span><span>{clock.format(event.time)} PKT</span>
      </div>
      <div style={{ color, fontWeight: 700, fontSize: 17, marginTop: 6 }}>{event.title}</div>
      <p style={{ margin: '7px 0' }}>{event.text}</p>
      {details.length > 0 && <dl style={{ margin: '8px 0 0', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 12px' }}>
        {details.map(([label, value]) => <div key={label}>
          <dt style={{ color: '#b0c2d8', fontSize: 12 }}>{label}</dt>
          <dd style={{ margin: 0, fontWeight: 700 }}>{value}</dd>
        </div>)}
      </dl>}
      {event.feed && <div style={{ marginTop: 8, color: '#b0c2d8', fontSize: 12 }}>{event.feed.replace('FOREXCOM:', 'FOREX.com · ').replace('BINANCE:', 'Binance · ')} · {event.frame||'H1'}</div>}
    </article>
  );
}
