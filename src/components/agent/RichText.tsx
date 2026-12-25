import React, { useState } from 'react';

/**
 * Shows an answer the way it was meant: headings, lists, tables, code and links instead of # | and * signs.
 * Every piece becomes a React element, so nothing from an answer is ever treated as page code.
 */
function inline(t: string, key = ''): React.ReactNode[] {
  const out: React.ReactNode[] = []; const re = /(`[^`\n]+`)|(\*\*[^*\n]+(?:\*[^*\n]+)*\*\*)|(__[^_\n]+__)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)\]>"'`]+)|(?<![\w*])\*([^*\s][^*\n]*?)\*(?![\w*])/g; let at = 0; let m: RegExpExecArray | null; let n = 0;
  const a = (href: string, text: string) => <a key={`${key}${n}`} href={href} target="_blank" rel="noreferrer noopener" className="break-words text-cyan-300 underline underline-offset-2">{text}</a>;
  while ((m = re.exec(t))) { if (m.index > at) out.push(t.slice(at, m.index)); n++; if (m[1]) out.push(<code key={`${key}${n}`} className="rounded bg-white/10 px-1 py-0.5 text-[0.92em]">{m[1].slice(1, -1)}</code>); else if (m[2] || m[3]) out.push(<strong key={`${key}${n}`} className="font-semibold text-white">{inline((m[2] || m[3]).slice(2, -2), `${key}${n}-`)}</strong>); else if (m[4]) out.push(a(m[5], m[4])); else if (m[6]) { const u = m[6].replace(/[.,;:!?]+$/, ''); out.push(a(u, u.length > 60 ? `${u.slice(0, 57)}…` : u)); if (u.length < m[6].length) out.push(m[6].slice(u.length)); } else out.push(<em key={`${key}${n}`}>{m[7]}</em>); at = m.index + m[0].length; }
  if (at < t.length) out.push(t.slice(at)); return out;
}
const Code: React.FC<{ code: string; lang: string }> = ({ code, lang }) => { const [ok, setOk] = useState(false); return <div className="my-3 overflow-hidden rounded-lg border border-white/10 bg-black/50" dir="ltr"><div className="flex items-center justify-between border-b border-white/10 px-3 py-1 text-xs text-slate-400"><span>{lang || 'text'}</span><button type="button" className="rounded px-2 py-0.5 hover:bg-white/10" onClick={() => { void navigator.clipboard?.writeText(code).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }); }}>{ok ? 'Copied' : 'Copy'}</button></div><pre className="max-h-[480px] overflow-auto p-3 text-[13px] leading-relaxed text-slate-100"><code>{code}</code></pre></div>; };
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n'));
interface Item { depth: number; text: string; num: string | null; box: boolean | null }
export type Block = { k: 'h'; n: number; t: string } | { k: 'p'; t: string } | { k: 'code'; t: string; lang: string } | { k: 'list'; items: Item[] } | { k: 'table'; head: string[]; rows: string[][] } | { k: 'quote'; t: string } | { k: 'hr' };
export function blocks(text: string): Block[] {
  const L = text.replace(/\r/g, '').split('\n'); const out: Block[] = []; let i = 0; const special = (l: string) => /^\s*(#{1,6}\s|```|~~~|>\s?|[-*+]\s|\d{1,3}[.)]\s|\|)|^\s*([-*_])\s*(\2\s*){2,}$/.test(l);
  while (i < L.length) {
    const l = L[i]; if (!l.trim()) { i++; continue; } let m: RegExpExecArray | null;
    if ((m = /^\s*(```+|~~~+)\s*([\w+#.-]*)/.exec(l))) { const body: string[] = []; i++; while (i < L.length && !L[i].trim().startsWith(m[1])) body.push(L[i++]); i++; out.push({ k: 'code', t: body.join('\n'), lang: m[2] }); continue; }
    if ((m = /^\s*(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { out.push({ k: 'h', n: m[1].length, t: m[2].replace(/^\*\*(.*)\*\*$/, '$1') }); i++; continue; }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(l)) { out.push({ k: 'hr' }); i++; continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1] ?? '')) { const head = cells(l); i += 2; const rows: string[][] = []; while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++])); out.push({ k: 'table', head, rows }); continue; }
    if (/^\s*>/.test(l)) { const b: string[] = []; while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*>\s?/, '')); out.push({ k: 'quote', t: b.join('\n') }); continue; }
    if (/^\s*([-*+]|\d{1,3}[.)])\s+/.test(l)) { const items: Item[] = []; while (i < L.length) { const x = /^(\s*)([-*+]|(\d{1,3})[.)])\s+(.*)$/.exec(L[i]); if (x) { const b = /^\[( |x|X)\]\s+/.exec(x[4]); items.push({ depth: Math.min(4, Math.floor(x[1].replace(/\t/g, '  ').length / 2)), text: b ? x[4].slice(b[0].length) : x[4], num: x[3] ?? null, box: b ? b[1] !== ' ' : null }); i++; } else if (L[i].trim() && /^\s{2,}/.test(L[i]) && !special(L[i])) { items[items.length - 1].text += `\n${L[i].trim()}`; i++; } else if (!L[i].trim() && /^\s*([-*+]|\d{1,3}[.)])\s+/.test(L[i + 1] ?? '')) i++; else break; } out.push({ k: 'list', items }); continue; }
    const p: string[] = [l.trim()]; i++; while (i < L.length && L[i].trim() && !special(L[i]) && !(L[i].includes('|') && /-{2,}/.test(L[i + 1] ?? ''))) p.push(L[i++].trim()); out.push({ k: 'p', t: p.join('\n') });
  } return out;
}
/** Columns with sentences get room to breathe; on a phone the table then scrolls inside its own box instead of breaking words. */
const roomFor = (rows: string[][], j: number) => { const longest = Math.max(0, ...rows.map((r) => (r[j] ?? '').length)); return longest > 60 ? '24ch' : longest > 24 ? '17ch' : undefined; };
const H = ['', 'mt-1 mb-2 text-xl font-bold text-white', 'mt-5 mb-2 text-lg font-bold text-amber-100', 'mt-4 mb-1.5 text-base font-semibold text-slate-50', 'mt-3 mb-1 font-semibold text-slate-100', 'mt-3 mb-1 font-semibold text-slate-200', 'mt-3 mb-1 font-semibold text-slate-300'];
export const RichText: React.FC<{ text: string }> = ({ text }) => <div className="max-w-[78ch] leading-relaxed text-slate-200 [overflow-wrap:break-word]">{blocks(text).map((b, i) => {
  const k = `${i}-`;
  if (b.k === 'h') return React.createElement(`h${Math.min(6, b.n + 2)}`, { key: i, className: H[b.n], dir: 'auto' }, inline(b.t, k));
  if (b.k === 'p') return <p key={i} dir="auto" className="my-2 whitespace-pre-line">{inline(b.t, k)}</p>;
  if (b.k === 'code') return <Code key={i} code={b.t} lang={b.lang} />;
  if (b.k === 'hr') return <hr key={i} className="my-4 border-white/10" />;
  if (b.k === 'quote') return <blockquote key={i} dir="auto" className="my-3 whitespace-pre-line rounded-lg bg-white/5 px-4 py-2 text-slate-300">{inline(b.t, k)}</blockquote>;
  if (b.k === 'table') return <div key={i} tabIndex={0} role="region" aria-label="Table" className="my-3 overflow-x-auto rounded-lg border border-white/10 [overflow-wrap:normal]"><table className="w-full border-collapse text-sm"><thead><tr>{b.head.map((c, j) => <th key={j} dir="auto" className="whitespace-pre-line border-b border-white/15 bg-white/5 px-3 py-2 text-start align-bottom font-semibold text-slate-100">{inline(c, `${k}h${j}-`)}</th>)}</tr></thead><tbody>{b.rows.map((r, y) => <tr key={y} className="border-t border-white/5">{b.head.map((_, j) => <td key={j} dir="auto" className="whitespace-pre-line px-3 py-2 align-top" style={{ minWidth: roomFor(b.rows, j) }}>{inline(r[j] ?? '', `${k}${y}-${j}-`)}</td>)}</tr>)}</tbody></table></div>;
  return <ul key={i} className="my-2 space-y-1">{b.items.map((x, j) => <li key={j} dir="auto" className="flex gap-2" style={{ marginInlineStart: `${x.depth * 1.25}rem` }}><span aria-hidden className={`shrink-0 text-end tabular-nums ${x.num ? 'min-w-[1.4em] text-amber-200' : 'text-amber-300'}`}>{x.box !== null ? (x.box ? '☑' : '☐') : x.num ? `${x.num}.` : '•'}</span><span className="min-w-0 whitespace-pre-line">{inline(x.text, `${k}${j}-`)}</span></li>)}</ul>;
})}</div>;
