import React, { useEffect, useRef, useState } from 'react';
import { BookOpenText, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { BRIEFS, briefFor, type Two } from '../../data/briefs';
import './brief.css';

type Lang = 'en' | 'ur';
const EVT = 'ppfx:category-brief';
const KEY = 'ppfx_brief_lang';
const savedLang = (): Lang | null => { try { const v = localStorage.getItem(KEY); return v === 'en' || v === 'ur' ? v : null; } catch { return null; } };

/** Opens the Brief of a category ("RISK"), a tool in it ("MARKET_LAB/hours") or an automatic group ("GROUP/Sector · Banks"). */
export const openCategoryBrief = (key: string) => window.dispatchEvent(new CustomEvent(EVT, { detail: key }));

/** `inline` renders a span, for places inside another button such as a card. */
export const CategoryBriefButton: React.FC<{ id: string; className?: string; inline?: boolean; label?: string }> = ({ id, className = '', inline, label = 'Brief' }) => {
  const brief = briefFor(id); if (!brief) return null;
  const open = (e: React.SyntheticEvent) => { e.stopPropagation(); e.preventDefault(); openCategoryBrief(id); };
  const rest = { title: `What ${brief.name[0]} is for, in English or Urdu`, 'data-brief': id, className: `pp-brief-btn ${className}`, onClick: open };
  const body = <><BookOpenText className="h-3.5 w-3.5" aria-hidden />{label}</>;
  return inline
    ? <span role="button" tabIndex={0} aria-label={`Brief: ${brief.name[0]}`} {...rest} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e); }}>{body}</span>
    : <button type="button" aria-label={`Brief: ${brief.name[0]}`} {...rest}>{body}</button>;
};

const HEAD: Record<'what' | 'how' | 'why' | 'tools', Two> = {
  what: ['What it is for', 'یہ کس کام کے لیے ہے'],
  how: ['How to use it', 'استعمال کیسے کریں'],
  why: ['What you gain', 'آپ کو کیا فائدہ ہوگا'],
  tools: ['Tools inside', 'اس کے اندر کے ٹولز'],
};

export const CategoryBriefHost: React.FC = () => {
  const [key, setKey] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang | null>(savedLang);
  const box = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: Event) => setKey(String((e as CustomEvent).detail));
    window.addEventListener(EVT, on); return () => window.removeEventListener(EVT, on);
  }, []);
  useEffect(() => { if (key && box.current && !box.current.open) box.current.showModal(); body.current?.scrollTo?.(0, 0); }, [key]);
  const brief = key ? briefFor(key) : null;
  if (!key || !brief) return null;

  const choose = (l: Lang) => { setLang(l); try { localStorage.setItem(KEY, l); } catch { /* storage blocked */ } };
  const i = lang === 'ur' ? 1 : 0;
  const t = (x: Two) => x[i];
  const parent = key.includes('/') && !key.startsWith('GROUP/') ? key.split('/')[0] : null;
  const tools = Object.keys(BRIEFS).filter((k) => k.startsWith(`${parent ?? key}/`));
  return createPortal(
    <dialog ref={box} className="pp-brief" aria-labelledby="pp-brief-title" data-testid="category-brief" onClose={() => setKey(null)} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
      <div className="pp-brief-top">
        <h2 id="pp-brief-title" lang={lang ?? 'en'} dir={lang === 'ur' ? 'rtl' : 'ltr'}>{t(brief.name)}</h2>
        {lang && <div className="pp-brief-lang" role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === 'en'} onClick={() => choose('en')}>English</button>
          <button type="button" aria-pressed={lang === 'ur'} onClick={() => choose('ur')} lang="ur">اردو</button>
        </div>}
        <button type="button" className="pp-brief-x" onClick={() => box.current?.close()} aria-label="Close"><X className="h-4 w-4" /></button>
      </div>
      {!lang ? (
        <div className="pp-brief-choose">
          <p>In which language do you want to read it?<br /><span lang="ur" dir="rtl">آپ اسے کس زبان میں پڑھنا چاہتے ہیں؟</span></p>
          <div><button type="button" onClick={() => choose('en')} data-testid="brief-en">English</button><button type="button" onClick={() => choose('ur')} lang="ur" data-testid="brief-ur">اردو</button></div>
        </div>
      ) : (
        <div ref={body} className="pp-brief-body" lang={lang} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
          <section><h3>{t(HEAD.what)}</h3><p>{t(brief.what)}</p></section>
          <section><h3>{t(HEAD.how)}</h3><ol>{brief.how.map((x) => <li key={x[0]}>{t(x)}</li>)}</ol></section>
          <section><h3>{t(HEAD.why)}</h3><ul>{brief.why.map((x) => <li key={x[0]}>{t(x)}</li>)}</ul></section>
          {brief.note && <p className="pp-brief-note">{t(brief.note)}</p>}
          {tools.length > 0 && <section><h3>{t(HEAD.tools)}</h3><div className="pp-brief-tools">
            {parent && <button type="button" onClick={() => setKey(parent)}>{t(BRIEFS[parent].name)}</button>}
            {tools.map((k) => <button key={k} type="button" aria-current={k === key ? 'true' : undefined} onClick={() => setKey(k)}>{t(BRIEFS[k].name)}</button>)}
          </div></section>}
        </div>
      )}
    </dialog>, document.body);
};
