/** Save / share the Daily Briefing: a standalone .html file (opens anywhere, prints to PDF), plain text (WhatsApp-friendly) and print. */

export interface BriefExport {
  generatedAt: string; headline: string[];
  bullish: { display: string; score: number; confidence: number; why: string }[];
  bearish: { display: string; score: number; confidence: number; why: string }[];
  setups: { symbol: string; side: string; regime: string; score: number; alignment: string; setup: string }[];
  events: { currency: string; title: string; at: string; inHours: number; forecast: string | null; previous: string | null }[];
  avoid: string[]; disclaimer: string;
  gold?: { score: number | null; confidence: number | null; bias: string | null; why: string; newsTilt: string | null; headlines: { title: string; source: string; dir: string; why: string }[] } | null;
  topNews?: { title: string; source: string; impact: string; assets: { label: string; dir: string }[]; why: string }[];
}

const pkt = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const sgn = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const arrow = (d: string) => (d === 'BULLISH' ? '▲ Bullish' : d === 'BEARISH' ? '▼ Bearish' : '● Mixed');
export const briefingFileName = (d: BriefExport, ext: string) => `PrimePipFX-Daily-Briefing-${new Date(d.generatedAt).toISOString().slice(0, 10)}.${ext}`;

export function briefingToText(d: BriefExport): string {
  const L: string[] = [];
  L.push('PRIMEPIPFX — DAILY BRIEFING', `${pkt(d.generatedAt)} (Pakistan time)`, '');
  d.headline.forEach((h) => L.push(`• ${h}`));
  if (d.gold) {
    L.push('', 'GOLD (XAUUSD) FOCUS');
    if (d.gold.score !== null) L.push(`Fundamentals: ${sgn(d.gold.score)} · ${d.gold.confidence}% confidence${d.gold.bias ? ` · ${String(d.gold.bias).toLowerCase()}` : ''}`);
    if (d.gold.why) L.push(d.gold.why);
    d.gold.headlines.forEach((h) => L.push(`  ${arrow(h.dir)} — ${h.title} (${h.source})${h.why ? `\n     Why: ${h.why}` : ''}`));
  }
  if (d.topNews?.length) { L.push('', 'MARKET-MOVING NEWS (last 12 h)'); d.topNews.forEach((n) => L.push(`• [${n.impact}] ${n.title} (${n.source})`, `   ${n.assets.map((a) => `${a.label} ${arrow(a.dir)}`).join(' · ')}${n.why ? `\n   Why: ${n.why}` : ''}`)); }
  if (d.bullish.length) { L.push('', 'STRONGEST FUNDAMENTALS'); d.bullish.forEach((p) => L.push(`• ${p.display} ${sgn(p.score)} (${p.confidence}% conf) — ${p.why}`)); }
  if (d.bearish.length) { L.push('', 'WEAKEST FUNDAMENTALS'); d.bearish.forEach((p) => L.push(`• ${p.display} ${sgn(p.score)} (${p.confidence}% conf) — ${p.why}`)); }
  if (d.setups.length) { L.push('', 'BEST LIVE SET-UPS'); d.setups.forEach((s) => L.push(`• ${s.symbol} ${s.side} — ${s.regime.toLowerCase()}, score ${s.score}${s.alignment === 'aligned' ? ', fundamentals agree' : s.alignment === 'conflict' ? ', fundamentals disagree' : ''}\n   ${s.setup}`)); }
  if (d.events.length) { L.push('', 'HIGH-IMPACT RELEASES — NEXT 24 H (Pakistan time)'); d.events.forEach((e) => L.push(`• ${pkt(e.at)} ${e.currency} ${e.title}${e.forecast ? ` · forecast ${e.forecast}` : ''}${e.previous ? ` · prev ${e.previous}` : ''}`)); }
  if (d.avoid.length) L.push('', `⚠ News inside 3 hours: ${d.avoid.join(', ')} — spreads widen; consider waiting.`);
  L.push('', d.disclaimer, 'primepipfx.site');
  return L.join('\n');
}

export function briefingToHtml(d: BriefExport): string {
  const sec = (t: string, body: string) => (body ? `<section><h2>${esc(t)}</h2>${body}</section>` : '');
  const chips = (a: { label: string; dir: string }[]) => a.map((x) => `<span class="chip ${x.dir.toLowerCase()}">${esc(x.label)} ${arrow(x.dir).split(' ')[0]} ${esc(x.dir === 'BULLISH' ? 'Bullish' : x.dir === 'BEARISH' ? 'Bearish' : 'Mixed')}</span>`).join(' ');
  const pairs = (list: BriefExport['bullish']) => list.map((p) => `<div class="row"><b>${esc(p.display)}</b> <span class="mono">${sgn(p.score)} · ${p.confidence}% conf</span><div class="muted">${esc(p.why)}</div></div>`).join('');
  const gold = d.gold ? sec('Gold (XAUUSD) focus',
    `${d.gold.score !== null ? `<div class="row"><b>Fundamentals ${sgn(d.gold.score)}</b> <span class="mono">${d.gold.confidence}% confidence${d.gold.bias ? ` · ${esc(String(d.gold.bias).toLowerCase())}` : ''}</span><div class="muted">${esc(d.gold.why)}</div></div>` : ''}` +
    d.gold.headlines.map((h) => `<div class="row"><span class="chip ${h.dir.toLowerCase()}">Gold ${arrow(h.dir)}</span> ${esc(h.title)} <span class="muted">(${esc(h.source)})</span>${h.why ? `<div class="muted">Why: ${esc(h.why)}</div>` : ''}</div>`).join('')) : '';
  const news = d.topNews?.length ? sec('Market-moving news — last 12 hours', d.topNews.map((n) => `<div class="row"><span class="imp ${n.impact.toLowerCase()}">${esc(n.impact)}</span> <b>${esc(n.title)}</b> <span class="muted">(${esc(n.source)})</span><div>${chips(n.assets)}</div>${n.why ? `<div class="muted">Why: ${esc(n.why)}</div>` : ''}</div>`).join('')) : '';
  const setups = d.setups.length ? sec('Best live set-ups', d.setups.map((s) => `<div class="row"><b>${esc(s.symbol)}</b> <span class="chip ${s.side === 'LONG' ? 'bullish' : 'bearish'}">${esc(s.side)}</span> <span class="muted">${esc(s.regime.toLowerCase())} · score ${s.score}${s.alignment === 'aligned' ? ' · fundamentals agree' : s.alignment === 'conflict' ? ' · fundamentals disagree' : ''}</span><div class="muted">${esc(s.setup)}</div></div>`).join('')) : '';
  const events = d.events.length ? sec('High-impact releases — next 24 hours (Pakistan time)', d.events.map((e) => `<div class="row"><span class="mono">${esc(pkt(e.at))}</span> <b>${esc(e.currency)}</b> ${esc(e.title)} <span class="muted">${e.forecast ? `forecast ${esc(e.forecast)}` : ''}${e.previous ? ` · prev ${esc(e.previous)}` : ''}</span></div>`).join('')) : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PrimePipFX Daily Briefing</title><style>
body{font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:820px;margin:0 auto;padding:22px;color:#0f172a;background:#fff}
h1{font-size:22px;margin:0}h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#334155;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:22px 0 8px}
.sub{color:#475569;font-size:13px}.head{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:10px 14px;margin-top:14px}.head div{margin:2px 0}
.row{padding:7px 0;border-top:1px solid #e2e8f0}.row:first-of-type{border-top:0}.muted{color:#475569;font-size:13px}.mono{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#334155}
.chip{display:inline-block;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:700;border:1px solid #94a3b8;margin:2px 2px 0 0}.chip.bullish{background:#ecfdf5;border-color:#34d399;color:#047857}.chip.bearish{background:#fff1f2;border-color:#fb7185;color:#be123c}
.imp{font-size:11px;font-weight:800;border-radius:4px;padding:1px 6px;color:#fff;background:#64748b}.imp.high{background:#e11d48}.imp.medium{background:#d97706}
.warn{margin-top:14px;background:#fffbeb;border:1px solid #f59e0b;border-radius:10px;padding:9px 12px;font-size:13.5px}.foot{margin-top:26px;font-size:12px;color:#64748b;border-top:1px solid #cbd5e1;padding-top:8px}
@media print{body{padding:0}section{break-inside:avoid}}
</style></head><body><h1>PrimePipFX — Daily Briefing</h1><div class="sub">${esc(pkt(d.generatedAt))} · Pakistan time · primepipfx.site</div>
<div class="head">${d.headline.map((h) => `<div>• ${esc(h)}</div>`).join('')}</div>
${gold}${news}${sec('Strongest fundamentals', pairs(d.bullish))}${sec('Weakest fundamentals', pairs(d.bearish))}${setups}${events}
${d.avoid.length ? `<div class="warn"><b>News inside 3 hours:</b> ${esc(d.avoid.join(', '))} — spreads widen and stops get hunted around releases; consider waiting.</div>` : ''}
<div class="foot">${esc(d.disclaimer)} Market reads are a rule-based guide to the likely direction, not a prediction.</div></body></html>`;
}

function save(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const downloadBriefingHtml = (d: BriefExport) => save(briefingFileName(d, 'html'), 'text/html', briefingToHtml(d));
export const downloadBriefingText = (d: BriefExport) => save(briefingFileName(d, 'txt'), 'text/plain', briefingToText(d));
export async function copyBriefingText(d: BriefExport): Promise<boolean> {
  try { await navigator.clipboard.writeText(briefingToText(d)); return true; } catch {
    try { const t = document.createElement('textarea'); t.value = briefingToText(d); document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; }
  }
}
/** Opens the briefing in a clean window and starts the print dialog (choose "Save as PDF"). */
export function printBriefing(d: BriefExport): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open(); w.document.write(briefingToHtml(d)); w.document.close();
  w.focus(); window.setTimeout(() => { try { w.print(); } catch { /* user can print manually */ } }, 400);
  return true;
}
