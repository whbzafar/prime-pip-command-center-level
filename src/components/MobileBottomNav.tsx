import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Calculator, ClipboardCheck, LayoutGrid, Plus, type LucideIcon } from 'lucide-react';
import type { MainNavTab } from './Header';
import './shell/shell.css';

interface MobileBottomNavProps {
  activeTab: MainNavTab;
  onSelectTab: (tab: MainNavTab) => void;
  onOpenNewTrade: () => void;
  onOpenAllCategories: () => void;
}
const MAIN: { id: MainNavTab; name: string; icon: LucideIcon }[] = [
  { id: 'DASHBOARD', name: 'Dashboard', icon: Activity },
  { id: 'PRE_TRADE_PLAN', name: 'Plan', icon: ClipboardCheck },
  { id: 'LOT_SIZE', name: 'Lot size', icon: Calculator },
];

/** The bar at the bottom of a phone: three daily tools, a new trade, and everything else. */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ activeTab, onSelectTab, onOpenNewTrade, onOpenAllCategories }) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  const item = (name: string, Icon: LucideIcon, on: boolean, press: () => void) => (
    <button key={name} type="button" onClick={press} aria-current={on ? 'page' : undefined}><Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden /><span>{name}</span></button>
  );
  return createPortal(
    <nav aria-label="Main tools" className="pp-bottom md:hidden" style={{ touchAction: 'manipulation' }}>
      {MAIN.slice(0, 2).map((m) => item(m.name, m.icon, activeTab === m.id, () => onSelectTab(m.id)))}
      <button type="button" className="pp-bottom-new" onClick={onOpenNewTrade}><i><Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden /></i><span>New trade</span></button>
      {item(MAIN[2].name, MAIN[2].icon, activeTab === MAIN[2].id, () => onSelectTab(MAIN[2].id))}
      {item('All', LayoutGrid, !MAIN.some((m) => m.id === activeTab), onOpenAllCategories)}
    </nav>, document.body);
};
