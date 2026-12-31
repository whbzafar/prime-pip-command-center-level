import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { BRIEFS, briefFor, type Two } from '../../data/briefs';

type Lang = 'en' | 'ur';
const KEY = 'ppfx_brief_lang';
const savedLang = (): Lang | null => { try { const v = localStorage.getItem(KEY); return v === 'en' || v === 'ur' ? v : null; } catch { return null; } };

const HEAD: Record<'what' | 'how' | 'why' | 'tools', Two> = {
  what: ['What it is for', 'یہ کس کام کے لیے ہے'],
  how: ['How to use it', 'استعمال کیسے کریں'],
  why: ['What you gain', 'آپ کو کیا فائدہ ہوگا'],
  tools: ['Tools inside', 'اس کے اندر کے ٹولز'],
};

/** The window itself. It is loaded with the texts only when somebody opens a Brief. */
export default function BriefDialog({ first, onClose }: { first: string; onClose: () => void }) {
  const [key, setKey] = useState(first);
  const [lang, setLang] = useState<Lang | null>(savedLang);
  const box = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => setKey(first), [first]);
  useEffect(() => { if (key && box.current && !box.current.open) box.current.showModal(); body.current?.scrollTo?.(0, 0); }, [key]);
  const brief = briefFor(key);
  useEffect(() => { if (!brief) onClose(); }, [brief, onClose]);
  if (!brief) return null;

  const choose = (l: Lang) => { setLang(l); try { localStorage.setItem(KEY, l); } catch { /* storage blocked */ } };
  const i = lang === 'ur' ? 1 : 0;
  const t = (x: Two) => x[i];
  const parent = key.includes('/') && !key.startsWith('GROUP/') ? key.split('/')[0] : null;
  const tools = Object.keys(BRIEFS).filter((k) => k.startsWith(`${parent ?? key}/`));
  return createPortal(
    <dialog ref={box} className="pp-brief" aria-labelledby="pp-brief-title" data-testid="category-brief" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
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
}
