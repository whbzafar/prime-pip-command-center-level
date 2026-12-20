import { getStoredToken } from './authClient';
import type { PlatformMeta } from './publishPack';

export interface PubConfig { at?: number; autoSet?: boolean; ytClientId: string; metaPageId: string; metaPageToken: string; igUserId: string; auto: { youtube: boolean; pinterest?: boolean; tiktok?: boolean; facebook: boolean; instagram: boolean } }
const KEY = 'pp_publish_cfg_v1';
export const defaultCfg = (): PubConfig => ({ ytClientId: '', metaPageId: '', metaPageToken: '', igUserId: '', auto: { youtube: false, facebook: false, instagram: false } });
/** Facebook/Instagram auto-post is ON by default until the owner deliberately changes it. */
export const autoOn = (c: PubConfig, k: 'youtube' | 'pinterest' | 'tiktok' | 'facebook' | 'instagram') => (c.autoSet ? c.auto[k] !== false && (k in c.auto ? !!c.auto[k] : true) : true);
export interface ChannelStatus { youtube: { clientSet: boolean; connected: boolean; channel: string }; pinterest: { appSet: boolean; connected: boolean; user: string; board: string; boardName: string; sandbox: boolean }; tiktok: { appSet: boolean; connected: boolean; user: string } }
export async function fetchChannels(): Promise<ChannelStatus> { const none: ChannelStatus = { youtube: { clientSet: false, connected: false, channel: '' }, pinterest: { appSet: false, connected: false, user: '', board: '', boardName: '', sandbox: false }, tiktok: { appSet: false, connected: false, user: '' } }; try { const r = await fetch('/api/admin/social/channels', { credentials: 'include', headers: { ...auth() }, cache: 'no-store' }); const j = await r.json(); return j.ok ? { ...none, ...j, tiktok: j.tiktok || none.tiktok } : none; } catch { return none; } }
export async function chApi(path: string, method = 'GET', body?: unknown): Promise<any> { const r = await fetch(`/api/admin/social${path}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', ...auth() }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`); return j; }
export function loadCfg(): PubConfig { try { return { ...defaultCfg(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaultCfg(); } }
let pushT: ReturnType<typeof setTimeout> | null = null; let lastSync = '';
/** Saves in this browser at once, and to the owner's encrypted account storage a moment later (so every device shares it). */
export function saveCfg(c: PubConfig) { const n = { ...c, at: Date.now() }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } if (pushT) clearTimeout(pushT); pushT = setTimeout(() => { void pushCfg(n); }, 600); }
async function pushCfg(c: PubConfig): Promise<boolean> { try { const r = await fetch('/api/admin/social/publish-config', { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ cfg: c }) }); const j = await r.json().catch(() => ({})); lastSync = j.ok ? 'ok' : (j.error || `HTTP ${r.status}`); return !!j.ok; } catch (e: any) { lastSync = String(e?.message || e); return false; } }
export const syncStatus = () => lastSync;
/** Loads the account-wide settings. The newest copy wins; an older/missing server copy is refreshed from this browser. */
export async function syncCfg(): Promise<{ cfg: PubConfig; from: 'server' | 'browser' | 'none'; saved: boolean; error?: string }> {
  const local = loadCfg();
  try {
    const r = await fetch('/api/admin/social/publish-config', { credentials: 'include', headers: { ...auth() }, cache: 'no-store' }); const j = await r.json().catch(() => ({}));
    if (!j.ok) return { cfg: local, from: local.metaPageToken ? 'browser' : 'none', saved: false, error: j.error || `HTTP ${r.status}` };
    const sv: PubConfig | null = j.cfg ? { ...defaultCfg(), ...j.cfg } : null;
    if (sv && (sv.at || 0) >= (local.at || 0) && (sv.metaPageToken || sv.ytClientId)) { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch { /* ignore */ } return { cfg: sv, from: 'server', saved: true }; }
    if (local.metaPageToken || local.ytClientId) { const ok = await pushCfg(local.at ? local : { ...local, at: Date.now() }); return { cfg: local, from: 'browser', saved: ok, error: ok ? undefined : lastSync }; }
    return { cfg: sv || local, from: sv ? 'server' : 'none', saved: true };
  } catch (e: any) { return { cfg: local, from: 'browser', saved: false, error: String(e?.message || e) }; }
}
const auth = () => { const t = getStoredToken(); return t ? { Authorization: `Bearer ${t}` } : {}; };

let gsi: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (!gsi) gsi = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => res(); s.onerror = () => { gsi = null; rej(new Error('Could not load Google sign-in')); }; document.head.appendChild(s); });
  return gsi;
}
let ytToken: { token: string; exp: number } | null = null;
/** Opens Google's own consent pop-up. The video goes straight from this browser to YouTube; nothing is stored on our server. */
export async function connectYouTube(clientId: string): Promise<string> {
  if (ytToken && ytToken.exp > Date.now() + 60_000) return ytToken.token;
  await loadGsi();
  return await new Promise<string>((resolve, reject) => {
    const tc = (window as any).google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: 'https://www.googleapis.com/auth/youtube.upload', callback: (r: any) => { if (r.error) return reject(new Error(r.error_description || r.error)); ytToken = { token: r.access_token, exp: Date.now() + Number(r.expires_in || 3600) * 1000 }; resolve(r.access_token); }, error_callback: (e: any) => reject(new Error(e?.message || e?.type || 'Google sign-in was closed')) });
    tc.requestAccessToken({ prompt: ytToken ? '' : 'consent' });
  });
}
export async function uploadYouTube(clientId: string, video: Blob, meta: PlatformMeta, thumb?: Blob): Promise<string> {
  const token = await connectYouTube(clientId);
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(video.size) },
    body: JSON.stringify({ snippet: { title: meta.title, description: meta.description, tags: meta.hashtags.slice(0, 15), categoryId: '27', defaultLanguage: 'ur' }, status: { privacyStatus: 'public', selfDeclaredMadeForKids: false } }) });
  if (!init.ok) throw new Error(`YouTube refused the upload (HTTP ${init.status}). ${(await init.text()).slice(0, 160)}`);
  const loc = init.headers.get('Location'); if (!loc) throw new Error('YouTube gave no upload address');
  const up = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: video }); const j: any = await up.json().catch(() => ({}));
  if (!up.ok || !j.id) throw new Error(`YouTube upload failed (HTTP ${up.status})`);
  if (thumb) { try { await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${j.id}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' }, body: thumb }); } catch { /* thumbnails need a verified channel */ } }
  return `https://youtube.com/shorts/${j.id}`;
}

export async function verifyMeta(pageId: string, pageToken: string): Promise<{ ok: boolean; name?: string; igUserId?: string | null; pageToken?: string; upgraded?: boolean; expires?: string; error?: string }> {
  const r = await fetch('/api/admin/social/meta/verify', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ pageId, pageToken }) }); return await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
}
export async function stageVideo(video: Blob, ext: 'mp4' | 'jpg' | 'webm' = 'mp4'): Promise<string> {
  // Send 8 MB pieces and back off when the server rejects a piece before accepting its body.
  const uid = (crypto.randomUUID?.() || String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, ''); const SIZE = 8 * 1024 * 1024; const n = Math.max(1, Math.ceil(video.size / SIZE));
  for (let i = 0; i < n; i++) {
    const piece = video.slice(i * SIZE, (i + 1) * SIZE); let lastErr = '';
    let failures = 0;
    let busyRetries = 0;
    while (failures < 2) {
      try {
        const r = await fetch(`/api/admin/social/stage-chunk?uid=${uid}&i=${i}&n=${n}&ext=${ext}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream', ...auth() }, body: piece, signal: AbortSignal.timeout(120_000) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 503 && j.code === 'MEDIA_UPLOAD_BUSY' && busyRetries < 6) {
          busyRetries++;
          await new Promise(resolve => setTimeout(resolve, 3_000));
          continue;
        }
        if (!r.ok || !j.ok) throw new Error(j?.error || `HTTP ${r.status}`);
        if (i === n - 1) { if (!j.done || !j.id) throw new Error('The server did not finish the upload'); return j.id; } lastErr = ''; break;
      } catch (e: any) { lastErr = String(e?.message || e); failures++; }
    }
    if (lastErr) throw new Error(`Could not upload the video (piece ${i + 1}/${n}): ${lastErr}`);
  }
  throw new Error('Empty video');
}
export async function startPublish(id: string, cfg: PubConfig, fb: PlatformMeta, ig: PlatformMeta, targets: string[], coverId?: string, onNote?: (n: string) => void, info?: { category: string; title: string; student?: boolean; editions?: import("./reelEditions").Editions; finishFirst?: boolean }): Promise<string> {
  // Students send only the video and its text: every key, token and page is added on the server.
  const body = info?.student ? { editions: info.editions, id, coverId, title: fb.title, description: fb.description, caption: ig.description, category: info?.category, videoTitle: info?.title, finishFirst: info?.finishFirst === true } : { id, coverId, pageId: cfg.metaPageId, pageToken: cfg.metaPageToken, igUserId: cfg.igUserId, title: fb.title, description: fb.description, caption: ig.description, targets, category: info?.category, videoTitle: info?.title };
  const r = await fetch(info?.student ? '/api/student/social/publish' : '/api/admin/social/meta/publish', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!j.job) throw new Error(j?.error || `HTTP ${r.status}`); return j.job as string;
}
/** Thrown when the server forgot the posting job (it restarted). The caller can send the video again. */
export class JobLostError extends Error { constructor(m = 'The server restarted while posting.') { super(m); this.name = 'JobLostError'; } }
/** True while the server is simply restarting or waking up (an HTML page, 502/503/504 or a dropped connection), which is not a failure of the post itself. */
async function pollJson(url: string): Promise<{ transient: boolean; body?: any; status: number }> {
  try {
    const r = await fetch(url, { credentials: 'include', headers: { ...auth() }, cache: 'no-store', signal: AbortSignal.timeout(20_000) }); const text = await r.text();
    let body: any = null; try { body = JSON.parse(text); } catch { return { transient: true, status: r.status }; }
    if (r.status >= 502 && r.status <= 504) return { transient: true, status: r.status };
    return { transient: false, body, status: r.status };
  } catch { return { transient: true, status: 0 }; }
}
/** Waits until the server answers again after a restart (up to `ms`). */
export async function waitServerUp(ms = 4 * 60_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const r = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); const t = await r.text(); if (r.ok && /^\s*\{/.test(t)) return true; } catch { /* still restarting */ } await new Promise((res) => setTimeout(res, 4000)); }
  return false;
}
export async function waitPublish(job: string, onNote?: (n: string) => void): Promise<Record<string, { ok: boolean; id?: string; error?: string }>> {
  // The server posts in the background (Instagram can take minutes); ask for progress until it is done. A restarting server is waited out, not reported as an error.
  const end = Date.now() + 25 * 60_000; let lastNote = ''; let down = 0;
  while (Date.now() < end) {
    await new Promise((res) => setTimeout(res, 4000));
    const p = await pollJson(`/api/admin/social/meta/publish-status?job=${job}`);
    if (p.transient) { down++; if (down === 3) onNote?.('The server is restarting, waiting for it…'); if (down >= 75) throw new JobLostError('The server did not come back in time.'); continue; }
    down = 0; const pj = p.body;
    if (!pj?.ok) { if (/unknown|expired/i.test(String(pj?.error || ''))) throw new JobLostError(); throw new Error(pj?.error || 'status unavailable'); }
    if (pj.note && pj.note !== lastNote) { lastNote = pj.note; onNote?.(pj.note); }
    if (pj.done) { const { error, ...res } = pj.results || {}; if (error && !Object.keys(res).length) throw new Error(error.error); return res; }
  }
  throw new Error('Posting took longer than 25 minutes; check Facebook/Instagram directly.');
}

export async function publishMeta(id: string, cfg: PubConfig, fb: PlatformMeta, ig: PlatformMeta, targets: string[], coverId?: string, onNote?: (n: string) => void, info?: { category: string; title: string; student?: boolean }): Promise<Record<string, { ok: boolean; id?: string; error?: string }>> {
  return waitPublish(await startPublish(id, cfg, fb, ig, targets, coverId, onNote, info), onNote);
}
