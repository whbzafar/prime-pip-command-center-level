import React, { useEffect, useMemo, useRef } from 'react';
import { ChevronsLeft, ChevronsRight, Lock } from 'lucide-react';
import { ModeSwitch } from '../ModeSwitch';
import { categoryIntent } from '../categoryIntent';
import { byGroup, type NavCategory } from '../../data/navigation';
import { setSide, useSide } from './useSideNav';
import { BrandMark } from './BrandMark';
import './shell.css';

interface Props { categories: NavCategory[]; active: string; onOpen: (id: string) => void; isLocked: (id: string) => boolean }

/** The menu on computers and tablets: every category, in groups, always in the same place. */
export const SideNav: React.FC<Props> = ({ categories, active, onOpen, isLocked }) => {
  const side = useSide(active);
  const rail = side === 'rail';
  const groups = useMemo(() => byGroup(categories), [categories]);
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-pp-side', side);
    return () => document.documentElement.removeAttribute('data-pp-side');
  }, [side]);
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-current="page"]'), box = list.current;
    if (!el || !box) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 2;
  }, [active]);

  return (
    <aside className="pp-side" data-testid="side-nav">
      <button type="button" className="pp-side-brand" onClick={() => onOpen('DASHBOARD')} title="Go to the dashboard">
        <BrandMark className="h-7 w-7 shrink-0" />
        {!rail && <span className="pp-side-name">PrimePips<b>FX</b></span>}
      </button>
      <nav ref={list} aria-label="Categories" className="pp-side-list">
        {groups.map((g) => (
          <div key={g.id} className="pp-side-group" role="group" aria-label={g.name}>
            {rail ? <span className="pp-side-rule" aria-hidden /> : <h2 className="pp-side-head">{g.name}</h2>}
            {g.items.map((c) => {
              const Icon = c.icon, locked = isLocked(c.id), on = active === c.id;
              return (
                <button key={c.id} id={`nav-tab-${c.id.toLowerCase()}`} type="button" {...categoryIntent(c.id)} onClick={() => onOpen(c.id)} aria-current={on ? 'page' : undefined}
                  title={rail ? `${c.name}${locked ? ' (needs a subscription)' : ''}` : c.desc} className="pp-side-item">
                  <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.9} aria-hidden />
                  {rail ? <span className="sr-only">{c.name}</span> : <span className="min-w-0 flex-1 truncate">{c.name}</span>}
                  {locked && <Lock className="pp-side-lock h-3 w-3 shrink-0" aria-label="Needs a subscription" />}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="pp-side-foot">
        {!rail && <ModeSwitch />}
        <button type="button" className="pp-icon-btn" onClick={() => setSide(rail ? 'full' : 'rail')} aria-label={rail ? 'Show category names' : 'Fold the menu to icons'} title={rail ? 'Show category names' : 'Fold the menu to icons'} data-testid="side-toggle">
          {rail ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
};
