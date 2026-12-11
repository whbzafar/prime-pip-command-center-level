import dns from 'dns/promises';
import http from 'http';
import tls from 'tls';
import net from 'net';

/**
 * NETWORK DIAGNOSTICS — turns a failed (or successful) request to a research source into a precise, actionable diagnosis.
 * It distinguishes: DNS failure, network-policy restriction, timeout, connection refused/unreachable, TLS failure, 401, 403, 429, server errors,
 * invalid API responses, missing credentials and a verified connection. It never reports a generic "blocked".
 */
export type DiagKind = 'invalid_request' | 'ok' | 'dns_failure' | 'network_policy' | 'timeout' | 'connection_failed' | 'tls_failure' | 'auth_required' | 'access_denied' | 'rate_limited' | 'server_error' | 'invalid_response' | 'needs_credentials' | 'not_found' | 'unknown';
export interface Diagnosis { kind: DiagKind; stage: 'dns' | 'proxy' | 'tcp' | 'tls' | 'http' | 'parse' | 'config' | 'none'; httpStatus?: number; detail: string; resolution: string; retryable: boolean; retryAfterSec?: number }

const RES: Record<DiagKind, { resolution: string; retryable: boolean }> = {
  ok: { resolution: 'Nothing to fix.', retryable: false },
  invalid_request: { resolution: 'The service answered but rejected the request parameters (HTTP 400/422). This is an adapter/API-version mismatch, not a network problem; the service message is in the detail.', retryable: false },
  dns_failure: { resolution: 'The host name did not resolve. Check the server\'s DNS resolver and that the host name is spelled correctly. If this server sits behind a corporate resolver, allow this name.', retryable: true },
  network_policy: { resolution: 'An egress policy refused the connection to this host (the proxy or firewall answered, so DNS and routing work). Ask the network/account administrator to allow this host, or run the check from an environment where it is allowed (for example CI).', retryable: false },
  timeout: { resolution: 'The host did not answer in time. Retry later; if it keeps happening, check egress firewall rules and the service status page.', retryable: true },
  connection_failed: { resolution: 'The TCP connection was refused or the network is unreachable. Check egress rules/IPv6 routing and the service status.', retryable: true },
  tls_failure: { resolution: 'The TLS handshake or certificate check failed. Check the server clock and CA certificates (never disable verification); a TLS-inspecting proxy needs its CA installed.', retryable: false },
  auth_required: { resolution: 'The service requires authentication (HTTP 401). Add the API key for this source in the server environment; public search was retried without a key where possible.', retryable: false },
  access_denied: { resolution: 'The service refused this request (HTTP 403): the key lacks permission, the IP/User-Agent is restricted, or an access rule applies. It is not a DNS or network problem.', retryable: false },
  rate_limited: { resolution: 'The service rate-limited this server (HTTP 429/limit exhausted). The gateway backs off automatically; add an API key for a higher quota.', retryable: true },
  server_error: { resolution: 'The service returned a server error (5xx). It is usually temporary; the gateway retries with backoff.', retryable: true },
  invalid_response: { resolution: 'The service answered, but not in the expected format (the API may have changed or a proxy returned an HTML page). The adapter needs review against the live API.', retryable: false },
  needs_credentials: { resolution: 'This source needs an API key that is not configured.', retryable: false },
  not_found: { resolution: 'The endpoint answered 404: the API path may have changed. The adapter needs review.', retryable: false },
  unknown: { resolution: 'The failure could not be classified. See the detail text.', retryable: true },
};
const mk = (kind: DiagKind, stage: Diagnosis['stage'], detail: string, extra: Partial<Diagnosis> = {}): Diagnosis => ({ kind, stage, detail: detail.slice(0, 220), ...RES[kind], ...extra });

/** Classifies a thrown network error (Node/undici). `proxyRefused` is set when a follow-up proxy probe confirmed a policy refusal. */
export function classifyError(e: any, opts: { proxyRefused?: boolean } = {}): Diagnosis {
  const code = String(e?.cause?.code || e?.code || ''); const msg = String(e?.cause?.message || e?.message || e); const name = String(e?.name || '');
  if (opts.proxyRefused) return mk('network_policy', 'proxy', `Egress policy refused the connection (${code || msg.slice(0, 60)}).`);
  if (/Proxy response \((403|407)\)|tunnel|connect_rejected/i.test(msg)) return mk('network_policy', 'proxy', msg);
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_NODATA') return mk('dns_failure', 'dns', `${code}: ${e?.cause?.hostname || ''} did not resolve`);
  if (name === 'TimeoutError' || name === 'AbortError' || code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'UND_ERR_HEADERS_TIMEOUT' || code === 'UND_ERR_BODY_TIMEOUT') return mk('timeout', code.startsWith('UND') || code === 'ETIMEDOUT' ? 'tcp' : 'http', `Timed out (${code || name}).`);
  if (/^(CERT_|ERR_TLS|UNABLE_TO_|DEPTH_ZERO|SELF_SIGNED|HOSTNAME_MISMATCH|ERR_SSL)/.test(code) || /certificate|ssl|tls/i.test(msg) && !/timeout/i.test(msg)) return mk('tls_failure', 'tls', `${code || 'TLS'}: ${msg.slice(0, 120)}`);
  if (['ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'EPIPE', 'UND_ERR_SOCKET'].includes(code)) return mk('connection_failed', 'tcp', `${code}: ${msg.slice(0, 100)}`);
  return mk('unknown', 'none', `${code || name}: ${msg.slice(0, 140)}`);
}
/** Classifies an HTTP status (after the connection worked). */
export function classifyHttp(status: number, headers: { get(n: string): string | null } = { get: () => null }, snippet = ''): Diagnosis {
  if (status >= 200 && status < 300) return mk('ok', 'http', `HTTP ${status}`, { httpStatus: status });
  const ra = Number(headers.get('retry-after')); const retryAfterSec = Number.isFinite(ra) && ra > 0 ? ra : undefined;
  if (status === 401) return mk('auth_required', 'http', 'HTTP 401 Unauthorized', { httpStatus: status });
  if (status === 429 || (status === 403 && headers.get('x-ratelimit-remaining') === '0')) return mk('rate_limited', 'http', `HTTP ${status} rate limit${retryAfterSec ? `, retry in ${retryAfterSec}s` : ''}`, { httpStatus: status, retryAfterSec });
  if (status === 403) return mk('access_denied', 'http', `HTTP 403 Forbidden${snippet ? `: ${snippet.slice(0, 80)}` : ''}`, { httpStatus: status });
  if (status === 404) return mk('not_found', 'http', 'HTTP 404', { httpStatus: status });
  if (status >= 500) return mk('server_error', 'http', `HTTP ${status}`, { httpStatus: status, retryAfterSec });
  if (status === 400 || status === 422) return mk('invalid_request', 'http', `HTTP ${status}: the service rejected this request${snippet ? ` (${snippet.slice(0, 90)})` : ''}`, { httpStatus: status });
  return mk('unknown', 'http', `HTTP ${status}${snippet ? `: ${snippet.slice(0, 80)}` : ''}`, { httpStatus: status });
}
export const invalidResponse = (detail: string, status?: number) => mk('invalid_response', 'parse', detail, { httpStatus: status });
export const needsCredentials = (what: string) => mk('needs_credentials', 'config', `${what} needs an API key`);
export const verified = (status: number, detail: string) => mk('ok', 'http', detail, { httpStatus: status });

// ---------- proxy / stage probing ----------
export const proxyFor = (host: string, env: NodeJS.ProcessEnv = process.env): URL | null => {
  const raw = env.HTTPS_PROXY || env.https_proxy; if (!raw) return null; const np = (env.NO_PROXY || env.no_proxy || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (np.some((p) => p === '*' || host === p || (p.startsWith('.') ? host.endsWith(p) : host.endsWith('.' + p)))) return null; try { return new URL(raw); } catch { return null; }
};
/** One CONNECT through the configured egress proxy. 200 = allowed; 403/407 = policy refusal; 502/504 = the proxy could not resolve/reach the host. */
export function proxyConnect(host: string, proxy: URL, timeoutMs = 8000): Promise<{ status: number; body: string; socket?: net.Socket }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: proxy.hostname, port: Number(proxy.port) || 80, method: 'CONNECT', path: `${host}:443`, timeout: timeoutMs, headers: { Host: `${host}:443` } });
    req.on('connect', (res, socket) => { if (res.statusCode === 200) return resolve({ status: 200, body: '', socket }); let b = ''; res.on('data', (d) => { if (b.length < 400) b += d; }); res.on('end', () => { socket.destroy(); resolve({ status: res.statusCode || 0, body: b }); }); res.on('error', () => resolve({ status: res.statusCode || 0, body: b })); });
    req.on('timeout', () => { req.destroy(new Error('proxy timeout')); }); req.on('error', reject); req.end();
  });
}
export interface Stage { stage: 'dns' | 'proxy' | 'tcp' | 'tls'; ok: boolean; ms: number; detail: string }
export interface ProbeDeps { lookup?: typeof dns.lookup; proxyConnect?: typeof proxyConnect; env?: NodeJS.ProcessEnv; tlsHandshake?: (host: string, socket?: net.Socket, timeoutMs?: number) => Promise<string> }
const tlsHandshake = (host: string, socket?: net.Socket, timeoutMs = 8000) => new Promise<string>((resolve, reject) => { const s = tls.connect({ host, port: 443, servername: host, socket, timeout: timeoutMs }, () => { const p = s.getProtocol() || 'TLS'; const a = s.authorized; s.end(); a ? resolve(String(p)) : reject(Object.assign(new Error(String(s.authorizationError)), { code: String(s.authorizationError) })); }); s.on('timeout', () => { s.destroy(); reject(Object.assign(new Error('TLS timeout'), { code: 'ETIMEDOUT' })); }); s.on('error', reject); });
/** Stage-by-stage probe: DNS (or proxy CONNECT when an egress proxy is configured for this host) → TLS. The first failing stage decides the diagnosis. */
export async function probeHost(host: string, timeoutMs = 8000, d: ProbeDeps = {}): Promise<{ stages: Stage[]; diagnosis: Diagnosis }> {
  const stages: Stage[] = []; const env = d.env || process.env; const lookup = d.lookup || dns.lookup; const hs = d.tlsHandshake || tlsHandshake; const px = proxyFor(host, env);
  const t = () => Date.now();
  if (px) {
    const t0 = t(); try { const r = await (d.proxyConnect || proxyConnect)(host, px, timeoutMs);
      if (r.status !== 200) { const body = r.body.replace(/\s+/g, ' ').trim(); const policy = r.status === 403 || r.status === 407 || /not allow|reject|denied|policy/i.test(body); const dnsf = !policy && /ENOTFOUND|resolve|dns/i.test(body);
        stages.push({ stage: 'proxy', ok: false, ms: t() - t0, detail: `CONNECT → ${r.status} ${body.slice(0, 100)}` }); return { stages, diagnosis: policy ? mk('network_policy', 'proxy', `Egress proxy refused CONNECT (${r.status}): ${body.slice(0, 100) || 'host not allowed'}`) : dnsf ? mk('dns_failure', 'dns', `Proxy could not resolve ${host}: ${body.slice(0, 80)}`) : mk('connection_failed', 'proxy', `Proxy answered ${r.status} for ${host}`) }; }
      stages.push({ stage: 'proxy', ok: true, ms: t() - t0, detail: 'CONNECT 200' });
      const t1 = t(); try { const proto = await hs(host, r.socket, timeoutMs); stages.push({ stage: 'tls', ok: true, ms: t() - t1, detail: proto }); return { stages, diagnosis: mk('ok', 'tls', `Tunnel and ${proto} handshake succeeded`) }; } catch (e: any) { stages.push({ stage: 'tls', ok: false, ms: t() - t1, detail: String(e?.code || e?.message).slice(0, 80) }); return { stages, diagnosis: classifyError(e) }; }
    } catch (e: any) { stages.push({ stage: 'proxy', ok: false, ms: t() - t0, detail: String(e?.message || e).slice(0, 80) }); return { stages, diagnosis: /timeout/i.test(String(e?.message)) ? mk('timeout', 'proxy', 'Egress proxy did not answer in time') : mk('connection_failed', 'proxy', `Cannot reach the egress proxy: ${String(e?.message || e).slice(0, 80)}`) }; }
  }
  const t0 = t(); try { const r: any = await lookup(host); stages.push({ stage: 'dns', ok: true, ms: t() - t0, detail: String(r?.address || 'resolved') }); } catch (e: any) { stages.push({ stage: 'dns', ok: false, ms: t() - t0, detail: String(e?.code || e?.message) }); return { stages, diagnosis: classifyError(e) }; }
  const t1 = t(); try { const proto = await hs(host, undefined, timeoutMs); stages.push({ stage: 'tls', ok: true, ms: t() - t1, detail: proto }); return { stages, diagnosis: mk('ok', 'tls', `TCP and ${proto} handshake succeeded`) }; } catch (e: any) { stages.push({ stage: 'tls', ok: false, ms: t() - t1, detail: String(e?.code || e?.message).slice(0, 80) }); return { stages, diagnosis: classifyError(e) }; }
}
/** After a direct fetch fails with a DNS-type error, confirm whether an egress proxy is what refused it (policy) or the name genuinely does not resolve. */
export async function refineDnsFailure(host: string, d: ProbeDeps = {}): Promise<Diagnosis | null> {
  const env = d.env || process.env; if (!proxyFor(host, env)) return null; const r = await probeHost(host, 6000, { ...d, env }); return r.diagnosis.kind === 'network_policy' || r.diagnosis.kind === 'ok' ? r.diagnosis : null;
}
