import React, { useState } from 'react';
import { speak, stopSpeaking } from '../../utils/agentVoice';

/** Renders the playbook; every chapter can be read aloud; the whole book downloads as a printable page (Save as PDF). */
export interface Playbook { title: string; intro: string; chapters: { title: string; summary: string; rules: string[]; example: string; mistakes: string[]; checklist: string[] }[]; riskRules: string[]; gaps: string[]; at?: number; basedOn?: { notes: number; rules: number } }

const esc = (s: string) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export function playbookHtml(b: Playbook): string {
  const list = (a: string[]) => (a?.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(b.title)}</title><style>
body{font-family:Georgia,'Noto Nastaliq Urdu',serif;max-width:820px;margin:40px auto;padding:0 24px;color:#111;line-height:1.6}
h1{font-size:30px;border-bottom:3px solid #d4a017;padding-bottom:8px}h2{margin-top:36px;color:#0f5132;page-break-after:avoid}
h3{font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:#555;margin-bottom:4px}.ex{background:#f6f3e8;border-left:4px solid #d4a017;padding:10px 14px}
.chk li{list-style:'☐  '}.gap{background:#fff4f4;border:1px solid #f1b0b0;padding:10px 14px}footer{margin-top:40px;font-size:12px;color:#777}
@media print{body{margin:0}h2{page-break-before:auto}}</style></head><body dir="auto">
<h1>${esc(b.title)}</h1><p>${esc(b.intro)}</p>
${b.chapters.map((c, i) => `<h2>${i + 1}. ${esc(c.title)}</h2><p>${esc(c.summary)}</p>${c.rules?.length ? `<h3>Rules</h3>${list(c.rules)}` : ''}${c.example ? `<h3>Example (illustrative)</h3><div class="ex">${esc(c.example)}</div>` : ''}${c.mistakes?.length ? `<h3>Common mistakes</h3>${list(c.mistakes)}` : ''}${c.checklist?.length ? `<h3>Checklist</h3><ul class="chk">${c.checklist.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`).join('')}
${b.riskRules?.length ? `<h2>Risk rules</h2>${list(b.riskRules)}` : ''}
${b.gaps?.length ? `<h2>Still to be taught</h2><div class="gap">${list(b.gaps)}</div>` : ''}
<footer>PrimePipFX · Written from Wahab's own lessons${b.at ? ` · ${new Date(b.at).toLocaleDateString()}` : ''}. Education only, not financial advice.</footer></body></html>`;
}

export const PlaybookView: React.FC<{ book: Playbook; lang: string }> = ({ book, lang }) => {
  const [open, setOpen] = useState(0);
  const [reading, setReading] = useState<number | null>(null);
  const read = (i: number) => {
    if (reading === i) { stopSpeaking(); setReading(null); return; }
    const c = book.chapters[i]; setReading(i);
    void speak(`${c.title}. ${c.summary} ${c.rules.join('. ')}. ${c.example}`, lang, (on) => { if (!on) setReading((r) => (r === i ? null : r)); });
  };
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([playbookHtml(book)], { type: 'text/html' })); a.download = `${book.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'playbook'}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
  const print = () => { const w = window.open('', '_blank'); if (!w) return download(); w.document.write(playbookHtml(book)); w.document.close(); setTimeout(() => w.print(), 400); };
  return (
    <div data-testid="playbook-view" dir="auto">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold text-amber-200">📘 {book.title}</h2>
        <button onClick={print} className="rounded-lg border border-white/15 px-3 py-1 text-xs">🖨 Print / Save PDF</button>
        <button onClick={download} className="rounded-lg border border-white/15 px-3 py-1 text-xs">⬇ Download</button>
      </div>
      <p className="mb-3 text-sm text-slate-300">{book.intro}</p>
      <div className="space-y-2">
        {book.chapters.map((c, i) => (
          <div key={i} className={`rounded-xl border ${open === i ? 'border-amber-400/40 bg-amber-500/[0.04]' : 'border-white/10'} p-3`}>
            <div className="flex items-center gap-2">
              <button onClick={() => setOpen(open === i ? -1 : i)} className="mr-auto text-left font-semibold">{i + 1}. {c.title}</button>
              <button onClick={() => read(i)} className="rounded-lg border border-cyan-400/40 px-2 py-0.5 text-xs text-cyan-200">{reading === i ? '■ stop' : '🔊 listen'}</button>
            </div>
            {open === i && (
              <div className="mt-2 space-y-2 text-[13px] text-slate-200">
                <p>{c.summary}</p>
                {c.rules?.length > 0 && <div><div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">Rules</div><ul className="list-disc pl-5">{c.rules.map((r, k) => <li key={k}>{r}</li>)}</ul></div>}
                {c.example && <div className="rounded-lg border-l-4 border-amber-400 bg-black/30 p-2.5"><div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">Example (illustrative)</div>{c.example}</div>}
                {c.mistakes?.length > 0 && <div><div className="text-[11px] font-bold uppercase tracking-widest text-rose-300">Common mistakes</div><ul className="list-disc pl-5">{c.mistakes.map((r, k) => <li key={k}>{r}</li>)}</ul></div>}
                {c.checklist?.length > 0 && <div><div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">Checklist</div><ul className="pl-1">{c.checklist.map((r, k) => <li key={k}>☐ {r}</li>)}</ul></div>}
              </div>
            )}
          </div>
        ))}
      </div>
      {book.riskRules?.length > 0 && <div className="mt-3 rounded-xl border border-white/10 p-3 text-[13px]"><b>Risk rules</b><ul className="list-disc pl-5">{book.riskRules.map((r, k) => <li key={k}>{r}</li>)}</ul></div>}
      {book.gaps?.length > 0 && <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/5 p-3 text-[12.5px] text-amber-100"><b>Not taught yet (the book will not guess these):</b><ul className="list-disc pl-5">{book.gaps.map((r, k) => <li key={k}>{r}</li>)}</ul></div>}
    </div>
  );
};
