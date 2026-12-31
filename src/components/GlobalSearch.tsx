import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { MainNavTab } from './Header';
import { categoryIntent } from './categoryIntent';
import type { CategoryBrief } from '../data/briefs';
import { matchesCategory, NAV_GROUPS, navCategory, visibleCategories } from '../data/navigation';
import { getStoredUser } from '../utils/authClient';
import { openTool } from '../utils/openTool';

interface GlobalSearchProps { onNavigate: (tab: MainNavTab) => void }
interface Hit { key: string; title: string; where: string; about: string }

/** Categories first, then the tools inside them. A new category or tool is found as soon as it is in the menu and has its Brief. */
export function findPlaces(query: string, user: Parameters<typeof visibleCategories>[0], briefs: Record<string, CategoryBrief> = {}): Hit[] {
  const q = query.trim().toLowerCase(); if (!q) return [];
  const seen = visibleCategories(user);
  const own = seen.filter((c) => matchesCategory(c, q)).map((c) => ({ key: c.id, title: c.name, where: NAV_GROUPS.find((g) => g.id === c.group)!.name, about: c.desc }));
  const inside = Object.entries(briefs).filter(([k, b]) => k.includes('/') && seen.some((c) => c.id === k.split('/')[0]) && `${b.name[0]} ${b.what[0]}`.toLowerCase().includes(q)).map(([k, b]) => ({ key: k, title: b.name[0], where: navCategory(k.split('/')[0])!.name, about: b.what[0] }));
  const starts = (h: Hit) => (h.title.toLowerCase().startsWith(q) ? 0 : h.title.toLowerCase().includes(q) ? 1 : 2);
  return [...own, ...inside].sort((a, b) => starts(a) - starts(b)).slice(0, 8);
}

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [briefs, setBriefs] = useState<Record<string, CategoryBrief>>(); // the tools inside the categories, loaded when somebody starts to search
  const learn = () => { if (!briefs) void import('../data/briefs').then((m) => setBriefs(m.BRIEFS)).catch(() => undefined); };
  const hits = useMemo(() => findPlaces(query, getStoredUser() as any, briefs), [query, briefs]);
  const go = (key: string) => { openTool(key, onNavigate); setQuery(''); setIsOpen(false); };
  return (
    <div className="pp-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsOpen(false); }}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); if (hits[0]) go(hits[0].key); }}>
        <Search className="h-4 w-4" aria-hidden />
        <input type="search" value={query} placeholder="Find a category or tool" aria-label="Find a category or tool" aria-expanded={isOpen && !!query.trim()}
          onChange={(e) => { setQuery(e.target.value); setIsOpen(true); }} onFocus={() => { setIsOpen(true); learn(); }} onKeyDown={(e) => { if (e.key === 'Escape') { setQuery(''); setIsOpen(false); } }} />
      </form>
      {isOpen && query.trim() && (
        <div className="pp-search-list">
          {hits.map((h) => <button key={h.key} type="button" {...categoryIntent(h.key.split('/')[0])} onClick={() => go(h.key)}><b>{h.title}</b> <span>{h.where}</span><small>{h.about}</small></button>)}
          {!hits.length && <p>Nothing found for “{query}”.</p>}
        </div>
      )}
    </div>
  );
};
