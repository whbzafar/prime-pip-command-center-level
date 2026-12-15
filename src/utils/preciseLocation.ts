import { useEffect } from 'react';
import { getStoredToken, pendingLocation } from './authClient';

const started = new WeakSet<object>();
export function useLoginLocation(userId?: string) {
  useEffect(() => {
    const request = pendingLocation;
    if (!request || request.userId !== userId || started.has(request) || !navigator.geolocation) return;
    const { token, shareId } = request;
    const send = (body: object) => fetch('/api/auth/precise-location', {
      method: 'POST', credentials: 'include', keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({shareId, ...body}),
    });
    let timer: number, next: number, closed = false, sent = 0;
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'fixed top-2 left-1/2 -translate-x-1/2 rounded-xl border border-cyan-300 bg-slate-950 px-4 py-3 text-sm text-white shadow-lg';
    bar.style.zIndex = '2147483647';
    const stop = () => {
      if (closed) return;
      closed = true;
      window.clearInterval(timer);
      window.clearTimeout(next);
      window.removeEventListener('pagehide', stop);
      bar.remove();
      if (started.has(request)) void send({stop:true}).catch(()=>{});
    };
    const start = window.setTimeout(() => {
      started.add(request);
      bar.onclick = stop;
      bar.textContent = 'Requesting location · Cancel';
      document.body.appendChild(bar);
      window.addEventListener('pagehide', stop);
      const until = Date.now()+300000;
      timer = window.setInterval(() => {
        if (Date.now() >= until || getStoredToken() !== token) return stop();
        if (sent) bar.textContent = 'Location shared with admin · Stop (' + Math.ceil((until-Date.now())/1000) + 's)';
      }, 1000);
      try {
        const refresh = () => navigator.geolocation.getCurrentPosition(pos => {
          if (closed || Date.now() >= until || getStoredToken() !== token) return stop();
          if (Date.now()-pos.timestamp > 30000) return stop();
          sent = Date.now();
          const {latitude:lat, longitude:lon, accuracy} = pos.coords;
          void send({lat,lon,accuracy,at:pos.timestamp}).then(r=>{ if (!r.ok) stop(); else if (!closed) next = window.setTimeout(refresh, 8000); }).catch(stop);
        }, stop, {enableHighAccuracy:true, maximumAge:0, timeout:20000});
        refresh();
      } catch { stop(); }
    }, 0);
    return () => { window.clearTimeout(start); stop(); };
  }, [userId]);
}
