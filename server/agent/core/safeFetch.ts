import dns from 'dns';
import https from 'https';
import net from 'net';
import { isPrivateAddress } from './discoverySources.js';

/**
 * Read a public web page for the Operator — and only a public one.
 * https only, standard port, no credentials in the address. The host is resolved first and EVERY address must be public; the connection is
 * then pinned to the address that was checked (so a second DNS answer cannot redirect it inward). Redirects are followed by hand, up to 3,
 * and each hop is checked the same way. Size, time and content type are capped.
 */
export interface Fetched { url: string; status: number; title: string; text: string; truncated: boolean; links: Array<{ text: string; url: string }> }
export type ResolveFn = (host: string) => Promise<Array<{ address: string; family: number }>>;
export type GetFn = (a: { ip: string; family: number; host: string; path: string; signal?: AbortSignal; maxBytes: number }) => Promise<{ status: number; headers: Record<string, string>; body: Buffer; truncated: boolean }>;
const MAX_BYTES = 1_500_000, MAX_TEXT = 20_000;

const defaultResolve: ResolveFn = (host) => dns.promises.lookup(host, { all: true, verbatim: true });
const defaultGet: GetFn = ({ ip, family, host, path, signal, maxBytes }) => new Promise((resolve, reject) => {
  const req = https.request({ host, port: 443, path, method: 'GET', servername: host, headers: { Host: host, 'User-Agent': 'PrimePipOperator/1.0 (+reader)', Accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.1' }, timeout: 12_000, signal,
    lookup: ((_h: string, o: any, cb: any) => (o && o.all ? cb(null, [{ address: ip, family }]) : cb(null, ip, family))) as any }, (res) => {
    const chunks: Buffer[] = []; let n = 0, truncated = false;
    res.on('data', (d: Buffer) => { n += d.length; if (n > maxBytes) { truncated = true; req.destroy(); return; } chunks.push(d); });
    const done = () => resolve({ status: res.statusCode || 0, headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v ?? '')])), body: Buffer.concat(chunks), truncated });
    res.on('end', done); res.on('close', done); res.on('error', reject);
  });
  req.on('timeout', () => req.destroy(new Error('the page took too long'))); req.on('error', (e) => { if ((e as any).code === 'ECONNRESET') return; reject(e); }); req.end();
});

export function htmlToText(html: string): { title: string; text: string } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const ent: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const text = html.replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/(p|div|li|tr|h[1-6]|section|article|br)\s*>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => { if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; } return ent[e.toLowerCase()] ?? ' '; })
    .replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title: decodeBasic(title), text };
}
/** The links people can see on a page, as absolute https addresses, without repeats. */
export function linksOf(html: string, base: URL): Array<{ text: string; url: string }> {
  const out: Array<{ text: string; url: string }> = []; const seen = new Set<string>();
  for (const m of html.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, ' ').matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = htmlToText(m[3]).text.replace(/\s+/g, ' ').slice(0, 100); if (!text) continue;
    try { const u = new URL((m[1] ?? m[2]).replace(/&amp;/g, '&'), base); u.hash = ''; const href = u.toString(); if (u.protocol !== 'https:' || href.length > 600 || seen.has(href)) continue; seen.add(href); out.push({ text, url: href }); } catch { /* not an address */ }
    if (out.length >= 80) break;
  }
  return out;
}
const decodeBasic = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function fetchPublic(input: string, o: { resolve?: ResolveFn; get?: GetFn; signal?: AbortSignal; maxBytes?: number } = {}): Promise<Fetched> {
  const resolve = o.resolve || defaultResolve, get = o.get || defaultGet; let url: URL;
  try { url = new URL(String(input).trim().slice(0, 2000)); } catch { throw new Error('That is not a web address.'); }
  for (let hop = 0; hop <= 3; hop++) {
    if (url.protocol !== 'https:') throw new Error('Only https:// pages can be read.'); if (url.username || url.password) throw new Error('Addresses with a user name or password are not allowed.'); if (url.port && url.port !== '443') throw new Error('Only the standard https port is allowed.');
    const host = url.hostname.replace(/^\[|\]$/g, ''); if (!host || host.length > 253) throw new Error('That address has no usable host name.');
    if (net.isIP(host) ? isPrivateAddress(host) : /(^|\.)(localhost|local|internal|localdomain|home|lan)$/i.test(host)) throw new Error('That address is on a private network, so it is not read.');
    let addrs: Array<{ address: string; family: number }>; try { addrs = net.isIP(host) ? [{ address: host, family: net.isIPv6(host) ? 6 : 4 }] : await resolve(host); } catch { throw new Error(`Could not find ${host}.`); }
    if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error('That address points to a private network, so it is not read.');
    const r = await get({ ip: addrs[0].address, family: addrs[0].family, host, path: `${url.pathname || '/'}${url.search}`, signal: o.signal, maxBytes: o.maxBytes ?? MAX_BYTES });
    if (r.status >= 300 && r.status < 400 && r.headers.location) { if (hop === 3) throw new Error('Too many redirects.'); try { url = new URL(r.headers.location, url); } catch { throw new Error('The page sent a bad redirect.'); } continue; }
    if (r.status >= 400) throw new Error(`The site answered ${r.status}.`);
    const ct = (r.headers['content-type'] || '').toLowerCase(); if (ct && !/^(text\/|application\/(json|xml|xhtml\+xml|rss\+xml|atom\+xml))/.test(ct)) throw new Error(`That is not a text page (${ct.split(';')[0].slice(0, 40)}).`);
    const raw = r.body.toString('utf8'); const isHtml = /html|xhtml/.test(ct) || /^\s*<(!doctype|html)/i.test(raw); const t = isHtml ? htmlToText(raw) : { title: '', text: raw.replace(/\r/g, '').trim() };
    return { url: url.toString(), status: r.status, title: t.title, text: t.text.slice(0, MAX_TEXT), truncated: r.truncated || t.text.length > MAX_TEXT, links: isHtml ? linksOf(raw, url) : [] };
  }
  throw new Error('Too many redirects.');
}
