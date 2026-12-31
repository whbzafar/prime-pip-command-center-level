import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { BookOpenText } from 'lucide-react';
import { navCategory } from '../../data/navigation';
import './brief.css';

const BriefDialog = React.lazy(() => import('./BriefDialog'));
const EVT = 'ppfx:category-brief';
/** Opens the Brief of a category ("RISK"), a tool in it ("MARKET_LAB/hours"), an automatic group ("GROUP/Sector · Banks") or a built tool ("AUTO/goldcheck"). */
export const openCategoryBrief = (key: string) => window.dispatchEvent(new CustomEvent(EVT, { detail: key }));

/** `inline` renders a span, for places inside another button such as a card. */
export const CategoryBriefButton: React.FC<{ id: string; className?: string; inline?: boolean; label?: string }> = ({ id, className = '', inline, label = 'Brief' }) => {
  if (!id.includes('/') && !navCategory(id)) return null; // briefs.test.ts makes sure that every category and tool has one
  const open = (e: React.SyntheticEvent) => { e.stopPropagation(); e.preventDefault(); openCategoryBrief(id); };
  const warm = () => { void import('./BriefDialog'); };
  const rest = { title: 'What it is for and how to use it, in English or Urdu', 'data-brief': id, className: `pp-brief-btn ${className}`, onClick: open, onPointerEnter: warm, onFocus: warm };
  const name = `Brief${navCategory(id) ? `: ${navCategory(id)!.name}` : ''}`; const body = <><BookOpenText className="h-3.5 w-3.5" aria-hidden />{label}</>;
  return inline
    ? <span role="button" tabIndex={0} aria-label={name} {...rest} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e); }}>{body}</span>
    : <button type="button" aria-label={label === 'Brief' ? name : undefined} {...rest}>{body}</button>;
};

export const CategoryBriefHost: React.FC = () => {
  const [key, setKey] = useState<string | null>(null); const close = useCallback(() => setKey(null), []);
  useEffect(() => { const on = (e: Event) => setKey(String((e as CustomEvent).detail)); window.addEventListener(EVT, on); return () => window.removeEventListener(EVT, on); }, []);
  return key ? <Suspense fallback={null}><BriefDialog first={key} onClose={close} /></Suspense> : null;
};
