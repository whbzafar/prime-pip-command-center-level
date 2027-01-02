import React, { useEffect, useMemo, useRef } from 'react';
import { ChevronsLeft, ChevronsRight, Lock, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { ModeSwitch } from '../ModeSwitch';
import { categoryIntent } from '../categoryIntent';
import { byGroup, type NavCategory } from '../../data/navigation';
import { setSide, switchSide, useSide } from './useSideNav';
import { BrandMark } from './BrandMark';
import './shell.css';

interface Props { categories: NavCategory[]; active: string; onOpen: (id: string) => void; isLocked: (id: string) => boolean }

/** Always in the title bar, on every page: switches the category panel on and off. */
export const SideSwitch: React.FC<{ active: string }> = ({ active }) => {
  const off = useSide(active) === 'off', text = off ? 'Show the category panel' : 'Hide the category panel';
  return (
    <button type="button" className="pp-switch" role="switch" aria-checked={!off} aria-label="Category panel" title={text} data-testid="side-switch" onClick={() => switchSide(off)}>
      {off ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />}{off && <span>Categories</span>}
    </button>
  );
};

/** The same switch on a phone, where the categories stand in a row under the title. */
export const RowSwitch: React.FC<{ active: string }> = ({ active }) => {
  const off = useSide(active) === 'off';
  return <button type="button" className="pp-row-switch" role="switch" aria-checked={!off} data-testid="row-switch" onClick={() => switchSide(off)}><i aria-hidden />Category row</button>;
};

/** The menu on computers and tablets: every category, in groups, always in the same place. */
export const SideNav: React.FC<Props> = ({ categories, active, onOpen, isLocked }) => {
  const side = useSide(active);
  const rail = side === 'rail';
  const groups = useMemo(() => byGroup(categories.filter((c) => !c.owner)), [categories]);
  const own = useMemo(() => categories.filter((c) => c.owner), [categories]);
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-pp-side', side);
    return () => document.documentElement.removeAttribute('data-pp-side');
  }, [side]);
  useEffect(() => {
    // Measured once the new screen is on the page; doing it during the switch cost a second layout of everything.
    const later = setTimeout(() => {
      const el = list.current?.querySelector<HTMLElement>('[aria-current="page"]'), box = list.current;
      if (!el || !box) return;
      const top = el.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 2;
    }, 120);
    return () => clearTimeout(later);
  }, [active, side]);

  if (side === 'off') return null;
  const item = (c: NavCategory) => {
    const Icon = c.icon, locked = isLocked(c.id);
    return (
      <button key={c.id} id={`nav-tab-${c.id.toLowerCase()}`} type="button" {...categoryIntent(c.id)} onClick={() => onOpen(c.id)} aria-current={active === c.id ? 'page' : undefined}
        title={rail ? `${c.name}${locked ? ' (needs a subscription)' : ''}` : c.desc} className="pp-side-item">
        <span className="pp-side-icon"><Icon className="h-4 w-4" strokeWidth={2} aria-hidden /></span>
        {rail ? <span className="sr-only">{c.name}</span> : <span className="min-w-0 flex-1 truncate">{c.name}</span>}
        {locked && <Lock className="pp-side-lock h-3 w-3 shrink-0" aria-label="Needs a subscription" />}
      </button>
    );
  };

  return (
    <aside className="pp-side" data-testid="side-nav">
      <button type="button" className="pp-side-brand" onClick={() => onOpen('DASHBOARD')} title="Go to the dashboard">
        <BrandMark className="h-7 w-7 shrink-0" />
        {!rail && <span className="pp-side-name">PrimePips<b>FX</b></span>}
      </button>
      <nav ref={list} aria-label="Categories" className="pp-side-list">
        {groups.map((g) => (
          <div key={g.id} className="pp-side-group" role="group" aria-label={g.name} data-g={g.id}>
            {rail ? <span className="pp-side-rule" aria-hidden /> : <h2 className="pp-side-head">{g.name}</h2>}
            {g.items.map(item)}
          </div>
        ))}
      </nav>
      {own.length > 0 && <div className="pp-side-own" role="group" aria-label="Owner" data-g="owner">{own.map(item)}</div>}
      <div className="pp-side-foot">
        {!rail && <ModeSwitch />}
        <button type="button" className="pp-icon-btn" onClick={() => setSide(rail ? 'full' : 'rail')} aria-label={rail ? 'Show category names' : 'Fold the menu to icons'} title={rail ? 'Show category names' : 'Fold the menu to icons'} data-testid="side-toggle">
          {rail ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
};
