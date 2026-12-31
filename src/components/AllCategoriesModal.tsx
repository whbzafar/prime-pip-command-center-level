import React, { useEffect, useMemo, useState } from 'react';
import { Lock, LogOut, Search, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { MainNavTab } from './Header';
import type { UserAccount } from '../types';
import { categoryIntent } from './categoryIntent';
import { ModeSwitch } from './ModeSwitch';
import { CategoryBriefButton } from './shell/CategoryBrief';
import { byGroup, matchesCategory, visibleCategories } from '../data/navigation';
import { isCategoryLockedInDemo } from '../data/categorySummaries';
import { isTabInMode, useAppMode } from '../utils/appMode';

interface AllCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: MainNavTab;
  onSelectTab: (tab: MainNavTab) => void;
  currentUser?: UserAccount | null;
  isDemoMode?: boolean;
  onOpenSubscription?: () => void;
  onLogout?: () => void;
}

/** Every category on one page, in the same groups and order as the side menu, each with its Brief. */
export const AllCategoriesModal: React.FC<AllCategoriesModalProps> = ({ isOpen, onClose, onLogout, activeTab, onSelectTab, currentUser, isDemoMode = false }) => {
  const [query, setQuery] = useState('');
  const appMode = useAppMode();
  const groups = useMemo(() => byGroup(visibleCategories(currentUser, (id) => isTabInMode(id, appMode)).filter((c) => matchesCategory(c, query))), [currentUser, appMode, query]);

  useEffect(() => {
    if (!isOpen) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey); };
  }, [isOpen, onClose]);
  if (!isOpen) return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="all-categories-title" className="pp-all" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pp-all-box">
        <div className="pp-all-top">
          <h2 id="all-categories-title">All categories</h2>
          <label className="pp-all-search"><Search className="h-4 w-4" aria-hidden /><input type="search" autoFocus={window.innerWidth >= 768} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a category or tool" aria-label="Find a category or tool" /></label>
          <button type="button" className="pp-icon-btn" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="pp-all-body">
          {!groups.length && <p className="py-10 text-center text-sm">Nothing found for “{query}”. <button type="button" className="underline cursor-pointer" onClick={() => setQuery('')}>Show all categories</button></p>}
          {groups.map((g) => (
            <section key={g.id} aria-label={g.name}>
              <h3>{g.name}</h3>
              <div className="pp-all-grid">
                {g.items.map((c) => {
                  const Icon = c.icon; const locked = isCategoryLockedInDemo(c.id, isDemoMode, currentUser);
                  return (
                    <div key={c.id} className="pp-all-item" data-on={activeTab === c.id ? '' : undefined}>
                      <button type="button" {...categoryIntent(c.id)} aria-current={activeTab === c.id ? 'page' : undefined} onClick={() => { onSelectTab(c.id as MainNavTab); onClose(); }}>
                        <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden />
                        <span><b>{c.name}{locked && <Lock className="ms-1.5 inline h-3 w-3" aria-label="Needs a subscription" />}</b><small>{c.desc}</small></span>
                      </button>
                      <CategoryBriefButton id={c.id} />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="pp-all-foot">
          <ModeSwitch />
          <span className="flex-1" />
          {currentUser && onLogout && <><span className="min-w-0 truncate text-[13px]">Signed in as {currentUser.username}</span><button type="button" data-testid="mobile-logout" className="pp-btn" onClick={() => { onClose(); onLogout(); }}><LogOut className="h-3.5 w-3.5" />Sign out</button></>}
        </div>
      </div>
    </div>, document.body);
};
