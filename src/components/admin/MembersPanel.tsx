/**
 * MEMBERS & LOGINS — who signed up, when they last logged in, from which device, and a log of
 * every sign-up / login. The administrator can remove any member. Passwords are stored as
 * one-way hashes, so they can never be shown (use "reset password" in the Customers tab instead).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Database, LogIn, RefreshCw, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { getStoredToken, handleDeadAdminSession } from '../../utils/authClient';

interface Member { id: string; name: string; username: string; email: string; role: string; subscriptionStatus: string; expiryDate?: string; isLifetime?: boolean; signupSource: string; createdAt: string; lastLoginAt: string | null; lastSeenAt?: string | null; online?: boolean; loginCount: number; lastLoginIp: string; lastLoginDevice: string; sbtIndicator?: boolean; country?: string; province?: string; city?: string; whatsapp?: string; locationUpdatedAt?: string | null }
interface LoginRow { at: string; userId: string; username: string; name?: string; kind: 'login' | 'signup' | 'open'; ip?: string; device?: string }

const fmt = (d?: string | null) => (d ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d)) : '—');
const ago = (d?: string | null) => { if (!d) return 'never'; const m = Math.round((Date.now() - Date.parse(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
const status = (m: Member): [string, string] => {
  if (m.subscriptionStatus === 'SUSPENDED') return ['Suspended', 'bg-rose-500/15 text-rose-200'];
  if (m.subscriptionStatus === 'LIFETIME' || m.isLifetime) return ['Lifetime', 'bg-emerald-500/15 text-emerald-200'];
  if (m.subscriptionStatus === 'ACTIVE') {
    const exp = m.expiryDate ? Date.parse(m.expiryDate) : NaN;
    if (Number.isFinite(exp) && exp < Date.now() - 86400_000) return ['Expired', 'bg-rose-500/15 text-rose-200'];
    return [Number.isFinite(exp) ? `Active · to ${new Date(exp).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : 'Active', 'bg-emerald-500/15 text-emerald-200'];
  }
  if (m.subscriptionStatus === 'EXPIRED') return ['Expired', 'bg-rose-500/15 text-rose-200'];
  return ['Unpaid / demo', 'bg-slate-700/60 text-slate-200'];
};
const device = (ua = '') => {
  if (!ua) return '';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' · ');
};

export const MembersPanel: React.FC = () => {
  const [members, setMembers] = useState<Member[]>([]);
  const [logins, setLogins] = useState<LoginRow[]>([]);
  const [storage, setStorage] = useState<{ enabled: boolean; mode?: string; lastError?: string; mountedData?:boolean; verifiedAt?:number; backupError?:boolean; pendingAccounts?:number; retryAt?:number; lastHydrate?:number } | null>(null);
  const [history, setHistory] = useState({ logins: true, sbt: true }); // false: the earlier part is still in the cloud copy
  const [q, setQ] = useState('');
  const [onlyLogged, setOnlyLogged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const headers = useMemo(() => { const t = getStoredToken(); return t ? { Authorization: `Bearer ${t}` } : {}; }, []);
  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const r = await fetch('/api/admin/members', { credentials: 'include', headers });
      if (r.status === 401) { void handleDeadAdminSession(); throw new Error('Session expired — taking you to the login screen…'); }
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setMembers(j.members || []); setLogins(j.logins || []); setStorage(j.storage || null); setHistory({ logins: j.historyRead !== false, sbt: j.sbtListRead !== false });
    } catch (e: any) { setErr(String(e?.message || e)); }
    setLoading(false);
  }, [headers]);
  useEffect(() => { load(); const t = window.setInterval(load, 30_000); return () => window.clearInterval(t); }, [load]);

  const paid = (m: Member) => { const l = status(m)[0]; return l.startsWith('Active') || l === 'Lifetime'; };
  const toggleSbt = async (m: Member) => {
    const next = !m.sbtIndicator;
    setMembers((ms) => ms.map((x) => (x.id === m.id ? { ...x, sbtIndicator: next } : x))); // instant
    try {
      const r = await fetch(`/api/pine/grants/${encodeURIComponent(m.id)}`, { method: 'PUT', credentials: 'include', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ granted: next }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    } catch (e: any) {
      setMembers((ms) => ms.map((x) => (x.id === m.id ? { ...x, sbtIndicator: !next } : x)));
      setErr(`Could not ${next ? 'activate' : 'deactivate'} the SBT indicator for ${m.username}: ${String(e?.message || e)}`);
    }
  };

  const remove = async (m: Member) => {
    if (!window.confirm(`Remove ${m.username}? Their account is deleted and they can no longer sign in. This cannot be undone.`)) return;
    const r = await fetch(`/api/admin/customers/${encodeURIComponent(m.id)}`, { method: 'DELETE', credentials: 'include', headers });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { window.alert(j.error || 'Could not remove the member.'); return; }
    setMembers((x) => x.filter((y) => y.id !== m.id));
    window.setTimeout(load, 1500); // confirm it stays gone
  };

  const isOwner = (m: Member) => m.role === 'ADMIN' || m.role === 'DEVELOPER';
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const removeSelected = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    if (!window.confirm(`Delete ${ids.length} selected member${ids.length > 1 ? 's' : ''}? Their accounts are deleted and they can no longer sign in. This cannot be undone.`)) return;
    setBusy(true);
    try {
      const r = await fetch('/api/admin/customers/bulk-delete', { method: 'POST', credentials: 'include', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
      if (r.status === 401) { void handleDeadAdminSession(); return; }
      const j = await r.json().catch(() => ({}));
      const gone = new Set<string>(j.removed || []);
      setMembers((x) => x.filter((y) => !gone.has(y.id)));
      setSelected(new Set());
      if (j.failed?.length) window.alert(`${gone.size} removed, ${j.failed.length} could not be removed.`);
    } finally { setBusy(false); window.setTimeout(load, 1500); }
  };

  const list = members.filter((m) => (!q || `${m.username} ${m.name} ${m.email} ${m.city || ''} ${m.province || ''} ${m.country || ''} ${m.whatsapp || ''}`.toLowerCase().includes(q.toLowerCase())) && (!onlyLogged || m.lastLoginAt || m.lastSeenAt));
  const seen = (m: Member) => m.lastSeenAt || m.lastLoginAt;
  const today = members.filter((m) => seen(m) && Date.now() - Date.parse(seen(m)!) < 86400_000).length;
  const onlineNow = members.filter((m) => m.online).length;
  const newToday = members.filter((m) => Date.now() - Date.parse(m.createdAt) < 86400_000).length;

  return (
    <div className="space-y-4" data-testid="members-panel">
      {storage && !storage.enabled && (
        <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-[12.5px] text-amber-100 flex gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-300" />
          <div><b>Accounts are not yet saved permanently.</b> The hosting wipes its files on every restart, so new sign-ups can disappear. Connect the free database once: Vercel → your project → <b>Storage</b> → <b>Create Database</b> → <b>Upstash for Redis</b> (free) → <b>Connect</b> to this project, then redeploy. Nothing else to configure.</div>
        </div>
      )}
      {storage?.enabled && <div role="status" className="flex items-center gap-2 text-xs text-slate-300">
        <Database className="w-4 h-4 shrink-0 text-cyan-300"/>
        <div>
          {storage.mountedData && storage.mode==='redis' && <b className="text-cyan-200">Server volume connected · </b>}
          {(() => {
            const waiting = storage.pendingAccounts || 0, safe = storage.mountedData && !storage.backupError && !/backup/i.test(storage.lastError || '');
            if (storage.backupError || /backup/i.test(storage.lastError || '')) return <span className="text-amber-200"><b>The backup on this server needs attention.</b> Check the server's storage.</span>;
            if (/Conflicting/.test(storage.lastError || '')) return <span className="text-amber-200">Conflicting changes preserved. Account review needed.</span>;
            // Nothing is wrong here: the accounts live on this server, only the free cloud plan is used up for this month.
            if (safe && storage.retryAt) return <><span className="text-emerald-300">All accounts are saved on your server{storage.verifiedAt ? ` · backup checked ${new Date(storage.verifiedAt).toLocaleString()}` : ''}.</span>
              <span className="block text-slate-400">The extra copy in the cloud continues by itself when its free monthly limit starts again{waiting ? ` (${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting)` : ''}. Nothing to do.</span></>;
            if (storage.lastError || waiting) return <span className="text-amber-200">{storage.retryAt ? 'The cloud store has reached its monthly limit. Automatic retry after ' + new Date(storage.retryAt).toLocaleTimeString() + '.' : 'Cloud sync pending.'}{!!waiting && ` Awaiting cloud sync: ${waiting}.`}</span>;
            return storage.lastHydrate ? <span className="text-emerald-300">Accounts synced · {new Date(storage.lastHydrate).toLocaleString()}</span> : 'Waiting for first account sync.';
          })()}
        </div>
      </div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[['Members', members.length, Users], ['Active subscriptions', members.filter((m) => status(m)[0].startsWith('Active') || status(m)[0] === 'Lifetime').length, Users], ['Logged in last 24h', today, LogIn], ['Signed up today', newToday, UserPlus]].map(([k, v, I]: any) => (
          <div key={k} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"><div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-slate-500"><I className="w-3.5 h-3.5" />{k}</div><div className="text-2xl font-black text-slate-100 mt-1">{v}{k === 'Logged in last 24h' && onlineNow > 0 && <span className="ml-2 align-middle text-[11px] font-bold text-emerald-300">● {onlineNow} online now</span>}</div></div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1 flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5"><Search className="w-4 h-4 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, city, province or number" className="flex-1 bg-transparent outline-none text-[13px] text-slate-100" /></div>
        <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-300 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={onlyLogged} onChange={(e) => setOnlyLogged(e.target.checked)} className="accent-amber-400" />Only members who logged in</label>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-[12px] text-slate-200 hover:text-white cursor-pointer"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
      </div>
      {err && <div className="text-[12px] text-rose-300">{err}</div>}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12.5px]">
          <b className="text-rose-100">{selected.size} selected</b>
          <button type="button" disabled={busy} onClick={() => void removeSelected()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500 text-white font-bold text-[12px] disabled:opacity-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" />{busy ? 'Deleting…' : 'Delete selected'}</button>
          <button type="button" onClick={() => setSelected(new Set())} className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 text-[12px] cursor-pointer">Clear</button>
        </div>
      )}

      {!history.sbt && <p role="note" className="text-[12px] text-slate-300"><b>SBT Indicator:</b> the list of students you have already given it to is in the cloud copy and cannot be read right now, so they show as “Activate” below. Nothing was removed. The list comes back by itself.</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full min-w-[1200px] text-[12.5px]">
          <thead className="bg-slate-900/80 text-[10.5px] uppercase tracking-wider text-slate-400"><tr>
            <th className="px-3 py-2 w-8"><input type="checkbox" aria-label="Select all members" className="accent-rose-400 w-4 h-4 cursor-pointer"
              checked={list.filter((m) => !isOwner(m)).length > 0 && list.filter((m) => !isOwner(m)).every((m) => selected.has(m.id))}
              onChange={(e) => setSelected(e.target.checked ? new Set(list.filter((m) => !isOwner(m)).map((m) => m.id)) : new Set())} /></th>
            <th className="text-left px-3 py-2">Member</th><th className="text-left px-3 py-2">Terminal purchase</th><th className="text-left px-3 py-2">SBT Indicator</th><th className="text-left px-3 py-2">Signed up</th><th className="text-left px-3 py-2">Last login</th><th className="text-right px-3 py-2">Logins</th><th className="text-left px-3 py-2">Location</th><th className="text-left px-3 py-2">WhatsApp</th><th className="text-left px-3 py-2">Last device</th><th className="text-left px-3 py-2">How</th><th className="px-3 py-2" />
          </tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className={`border-t border-slate-800/80 hover:bg-slate-900/40 ${selected.has(m.id) ? 'bg-rose-500/5' : ''}`}>
                <td className="px-3 py-2">{!isOwner(m) && <input type="checkbox" aria-label={`Select ${m.username}`} checked={selected.has(m.id)} onChange={() => toggle(m.id)} className="accent-rose-400 w-4 h-4 cursor-pointer" />}</td>
                <td className="px-3 py-2"><div className="font-semibold text-slate-100">{m.username}{m.online && <span className="ml-1.5 text-[10px] font-bold text-emerald-300" title="Has the terminal open now">● online</span>}</div>{m.name && m.name !== m.username && <div className="text-[11px] text-slate-500">{m.name}</div>}</td>
                <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold whitespace-nowrap ${status(m)[1]}`}>{status(m)[0]}</span>{paid(m) && <div className="mt-0.5 text-[10.5px] text-emerald-300/90">{m.lastLoginAt ? '✓ purchased · logged in' : '✓ purchased · not logged in yet'}</div>}</td>
                <td className="px-3 py-2">{isOwner(m) ? <span className="text-[11px] text-slate-500">always</span> : (
                  <button type="button" data-testid={`sbt-toggle-${m.username}`} onClick={() => void toggleSbt(m)} aria-pressed={!!m.sbtIndicator}
                    title={m.sbtIndicator ? 'Click to take the SBT indicator away from this student' : 'Click to give this student the SBT indicator in their Premium TradingView'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer whitespace-nowrap ${m.sbtIndicator ? 'border-violet-400/60 bg-violet-500/25 text-violet-100' : 'border-slate-600 text-slate-200 hover:border-violet-400 hover:text-white'}`}>
                    <Activity className="w-3 h-3" />{m.sbtIndicator ? 'Active · click to deactivate' : 'Activate SBT Indicator'}
                  </button>)}</td>
                <td className="px-3 py-2 text-slate-300">{fmt(m.createdAt)}</td>
                <td className="px-3 py-2"><span className="text-slate-200">{ago(m.lastLoginAt)}</span><div className="text-[10.5px] text-slate-500">{fmt(m.lastLoginAt)}</div>{m.lastSeenAt && (!m.lastLoginAt || Date.parse(m.lastSeenAt) - Date.parse(m.lastLoginAt) > 60_000) && <div className="text-[10.5px] text-cyan-300/90 whitespace-nowrap" title={`Used the terminal while still signed in · ${fmt(m.lastSeenAt)}`}>last here {ago(m.lastSeenAt)}</div>}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-200">{m.loginCount}</td>
                <td className="px-3 py-2" data-testid={`loc-${m.username}`}>{m.city || m.province ? <><div className="text-slate-100">{[m.city, m.province].filter(Boolean).join(', ')}</div><div className="text-[10.5px] text-slate-500">{m.country || ''}</div></> : <span className="text-[11px] text-amber-300/80">not given yet</span>}</td>
                <td className="px-3 py-2 font-mono text-[12px] text-slate-200">{m.whatsapp ? <a href={`https://wa.me/${m.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="text-emerald-300 hover:underline">{m.whatsapp}</a> : <span className="text-slate-600">—</span>}</td>
                <td className="px-3 py-2 text-slate-400"><div>{device(m.lastLoginDevice) || '—'}</div><div className="text-[10.5px] text-slate-600 font-mono">{m.lastLoginIp}</div></td>
                <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold ${m.signupSource === 'self' ? 'bg-amber-400/15 text-amber-200' : 'bg-cyan-500/15 text-cyan-200'}`}>{m.signupSource === 'self' ? 'signed up' : 'added by admin'}</span></td>
                <td className="px-3 py-2 text-right"><button type="button" onClick={() => remove(m)} className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/40 text-rose-200 hover:bg-rose-500/10 cursor-pointer text-[11.5px]"><Trash2 className="w-3.5 h-3.5" />Remove</button></td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={12} className="px-3 py-6 text-center text-slate-500">{loading ? 'Loading…' : 'No members yet.'}</td></tr>}
          </tbody>
        </table>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500 mb-1.5">Recent sign-ups, logins and visits</div>
        <p className="text-[11px] text-slate-500 mb-1.5"><b className="text-emerald-200">LOGIN</b>: typed the password. <b className="text-cyan-200">OPENED</b>: was still signed in and opened the terminal.{!history.logins && ' Earlier logins are in the cloud copy and come back by themselves when its free monthly limit starts again.'}</p>
        <div className="max-h-[360px] overflow-y-auto rounded-xl border border-slate-800 divide-y divide-slate-800/80">
          {logins.slice(0, 200).map((l, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-1.5 text-[12px]">
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${l.kind === 'signup' ? 'bg-amber-400/15 text-amber-200' : l.kind === 'open' ? 'bg-cyan-500/15 text-cyan-200' : 'bg-emerald-500/15 text-emerald-200'}`}>{l.kind === 'signup' ? 'SIGN-UP' : l.kind === 'open' ? 'OPENED' : 'LOGIN'}</span>
              <b className="text-slate-100">{l.username}</b>
              <span className="text-slate-500">{device(l.device)}</span>
              <span className="ml-auto text-slate-400">{fmt(l.at)}</span>
            </div>
          ))}
          {!logins.length && <div className="px-3 py-4 text-center text-slate-500 text-[12px]">Nobody has signed in or opened the terminal since this list began.</div>}
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Passwords are stored encrypted (one-way), so nobody — including the admin — can read them. To help a member who forgot theirs, reset it in the Customers tab.</p>
    </div>
  );
};

export default MembersPanel;
