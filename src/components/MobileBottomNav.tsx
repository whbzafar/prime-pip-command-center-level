import { categoryIntent } from './categoryIntent';
import { ModeSwitch } from './ModeSwitch';
import { useAppMode, isTabInMode } from '../utils/appMode';
import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { LogOut,
  Activity,
  BookOpen,
  Brain,
  Crosshair,
  Plus,
  LayoutGrid,
  X,
  Search,
  BarChart3,
  Compass,
  Radio,
  Calculator,
  FileText,
  ShieldAlert,
  Award,
  Wind,
  Sparkles,
  Calendar,
  PenTool,
  Users,
  MessageSquare,
  Settings2,
  ShieldCheck,
  Cpu,
  GraduationCap,
  Lock,
  Clock,
  ChevronRight,
  Layers,
  Globe2,
  CandlestickChart,
  Smartphone,
  Wallet,
  Library,
  Trophy,
} from 'lucide-react';
import { MainNavTab } from './Header';
import { UserAccount } from '../types';
import { isCategoryLockedInDemo } from '../data/categorySummaries';

interface MobileBottomNavProps {
  activeTab: MainNavTab;
  onSelectTab: (tab: MainNavTab) => void;
  onOpenNewTrade: () => void;
  currentUser?: UserAccount | null;
  onOpenEvolution?: () => void;
  onOpenBackupModal?: () => void;
  onOpenAllCategories?: () => void;
  isDemoMode?: boolean;
  onLogout?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenNewTrade,
  currentUser,
  onOpenEvolution,
  onOpenBackupModal,
  onOpenAllCategories,
  isDemoMode,
  onLogout,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const isDemo = isDemoMode || (typeof window !== 'undefined' && localStorage.getItem('primepipfx_demo_mode') === 'true');

  const appMode = useAppMode();
  const allCategories = useMemo(() => {
    return [
      { id: 'DASHBOARD' as MainNavTab, label: '01. Dashboard', desc: 'Tactical overview & trade metrics', icon: Activity, section: 'Core' },
      { id: 'JOURNAL' as MainNavTab, label: '02. Trade Journal', desc: 'Detailed log & execution vault', icon: BookOpen, section: 'Core' },
      { id: 'LOT_SIZE' as MainNavTab, label: '03. Lot Size Calculator', desc: 'Exact risk positioning tool', icon: Calculator, section: 'Risk & Strategy' },
      { id: 'RISK' as MainNavTab, label: '04. Risk Management', desc: 'Discipline rules & trade limits', icon: Crosshair, section: 'Risk & Strategy' },
      { id: 'PRE_TRADE_PLAN' as MainNavTab, label: '05. Pre-Trade Plan', desc: '3-phase execution checklist gatekeeper', icon: ShieldAlert, highlight: true, section: 'Risk & Strategy' },
      { id: 'SBT_MODELS' as MainNavTab, label: '06. SBT Models', desc: '10 Structure-Based Trading models & PDF assets', icon: Layers, highlight: true, section: 'Core' },
      { id: 'FUNDAMENTAL_CALENDAR' as MainNavTab, label: '07. Live News Calendar', desc: '100% live TradingView news in Forex Factory folder layout (PKT)', icon: Calendar, highlight: true, section: 'Market Intelligence' },
      { id: 'FUNDAMENTAL_INDICATORS' as MainNavTab, label: '08. Fundamental Indicator', desc: 'Deterministic 8-currency economic scoring & differential intelligence', icon: Globe2, highlight: true, section: 'Market Intelligence' },
      { id: 'FREEHAND_WORKSPACE' as MainNavTab, label: '09. Freehand Canvas', desc: 'Diagramming & markup workspace', icon: PenTool, section: 'Research & Tools' },
      { id: 'PRO_TRADING' as MainNavTab, label: '10. Premium TradingView', desc: 'Live TradingView interactive charts & real-time quotes', icon: CandlestickChart, highlight: true, section: 'Market Intelligence' },
      { id: 'BACKTESTING' as MainNavTab, label: '11. Backtesting', desc: 'TradingView candlestick charts, full drawing tools, indicators & bar replay', icon: CandlestickChart, highlight: true, section: 'Market Intelligence' },
      { id: 'META5_PREMIUM' as MainNavTab, label: '13. Meta 5', desc: 'Authentic mobile MT5 terminal with live broker & prop firm trading', icon: Smartphone, highlight: false, locked: true, comingSoon: false, section: 'Market Intelligence' },
      { id: 'COMPOUNDING' as MainNavTab, label: '14. Compounding Tools', desc: 'Long-term growth simulator', icon: Calculator, section: 'Market Intelligence' },
      { id: 'MOTIVATION' as MainNavTab, label: '15. Motivation', desc: 'Uplifting videos — never give up', icon: Sparkles, highlight: true, section: 'Mindset & Health' },
      { id: 'COMMUNITY' as MainNavTab, label: '16. Contacts', desc: 'Find classmates, chat, call and share', icon: Users, highlight: true, section: 'Market Intelligence' },
      { id: 'WALLET' as MainNavTab, label: '17. Wallet', desc: 'USDT practice board, balances and address checks', icon: Wallet, highlight: true, section: 'Research & Tools' },
      { id: 'PSYCHOLOGY' as MainNavTab, label: '18. Psychological Center', desc: 'Emotional state & cognitive audit', icon: Brain, highlight: true, section: 'Mindset & Health' },
      { id: 'RESEARCH' as MainNavTab, label: '19. Academic Research', desc: 'OpenAlex academic market research engine', icon: Compass, highlight: true, section: 'Research & Tools' },
      { id: 'PERFORMANCE' as MainNavTab, label: '20. Performance Report', desc: 'Win rates, R:R & drawdowns', icon: BarChart3, section: 'Analytics' },
      { id: 'DAILY_DEV' as MainNavTab, label: '21. Daily Development', desc: 'Traders habit tracker & routines', icon: Award, section: 'Mindset & Health' },
      { id: 'CALMING_TOOLS' as MainNavTab, label: '22. Trading Tool Suite', desc: 'Diaphragmatic breathing & focus tools', icon: Wind, highlight: true, section: 'Mindset & Health' },
      { id: 'PRO_LEARNING' as MainNavTab, label: '23. Pro Trading Learning', desc: 'Learn trading from zero · institutional trading · SBT bot', icon: GraduationCap, highlight: true, section: 'Research & Tools' },
      { id: 'BOOK_SESSION' as MainNavTab, label: '24. Book a Session', desc: '1-on-1 mentorship consultation', icon: MessageSquare, highlight: true, section: 'Community' },
      { id: 'SETTINGS' as MainNavTab, label: '25. Data Export & Backup', desc: 'Export journal & restore state', icon: Settings2, section: 'Operations' },
      ...((currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER') ? [{ id: 'PRIME_AGENT' as MainNavTab, label: '26. Prime Agent (Beta)', desc: 'Teach a setup, test it on real gold history', icon: Brain, highlight: true, section: 'Administration' }] : []),
      { id: 'ADMIN' as MainNavTab, label: '27. Admin Panel (Owner)', desc: 'User access & customer controls', icon: ShieldCheck, highlight: true, section: 'Administration' },
      { id: 'SIGNALS' as MainNavTab, label: '28. Premium Signals', desc: 'Institutional VIP trade setups', icon: Radio, comingSoon: false, isLive: true, highlight: true, section: 'Community' },
    ].filter((c: any) => isTabInMode(c.id, appMode));
  }, [currentUser, appMode]);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return allCategories;
    const q = searchQuery.toLowerCase();
    return allCategories.filter(
      (c) => c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q) || c.section.toLowerCase().includes(q)
    );
  }, [allCategories, searchQuery]);

  const handleSelect = (id: MainNavTab) => {
    setIsMoreOpen(false);
    if (id === 'SETTINGS' && onOpenBackupModal) {
      onOpenBackupModal();
      return;
    }
    onSelectTab(id);
  };

  const isMoreTabActive = !['DASHBOARD', 'PRE_TRADE_PLAN', 'LOT_SIZE', 'JOURNAL'].includes(activeTab);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#070b14]/98 border-t border-cyan-500/25 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] md:hidden select-none shadow-2xl backdrop-blur-md"
        style={{ touchAction: 'manipulation' }}
      >
        <div className="flex items-center justify-around max-w-md mx-auto relative">
          {/* 1. Dashboard */}
          <button
            onClick={() => onSelectTab('DASHBOARD')}
            className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all duration-150 relative min-w-[56px] min-h-[44px] prime-ios-touch cursor-pointer ${
              activeTab === 'DASHBOARD' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div
              className={`w-9 h-8 rounded-xl flex items-center justify-center transition-all ${
                activeTab === 'DASHBOARD'
                  ? 'bg-blue-500/20 text-cyan-400 shadow-sm shadow-blue-500/20 scale-105'
                  : 'bg-transparent text-slate-400'
              }`}
            >
              <Activity className="w-4 h-4 stroke-[2.2]" />
            </div>
            <span className="text-[10px] font-military tracking-tight mt-0.5 select-none">Dashboard</span>
            {activeTab === 'DASHBOARD' && (
              <span className="absolute bottom-0 w-3.5 h-0.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
            )}
          </button>

          {/* 2. Pre-Trade Plan */}
          <button
            onClick={() => onSelectTab('PRE_TRADE_PLAN')}
            className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all duration-150 relative min-w-[56px] min-h-[44px] prime-ios-touch cursor-pointer ${
              activeTab === 'PRE_TRADE_PLAN' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div
              className={`w-9 h-8 rounded-xl flex items-center justify-center transition-all relative ${
                activeTab === 'PRE_TRADE_PLAN'
                  ? 'bg-blue-500/20 text-cyan-400 shadow-sm shadow-blue-500/20 scale-105'
                  : 'bg-transparent text-slate-400'
              }`}
            >
              <ShieldAlert className="w-4 h-4 stroke-[2.2]" />
            </div>
            <span className="text-[10px] font-military tracking-tight mt-0.5 select-none">Pre-Plan</span>
            {activeTab === 'PRE_TRADE_PLAN' && (
              <span className="absolute bottom-0 w-3.5 h-0.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
            )}
          </button>

          {/* 3. Center Trade Action / Journal Button */}
          <button
            onClick={onOpenNewTrade}
            className="flex flex-col items-center justify-center py-1 px-1.5 -mt-5 group prime-ios-touch cursor-pointer min-h-[44px]"
            title="Enter New Trade / Journal"
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-blue-500 via-cyan-400 to-amber-300 text-slate-950 flex items-center justify-center shadow-lg shadow-blue-500/40 border-2 border-[#020617] prime-light-sweep transition-transform duration-150 group-active:scale-90">
              <Plus className="w-6 h-6 stroke-[3]" />
            </div>
            <span className="text-[9px] font-military font-bold text-cyan-400 tracking-wider mt-0.5 select-none">
              TRADE
            </span>
          </button>

          {/* 4. Lot Size Calculator */}
          <button
            onClick={() => onSelectTab('LOT_SIZE')}
            className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all duration-150 relative min-w-[56px] min-h-[44px] prime-ios-touch cursor-pointer ${
              activeTab === 'LOT_SIZE' ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div
              className={`w-9 h-8 rounded-xl flex items-center justify-center transition-all ${
                activeTab === 'LOT_SIZE'
                  ? 'bg-blue-500/20 text-cyan-400 shadow-sm shadow-blue-500/20 scale-105'
                  : 'bg-transparent text-slate-400'
              }`}
            >
              <Calculator className="w-4 h-4 stroke-[2.2]" />
            </div>
            <span className="text-[10px] font-military tracking-tight mt-0.5 select-none">Lot Size</span>
            {activeTab === 'LOT_SIZE' && (
              <span className="absolute bottom-0 w-3.5 h-0.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
            )}
          </button>

          {/* 5. More (Reveals Remaining Categories) */}
          <button
            onClick={() => {
              if (onOpenAllCategories) {
                onOpenAllCategories();
              } else {
                setIsMoreOpen(true);
              }
            }}
            className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all duration-150 relative min-w-[56px] min-h-[44px] prime-ios-touch cursor-pointer ${
              isMoreOpen || isMoreTabActive ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
            title="More Categories"
          >
            <div
              className={`w-9 h-8 rounded-xl flex items-center justify-center transition-all ${
                isMoreOpen || isMoreTabActive
                  ? 'bg-blue-500/20 text-cyan-400 shadow-sm shadow-blue-500/20 scale-105'
                  : 'bg-transparent text-slate-400'
              }`}
            >
              <LayoutGrid className="w-4 h-4 stroke-[2.2]" />
            </div>
            <span className="text-[10px] font-military tracking-tight mt-0.5 select-none">More</span>
            {(isMoreOpen || isMoreTabActive) && (
              <span className="absolute bottom-0 w-3.5 h-0.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "More Categories" Bottom Sheet / Full Screen Slide-Up Drawer */}
      {isMoreOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          {/* Backdrop dismiss */}
          <div className="flex-1" onClick={() => setIsMoreOpen(false)} />

          <div className="bg-[#0B0F19] border-t border-slate-800 rounded-t-3xl max-h-[calc(85vh-env(safe-area-inset-top,0px))] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-300">
            {/* Sheet Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-12 h-1.5 bg-slate-700 rounded-full" />
            </div>

            {/* Header */}
            <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-cyan-400">
                  <LayoutGrid className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-military font-bold text-sm tracking-wider text-slate-100">
                    ALL CATEGORIES & MODULES
                  </h3>
                  <p className="text-[11px] font-mono-code text-slate-400">
                    {allCategories.length} Tactical Systems Available
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMoreOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 flex items-center justify-between gap-2"><span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Mode</span><ModeSwitch /></div>
            {/* Account — signed in as … / Log Out (always reachable on phones) */}
            {currentUser && onLogout && (
              <div className="px-5 pt-3 flex items-center gap-2" data-testid="more-account">
                <div className="flex-1 min-w-0 text-[11px] font-mono-code text-slate-400 truncate">Signed in as <b className="text-slate-100">{currentUser.username}</b></div>
                <button type="button" data-testid="mobile-logout-sheet" onClick={() => { setIsMoreOpen(false); onLogout(); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/50 bg-rose-500/10 text-rose-200 text-[12px] font-bold cursor-pointer hover:bg-rose-500/20">
                  <LogOut className="w-3.5 h-3.5" />Log Out
                </button>
              </div>
            )}

            {/* Search Input */}
            <div className="px-5 pt-3 pb-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search categories (e.g. Risk, Calendar, Psychology)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-950/90 border border-slate-800 rounded-xl text-xs font-mono-code text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Category Grid List */}
            <div className="overflow-y-auto px-5 py-3 space-y-2 pb-10">
              {filteredCategories.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isComingSoon = (item as any).comingSoon;
                return (
                  <button
                    key={item.id}
                    {...categoryIntent(item.id)} onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left cursor-pointer active:scale-98 ${
                      isActive
                        ? 'bg-blue-500/15 border-blue-500/50 shadow-md shadow-blue-500/10 text-amber-300'
                        : 'bg-slate-950/60 hover:bg-slate-950 border-slate-800/80 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-transform ${
                          isActive
                            ? 'bg-blue-500/20 text-cyan-400'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-military font-bold text-xs tracking-wider">
                            {item.label}
                          </span>
                          {isCategoryLockedInDemo(item.id, isDemo, currentUser) ? (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono-code font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">
                              <Lock className="w-2.5 h-2.5 text-amber-400" />
                              <span>LOCKED</span>
                            </span>
                          ) : isComingSoon ? (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono-code bg-blue-500/15 text-cyan-400 border border-blue-500/30">
                              <Clock className="w-2.5 h-2.5 text-cyan-400" />
                              <span>COMING SOON</span>
                            </span>
                          ) : null}
                          {(item as any).isLive && (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono-code font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>LIVE</span>
                            </span>
                          )}
                          {(item as any).highlight && !isComingSoon && !(item as any).isLive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                          )}
                        </div>
                        <p className="text-[11px] font-mono-code text-slate-400 mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-600'}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};

