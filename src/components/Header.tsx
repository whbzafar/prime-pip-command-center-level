import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BookOpen,
  BarChart3,
  Crosshair,
  Award,
  Calculator,
  FileText,
  Settings2,
  PlusCircle,
  Database,
  Download,
  Upload,
  Clock,
  ShieldAlert,
  Bell,
  Wallet,
  Brain,
  Terminal,
  Compass,
  Volume2,
  VolumeX,
  User,
  LogIn,
  LogOut,
  ShieldCheck,
  Calendar,
  PenTool,
  MessageSquare,
  BarChart2,
  PhoneCall,
  RefreshCw,
  TrendingUp,
  Cpu,
  Wind,
  Sparkles,
  Radio,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Lock,
  Layers,
  Globe,
  Palette,
  Smartphone,
  GraduationCap,
  Sun,
  Moon,
  Plus,
  Minus,
  Bookmark,
  CandlestickChart,
  PlayCircle,
  Sliders,
} from 'lucide-react';
import { BrightnessController } from './BrightnessController';
import { applyInterfaceTemplate, getTemplateById } from '../data/interfaceTemplates';
import { AccountSettings, TraderPerformanceScores, UserAccount } from '../types';
import { formatCurrency } from '../utils/currencyFormatter';
import { getAppLiveClock, getMarketSessions, getTimezoneLabel, getUserTimezone, MarketSession } from '../utils/time';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { playDisciplineAlert, getAlertSettings, toggleSoundEnabled, AlertSettings } from '../utils/audioAlerts';
import { DailyPrayerBar } from './DailyPrayerBar';
import { LiquidGlassThemeToggle } from './LiquidGlassThemeToggle';
import { EvolutionStatusBadge } from './evolution/EvolutionStatusBadge';
import { GlobalTimeSessionModal } from './GlobalTimeSessionModal';
import { GlobalSearch } from './GlobalSearch';
import CommandPalette from './CommandPalette';
import { BriefHost } from './fundamentalAnalysis/Brief';
import { openChart } from './fundamentalAnalysis/LiveBiasStrip';
import { isCategoryLockedInDemo } from '../data/categorySummaries';
import { CategoryShowcase } from './CategoryShowcase';
import { hasFullAccess, isUserAdmin } from '../utils/authClient';

export type MainNavTab =
  | 'DASHBOARD'
  | 'JOURNAL'
  | 'PERFORMANCE'
  | 'RESEARCH'
  | 'SIGNALS'
  | 'RISK'
  | 'LOT_SIZE'
  | 'DAILY_DEV'
  | 'COMPOUNDING'
  | 'REPORTS'
  | 'PSYCHOLOGY'
  | 'CALMING_TOOLS'
  | 'MOTIVATION'
  | 'FUNDAMENTAL_CALENDAR'
  | 'FUNDAMENTAL_INDICATORS'
  | 'FREEHAND_WORKSPACE'
  | 'PRE_TRADE_PLAN'
  | 'SBT_MODELS'
  | 'PRIME_AGENT'
  | 'PRIME_TUTOR'
  | 'CALLS'
  | 'BOOK_SESSION'
  | 'ACCOUNTS'
  | 'SETTINGS'
  | 'ADMIN'
  | 'EVOLUTION'
  | 'PRO_LEARNING'
  | 'PRO_TRADING'
  | 'BACKTEST_REPLAY'
  | 'BACKTESTING'
  | 'CHART_ANALYSIS'
  | 'META5_PREMIUM';

interface HeaderProps {
  activeTab: MainNavTab;
  setActiveTab?: (tab: MainNavTab) => void;
  onSelectTab?: (tab: MainNavTab) => void;
  account?: AccountSettings;
  scores?: TraderPerformanceScores;
  tradesToday?: number;
  maxDailyTrades?: number;
  overallScore?: number;
  lastSavedTime?: string;
  isDemoMode?: boolean;
  onOpenNewTrade: () => void;
  onResetData?: () => void;
  onExportData?: () => void;
  onImportData?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenAccountManager?: () => void;
  onOpenCreateAccount?: () => void;
  onOpenBackupModal?: () => void;
  currentUser?: UserAccount | null;
  onOpenLogin?: () => void;
  onLogout?: () => void;
  onOpenSubscription?: () => void;
  onOpenAdmin?: () => void;
  onOpenProfile?: () => void;
  onOpenTraderProfile?: () => void;
  onOpenEvolution?: () => void;
  onOpenNotifications?: () => void;
  onOpenAppearance?: () => void;
  onOpenAllCategories?: () => void;
}

interface NavItem {
  id: MainNavTab;
  label: string;
  icon: any;
  highlight?: boolean;
}

/** The only part of the header that changes every second. */
const LiveClockText: React.FC<{ fallback?: string }> = ({ fallback = '' }) => {
  const [t, setT] = React.useState<string>(() => { try { return getAppLiveClock(new Date()).full; } catch { return ''; } });
  React.useEffect(() => {
    const tick = () => { try { setT(getAppLiveClock(new Date()).full); } catch { /* ignore */ } };
    const id = setInterval(tick, 1000);
    window.addEventListener('primepipfx_timezone_changed', tick);
    return () => { clearInterval(id); window.removeEventListener('primepipfx_timezone_changed', tick); };
  }, []);
  return <>{t || fallback}</>;
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onSelectTab,
  account,
  scores,
  tradesToday = 1,
  maxDailyTrades = 2,
  overallScore,
  lastSavedTime,
  isDemoMode = false,
  onOpenNewTrade,
  onResetData,
  onExportData,
  onImportData,
  onOpenAccountManager,
  onOpenCreateAccount,
  onOpenBackupModal,
  currentUser,
  onOpenLogin,
  onLogout,
  onOpenSubscription,
  onOpenAdmin,
  onOpenProfile,
  onOpenTraderProfile,
  onOpenEvolution,
  onOpenNotifications,
  onOpenAppearance,
  onOpenAllCategories,
}) => {
  const switchTab = onSelectTab || setActiveTab || (() => {});
  const displayScore = overallScore ?? scores?.overallTradingScore ?? 76;
  const isSubscriber = hasFullAccess(currentUser);
  const isPsychLocked = !isSubscriber;
  // Vertical category menu (default) or the old horizontal tab strip — remembered per device.
  const [navMode, setNavModeState] = useState<'menu' | 'tabs'>(() => { try { return localStorage.getItem('ppfx_nav_mode') === 'tabs' ? 'tabs' : 'menu'; } catch { return 'menu'; } });
  const setNavMode = (m: 'menu' | 'tabs') => { setNavModeState(m); try { localStorage.setItem('ppfx_nav_mode', m); } catch { /* storage blocked */ } };
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const [menuPos, setMenuPos] = useState<{ left: number; top: number }>({ left: 8, top: 96 });
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => { const t = e.target as Node; const a = document.getElementById('ppfx-nav-menu'); const b = document.getElementById('ppfx-nav-menu-panel'); if (a && !a.contains(t) && !(b && b.contains(t))) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('touchstart', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);
  const [isTimeModalOpen, setIsTimeModalOpen] = React.useState<boolean>(false);
  // Phones: the status / tool rows fold behind one "Tools" button so the page content is visible first.
  const [toolsOpen, setToolsOpen] = React.useState<boolean>(false);
  const [activeSessionSummary, setActiveSessionSummary] = React.useState<string>('');
  const [isPeakLiquidity, setIsPeakLiquidity] = React.useState<boolean>(false);
  const [marketSessions, setMarketSessions] = React.useState<MarketSession[]>([]);
  const [soundTested, setSoundTested] = React.useState<boolean>(false);
  const [alertSettings, setAlertSettings] = React.useState<AlertSettings>(() => getAlertSettings());
  const [currentThemeId, setCurrentThemeId] = React.useState<string>(() => {
    try {
      return localStorage.getItem('primepipfx_theme') || 'midnight';
    } catch {
      return 'midnight';
    }
  });
  const [currentBrightness, setCurrentBrightness] = React.useState<number>(() => {
    try {
      const b = localStorage.getItem('primepipfx_brightness');
      const num = b ? parseInt(b, 10) : 104;
      return !isNaN(num) && num >= 60 && num <= 160 ? num : 104;
    } catch {
      return 104;
    }
  });
  const [showBrightnessPopover, setShowBrightnessPopover] = React.useState<boolean>(false);
  const brightnessRef = React.useRef<HTMLDivElement>(null);

  const isCurrentBright = React.useMemo(() => {
    const tpl = getTemplateById(currentThemeId);
    return Boolean(tpl?.isBright);
  }, [currentThemeId]);

  // Sync theme changes if modified by AppearanceControls or other components
  React.useEffect(() => {
    const observer = new MutationObserver(() => {
      const activeTheme = document.documentElement.dataset.theme || 'midnight';
      setCurrentThemeId(activeTheme);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // Listen for brightness or theme changes
  React.useEffect(() => {
    const handleBrightnessEvt = (e: Event) => {
      const ce = e as CustomEvent<{ brightness?: number; themeId?: string }>;
      if (ce.detail && typeof ce.detail.brightness === 'number') {
        setCurrentBrightness(ce.detail.brightness);
      }
      if (ce.detail?.themeId) {
        setCurrentThemeId(ce.detail.themeId);
      }
    };
    window.addEventListener('primepipfx_brightness_changed', handleBrightnessEvt);
    return () => window.removeEventListener('primepipfx_brightness_changed', handleBrightnessEvt);
  }, []);

  // Close brightness popover when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (brightnessRef.current && !brightnessRef.current.contains(e.target as Node)) {
        setShowBrightnessPopover(false);
      }
    };
    if (showBrightnessPopover) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showBrightnessPopover]);

  const handleToggleDaylightNight = () => {
    const nextTheme = isCurrentBright ? 'linear-obsidian' : 'nordic-glacier-pro';
    applyInterfaceTemplate(nextTheme, currentBrightness);
    setCurrentThemeId(nextTheme);
  };

  React.useEffect(() => {
    const handleSettingsChanged = (e: Event) => {
      const customEvent = e as CustomEvent<AlertSettings>;
      if (customEvent.detail) {
        setAlertSettings(customEvent.detail);
      } else {
        setAlertSettings(getAlertSettings());
      }
    };
    window.addEventListener('primepipfx_alert_settings_changed', handleSettingsChanged);
    return () => {
      window.removeEventListener('primepipfx_alert_settings_changed', handleSettingsChanged);
    };
  }, []);

  React.useEffect(() => {
    const update = () => {
      const now = new Date();
      const sessionData = getMarketSessions(now);
      setActiveSessionSummary(sessionData.activeSessionSummary);
      setIsPeakLiquidity(sessionData.isPeakLiquidityActive);
      // Same content → keep the old array, so the header does not rebuild every second for nothing.
      setMarketSessions((prev: any) => { try { return JSON.stringify(prev) === JSON.stringify(sessionData.sessions) ? prev : sessionData.sessions; } catch { return sessionData.sessions; } });
    };
    update();
    const interval = setInterval(update, 15_000); // the seconds clock ticks inside <LiveClockText> only

    const handleTzChange = () => update();
    window.addEventListener('primepipfx_timezone_changed', handleTzChange);

    const handleOpenTimeModal = () => setIsTimeModalOpen(true);
    window.addEventListener('primepipfx_open_time_modal', handleOpenTimeModal);

    return () => {
      clearInterval(interval);
      window.removeEventListener('primepipfx_timezone_changed', handleTzChange);
      window.removeEventListener('primepipfx_open_time_modal', handleOpenTimeModal);
    };
  }, []);

  const navScrollRef = React.useRef<HTMLDivElement>(null);
  const isDraggingRef = React.useRef<boolean>(false);
  const startXRef = React.useRef<number>(0);
  const scrollLeftRef = React.useRef<number>(0);
  const dragDistanceRef = React.useRef<number>(0);

  // Wheel horizontal scrolling (convert vertical scroll wheel to horizontal scroll)
  const handleNavWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (navScrollRef.current && e.deltaY !== 0 && e.deltaX === 0) {
      navScrollRef.current.scrollLeft += e.deltaY;
    }
  };

  // Mouse drag support for desktop & laptop
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!navScrollRef.current) return;
    isDraggingRef.current = true;
    dragDistanceRef.current = 0;
    startXRef.current = e.pageX - navScrollRef.current.offsetLeft;
    scrollLeftRef.current = navScrollRef.current.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !navScrollRef.current) return;
    const x = e.pageX - navScrollRef.current.offsetLeft;
    const walk = x - startXRef.current;
    dragDistanceRef.current = Math.abs(walk);
    navScrollRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  

  const checkScrollState = () => {
    if (navScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = navScrollRef.current;
      setCanScrollLeft(scrollLeft > 6);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
      const max = scrollWidth - clientWidth;
      setScrollProgress(max > 0 ? (scrollLeft / max) * 100 : 0);
    }
  };

  useEffect(() => {
    checkScrollState();
    const t1 = setTimeout(checkScrollState, 80);
    const t2 = setTimeout(checkScrollState, 400);
    const el = navScrollRef.current;
    if (el) {
      el.addEventListener('scroll', checkScrollState, { passive: true });
      window.addEventListener('resize', checkScrollState);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        el.removeEventListener('scroll', checkScrollState);
        window.removeEventListener('resize', checkScrollState);
      };
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const handleScrollLeft = () => {
    if (navScrollRef.current) {
      navScrollRef.current.scrollBy({ left: -360, behavior: 'smooth' });
      setTimeout(checkScrollState, 150);
      setTimeout(checkScrollState, 380);
    }
  };

  const handleScrollRight = () => {
    if (navScrollRef.current) {
      navScrollRef.current.scrollBy({ left: 360, behavior: 'smooth' });
      setTimeout(checkScrollState, 150);
      setTimeout(checkScrollState, 380);
    }
  };

  // Auto-scroll active item into view
  React.useEffect(() => {
    if (navScrollRef.current) {
      const activeEl = navScrollRef.current.querySelector<HTMLElement>('[data-active-nav="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      checkScrollState();
    }
  }, [activeTab]);

  const handleTestSound = () => {
    if (!alertSettings.soundEnabled) {
      // Toggle sound on
      const newEnabled = toggleSoundEnabled();
      setAlertSettings(getAlertSettings());
      if (newEnabled) {
        playDisciplineAlert('CHIME');
      }
    } else {
      playDisciplineAlert('CHIME');
      setSoundTested(true);
      setTimeout(() => setSoundTested(false), 2000);
    }
  };

  const isLimitReached = tradesToday >= maxDailyTrades;
  const isOneTradeRemaining = tradesToday === 1 && maxDailyTrades === 2;

  // Complete List of All 20 Navigation Categories in STRICT Order (01-20)
  const allNavCategories = [
    { id: 'DASHBOARD' as MainNavTab, label: '01. DASHBOARD', icon: Activity },
    { id: 'JOURNAL' as MainNavTab, label: '02. TRADE JOURNAL', icon: BookOpen },
    { id: 'SBT_MODELS' as MainNavTab, label: '03. SBT MODELS', icon: Layers, highlight: true },
    { id: 'LOT_SIZE' as MainNavTab, label: '04. LOT SIZE CALCULATOR', icon: Calculator },
    { id: 'RISK' as MainNavTab, label: '05. RISK MANAGEMENT', icon: Crosshair },
    { id: 'PRE_TRADE_PLAN' as MainNavTab, label: '06. PRE-TRADE PLAN', icon: ShieldAlert, highlight: true },
    { id: 'FUNDAMENTAL_CALENDAR' as MainNavTab, label: '07. LIVE NEWS CALENDAR', icon: Calendar, highlight: true },
    { id: 'FUNDAMENTAL_INDICATORS' as MainNavTab, label: '08. FUNDAMENTAL INDICATORS', icon: Globe, highlight: true },
    { id: 'SIGNALS' as MainNavTab, label: '09. PREMIUM SIGNALS', icon: Radio, highlight: true, comingSoon: false, locked: false, isLive: true },
    { id: 'PRO_TRADING' as MainNavTab, label: '10. PREMIUM TRADINGVIEW', icon: CandlestickChart, highlight: true },
    { id: 'BACKTESTING' as MainNavTab, label: '11. BACKTESTING', icon: PlayCircle, highlight: true },
    { id: 'CHART_ANALYSIS' as MainNavTab, label: '12. UNLIMITED CHART ANALYSIS', icon: Activity, highlight: true },
    { id: 'META5_PREMIUM' as MainNavTab, label: '13. MT5', icon: Smartphone, highlight: false, locked: true, comingSoon: false },
    { id: 'COMPOUNDING' as MainNavTab, label: '14. COMPOUNDING TOOLS', icon: Calculator },
    { id: 'PERFORMANCE' as MainNavTab, label: '15. PERFORMANCE REPORT', icon: BarChart3 },
    { id: 'DAILY_DEV' as MainNavTab, label: '16. DAILY DEVELOPMENT', icon: Award },
    { id: 'PSYCHOLOGY' as MainNavTab, label: '17. PSYCHOLOGICAL CENTER', icon: Brain, highlight: true },
    { id: 'CALMING_TOOLS' as MainNavTab, label: '18. TRADING TOOL SUITE', icon: Wind, highlight: true },
    { id: 'MOTIVATION' as MainNavTab, label: '18b. MOTIVATION', icon: Sparkles, highlight: true },
    { id: 'RESEARCH' as MainNavTab, label: '19. ACADEMIC RESEARCH', icon: Compass, highlight: true },
    { id: 'FREEHAND_WORKSPACE' as MainNavTab, label: '20. FREEHAND CANVAS', icon: PenTool },
    { id: 'PRO_LEARNING' as MainNavTab, label: '23. PRO TRADING LEARNING', icon: GraduationCap, highlight: true, comingSoon: false, locked: false },
    { id: 'PRIME_TUTOR' as MainNavTab, label: '23b. PRIME TUTOR (ASK WAHAB AI)', icon: GraduationCap, highlight: true },
    { id: 'CALLS' as MainNavTab, label: '24. CALLS & CONTACTS', icon: PhoneCall, highlight: true },
    { id: 'BOOK_SESSION' as MainNavTab, label: '25. BOOK A SESSION', icon: MessageSquare, highlight: true },
    { id: 'SETTINGS' as MainNavTab, label: '26. DATA EXPORT & BACKUP', icon: Settings2 },
    ...((currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER') ? [{ id: 'PRIME_AGENT' as MainNavTab, label: '28. PRIME AGENT (BETA)', icon: Brain, highlight: true }] : []),
    { id: 'ADMIN' as MainNavTab, label: '27. ADMIN PANEL (OWNER)', icon: ShieldCheck, highlight: currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER' },
  ];

  const handleNavClick = (id: MainNavTab) => {
    if (id === 'ACCOUNTS') {
      if (onOpenAccountManager) {
        onOpenAccountManager();
      } else {
        switchTab(id);
      }
    } else if (id === 'SETTINGS') {
      if (onOpenBackupModal) {
        onOpenBackupModal();
      } else {
        switchTab(id);
      }
    } else {
      switchTab(id);
    }
  };

  return (
    <header className="contents">
      {/* Slim Top Bar: Active Category & Notification Bell */}
      <div className="w-full h-9 sm:h-10 shrink-0 relative px-2.5 sm:px-4 bg-[#080C14]/95 backdrop-blur border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono-code text-slate-300 z-10 select-none">
        {/* Left: Active Category / Section */}
        <button
          type="button"
          onClick={() => {
            if (onOpenAllCategories) onOpenAllCategories();
          }}
          className="flex items-center gap-1.5 sm:gap-2 min-w-0 hover:opacity-85 transition cursor-pointer text-left group"
          title="Click to explore terminal categories & modules"
        >
          <div className="w-5 h-5 rounded bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-cyan-400 shrink-0 group-hover:border-cyan-400/50">
            {React.createElement(
              allNavCategories.find((c) => c.id === activeTab)?.icon || Activity,
              { className: 'w-3 h-3' }
            )}
          </div>
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-military font-bold text-slate-100 tracking-wider truncate text-[10px] sm:text-xs group-hover:text-cyan-300 transition">
              {allNavCategories.find((c) => c.id === activeTab)?.label || 'COMMAND CENTER'}
            </span>
            <span className="text-[8px] uppercase px-1 py-0.2 rounded bg-slate-800/80 text-cyan-400/90 font-mono-code hidden sm:inline">
              EXPLORE ALL
            </span>
          </div>
        </button>

        {/* Right: Quick Actions & Notification Bell */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Tactical Notification Bell */}
          <button
            type="button"
            onClick={handleTestSound}
            id="persistent-notification-bell-btn"
            title={
              alertSettings.soundEnabled
                ? 'Notifications & Audio Alerts: ACTIVE (Click to test chime)'
                : 'Notifications & Audio Alerts: MUTED (Click to activate)'
            }
            className="relative p-1 rounded-md bg-slate-950/90 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/40 text-slate-300 hover:text-cyan-400 transition cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span
              className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                alertSettings.soundEnabled ? 'bg-cyan-400 animate-pulse' : 'bg-rose-500'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Main Header Block (Status, Prayer Bar, Logo, Sessions, & Category Bar) */}
      <div className="w-full bg-[#0B0F19] relative z-10">
        {/* Daily Astronomical Islamic Prayer Tracker Bar */}
        <div className="flex items-center gap-1 border-b border-slate-800/80 bg-[#050811] pr-2 sm:pr-3">
          <div className="min-w-0 flex-1">
            <DailyPrayerBar />
          </div>
          {onOpenAppearance && (
            <button
              type="button"
              onClick={onOpenAppearance}
              aria-label="Open themes and appearance"
              title="Choose a terminal theme"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1.5 text-[10px] font-bold text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/20"
            >
              <Palette className="h-3.5 w-3.5" />
              <span>THEMES</span>
            </button>
          )}
        </div>

      {/* Phones: one compact row instead of three rows of status pills and tools */}
      <div className="px-2.5 sm:px-4 py-1 border-b border-slate-800/60 bg-[#020617] flex items-center gap-2 text-[10px] font-mono-code text-slate-400">
        <span className="truncate min-w-0"><LiveClockText /></span>
        <button type="button" onClick={() => setToolsOpen((v) => !v)} aria-expanded={toolsOpen} data-testid="header-tools-toggle"
          className="ml-auto shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-200 text-[10.5px] font-bold cursor-pointer">
          {toolsOpen ? 'Hide tools ▲' : 'Tools ▼'}
        </button>
      </div>

      {/* Always-visible rotating category strip (all devices, subscribed or not) */}
      <CategoryShowcase
        items={allNavCategories
          .filter((c) => c.id !== 'ADMIN' || isUserAdmin(currentUser))
          .map((c) => ({ id: c.id, name: c.label.replace(/^\d+\.\s*/, '').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\bSbt\b/, 'SBT').replace(/\bTradingview\b/, 'TradingView').replace(/\bMeta 5\b/, 'Meta 5'), icon: c.icon as any, locked: isCategoryLockedInDemo(c.id, isDemoMode, currentUser) }))}
        onSelect={(id) => switchTab(id as MainNavTab)}
        onOpenAll={onOpenAllCategories}
      />

      {/* Top Tactical Status Bar */}
      <div className={`${toolsOpen ? 'flex' : 'hidden'} px-2.5 sm:px-4 py-1 border-b border-slate-800/60 bg-[#020617] flex-wrap items-center justify-between gap-y-1 gap-x-1.5 text-[10px] font-mono-code text-slate-400`}>
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 flex-wrap">
          {/* Offline/Online Status */}
          <OfflineIndicator />

          {/* Autonomous Evolution Engine Status Badge */}
          <EvolutionStatusBadge onOpenEvolution={onOpenEvolution} />

          {/* Demo Mode Badge with Direct Freehand Canvas Access */}
          {isDemoMode && (
            <button
              type="button"
              onClick={() => onSelectTab('FREEHAND_WORKSPACE')}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/20 hover:bg-blue-500/30 text-amber-300 border border-blue-500/40 hover:border-amber-400 font-bold text-[9px] tracking-wide animate-pulse cursor-pointer transition shadow-xs"
              title="Demo Option: Click to open Freehand Canvas"
            >
              <span>● DEMO</span>
              <span className="text-[8px] text-cyan-300 font-mono-code flex items-center gap-0.5 border-l border-amber-500/30 pl-1 hidden sm:inline-flex">
                <PenTool className="w-2.5 h-2.5 text-cyan-400" /> CANVAS
              </span>
            </button>
          )}

          <span className="text-slate-700 hidden sm:inline">|</span>

          {/* Dynamic Trade Limit Protocol Status */}
          {isLimitReached ? (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/40 font-bold animate-pulse text-[10px]">
              <ShieldAlert className="w-3 h-3" />
              <span>STOP TRADING ({tradesToday}/{maxDailyTrades})</span>
            </div>
          ) : isOneTradeRemaining ? (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/15 text-cyan-400 border border-blue-500/30 font-bold text-[10px]">
              <ShieldAlert className="w-3 h-3" />
              <span className="hidden sm:inline">TRADE 1 OF {maxDailyTrades} • 1 REMAINING</span>
              <span className="sm:hidden">1 LEFT</span>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-1 text-emerald-400 text-[10px]">
              <ShieldAlert className="w-3 h-3" />
              <span>DISCIPLINE READY ({tradesToday}/{maxDailyTrades})</span>
            </div>
          )}

          <span className="text-slate-700 hidden md:inline">|</span>

          {/* Global Time & Market Session Tactical Chip */}
          <button
            type="button"
            onClick={() => setIsTimeModalOpen(true)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-950/90 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/50 text-slate-200 transition cursor-pointer group text-[10px] max-w-full min-w-0 overflow-hidden"
            title="Click to change timezone, switch 12h/24h format, and view global market sessions"
          >
            <Clock className="w-3 h-3 text-sky-400 group-hover:rotate-12 transition-transform shrink-0" />
            <span className="font-bold truncate min-w-0"><LiveClockText fallback="WORLD CLOCK" /></span>
            {activeSessionSummary && (
              <span
                  className={`hidden min-[460px]:inline-block max-w-[42vw] truncate px-1 py-0.2 rounded text-[9px] font-bold tracking-tight ${
                  isPeakLiquidity
                    ? 'bg-blue-500/20 text-amber-300 border border-blue-500/40 animate-pulse'
                    : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {activeSessionSummary}
              </span>
            )}
          </button>

          {/* Last Saved Indicator */}
          {lastSavedTime && (
            <>
              <span className="text-slate-700 hidden lg:inline">|</span>
              <div className="hidden lg:flex items-center gap-1 text-slate-400 text-[10px]">
                <span className="text-emerald-400">●</span>
                <span>SAVED: {lastSavedTime}</span>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 max-w-full">
          {/* Discipline Audio Alert Status & Tester */}
          <button
            id="header-sound-status-btn"
            type="button"
            onClick={handleTestSound}
            title={
              alertSettings.soundEnabled
                ? `Tactical Audio Alerts: ACTIVE (${Math.round(alertSettings.volume * 100)}% volume). Click to test chime.`
                : 'Tactical Audio Alerts: MUTED. Click to enable sound.'
            }
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-code transition border cursor-pointer ${
              alertSettings.soundEnabled
                ? 'bg-slate-950/90 hover:bg-slate-800 text-slate-300 hover:text-cyan-400 border-slate-800'
                : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
            }`}
          >
            {alertSettings.soundEnabled ? (
              <>
                <Volume2 className={`w-3 h-3 ${soundTested ? 'text-cyan-400 animate-pulse' : 'text-emerald-400'}`} />
                <span className="hidden sm:inline">{soundTested ? 'OK' : 'SOUND'}</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3 h-3 text-rose-400" />
                <span className="hidden sm:inline">MUTED</span>
              </>
            )}
          </button>

          {/* PWA Install Button */}
          <PWAInstallButton />

          <div className="flex items-center gap-1 bg-slate-950/90 px-1.5 py-0.5 rounded border border-slate-800 text-slate-300 text-[10px]">
            <span className="text-slate-400 font-normal hidden sm:inline">SCORE:</span>
            <span
              className={`font-bold ${
                displayScore >= 80
                  ? 'text-emerald-400'
                  : displayScore >= 60
                  ? 'text-cyan-400'
                  : 'text-rose-400'
              }`}
            >
              {displayScore}
            </span>
          </div>

          {currentUser && onOpenNotifications && (
            <button
              onClick={onOpenNotifications}
              className="flex items-center gap-1 p-0.5 rounded text-slate-400 hover:text-cyan-400 transition cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
          )}

          {onOpenBackupModal && (
            <button
              id="header-backup-data-btn"
              onClick={onOpenBackupModal}
              title="Backup & Restore Journal Data"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/90 hover:bg-slate-800 text-slate-300 hover:text-cyan-400 border border-slate-800 text-[10px] font-mono-code transition cursor-pointer"
            >
              <Database className="w-3 h-3 text-cyan-400" />
              <span className="hidden sm:inline">BACKUP</span>
            </button>
          )}

          {/* Liquid Glass UI Kit Flagship Suite: Quick Generate & Restore */}
          <LiquidGlassThemeToggle variant="header" onOpenAppearance={onOpenAppearance} />

          {/* Quick Brightness & Luminance Intensity Controller Pill & Popover */}
          <div ref={brightnessRef} className="relative">
            <div className="flex items-center gap-0.5 bg-slate-950/90 border border-slate-800 rounded-md p-0.5 shadow-xs">
              {/* Quick Step Down (-) */}
              <button
                id="header-brightness-decrease-btn"
                type="button"
                onClick={() => {
                  const nextB = Math.max(60, currentBrightness - 5);
                  setCurrentBrightness(nextB);
                  applyInterfaceTemplate(currentThemeId, nextB);
                }}
                title="Decrease Brightness (-5%)"
                className="p-1 hover:bg-slate-850 text-slate-400 hover:text-cyan-300 rounded cursor-pointer transition active:scale-90"
              >
                <Minus className="w-2.5 h-2.5" />
              </button>

              {/* Main Brightness Button (Reveals Level & Intensity Controls) */}
              <button
                id="header-quick-brightness-btn"
                type="button"
                onClick={() => setShowBrightnessPopover((prev) => !prev)}
                title="Click to reveal Brightness & Luminance Intensity Controls (+/-)"
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-code font-bold transition cursor-pointer select-none ${
                  showBrightnessPopover
                    ? 'bg-amber-400/25 text-amber-300 border border-amber-400/50 shadow-xs'
                    : isCurrentBright
                    ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30 hover:bg-amber-400/25'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-300'
                }`}
              >
                {isCurrentBright ? (
                  <Sun className="w-3 h-3 text-amber-400 animate-pulse" />
                ) : (
                  <Moon className="w-3 h-3 text-cyan-400" />
                )}
                <span>{currentBrightness}%</span>
              </button>

              {/* Quick Step Up (+) */}
              <button
                id="header-brightness-increase-btn"
                type="button"
                onClick={() => {
                  const nextB = Math.min(160, currentBrightness + 5);
                  setCurrentBrightness(nextB);
                  applyInterfaceTemplate(currentThemeId, nextB);
                }}
                title="Increase Brightness (+5%)"
                className="p-1 hover:bg-slate-850 text-slate-400 hover:text-amber-300 rounded cursor-pointer transition active:scale-90"
              >
                <Plus className="w-2.5 h-2.5" />
              </button>

              {onOpenAppearance && (
                <button
                  id="header-theme-studio-btn"
                  type="button"
                  onClick={onOpenAppearance}
                  title="Open Theme & Google Palette Studio"
                  aria-label="Open appearance controls"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-slate-300 hover:text-cyan-300 hover:bg-slate-900 transition cursor-pointer border-l border-slate-800/80 ml-0.5 pl-1.5"
                >
                  <div
                    className="w-2 h-2 rounded-full shadow-xs"
                    style={{ backgroundColor: 'var(--accent, #00f0ff)' }}
                  />
                  <Palette className="h-3 w-3 text-cyan-400" />
                  <span className="hidden md:inline font-mono-code font-semibold">THEMES</span>
                </button>
              )}
            </div>

            {/* Revealed Floating Brightness & Intensity Controls Popover */}
            {showBrightnessPopover && (
              <div className="absolute top-full right-0 mt-2 z-[200]">
                <BrightnessController
                  variant="popover"
                  currentBrightness={currentBrightness}
                  onBrightnessChange={(b) => setCurrentBrightness(b)}
                  currentThemeId={currentThemeId}
                  onThemeChange={(newTheme) => setCurrentThemeId(newTheme)}
                  onClose={() => setShowBrightnessPopover(false)}
                />
              </div>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1">
            {onExportData && (
              <button
                id="export-journal-btn"
                onClick={onExportData}
                title="Export Journal (JSON)"
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
            )}
            {onImportData && (
              <label
                title="Import Journal (JSON)"
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <input
                  type="file"
                  accept=".json"
                  onChange={onImportData}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Main Branding & Navigation Row */}
      <div className="px-2.5 sm:px-4 lg:px-6 py-1 sm:py-1.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        {/* Brand */}
        <button 
          onClick={() => {
            if (onSelectTab) onSelectTab('DASHBOARD');
            else if (setActiveTab) setActiveTab('DASHBOARD');
          }}
          className="flex items-center gap-2 text-left group cursor-pointer transition-all duration-300 hover:opacity-90"
          title="Return to Dashboard"
        >
          <div className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 shrink-0 group-hover:animate-prime-logo-pulse drop-shadow-[0_0_8px_rgba(14,165,233,0.5)]">
            <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
              {/* Ascending Chart Bars */}
              <rect x="10" y="55" width="15" height="35" rx="1.5" fill="url(#barGrad)"/>
              <rect x="30" y="40" width="15" height="50" rx="1.5" fill="url(#barGrad)"/>
              <rect x="50" y="25" width="15" height="65" rx="1.5" fill="url(#barGrad)"/>
              <rect x="70" y="10" width="15" height="80" rx="1.5" fill="url(#barGrad)"/>
              
              {/* Sweeping Arrow */}
              <path d="M 2 55 Q 40 45 68 15 L 65 2 L 98 2 L 98 35 L 85 32 Q 50 65 5 65 Z" fill="#38bdf8"/>
              
              <defs>
                <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#0ea5e9"/>
                  <stop offset="1" stopColor="#0369a1"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="group-hover:animate-prime-logo-pulse transition-opacity duration-700">
            <div className="flex items-center gap-1.5">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-100 transition-colors leading-none" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
                PrimePips<span className="text-sky-400">FX</span>
              </h1>
              <span className="text-[7px] sm:text-[8px] uppercase tracking-wider font-mono-code px-1 py-0.2 rounded bg-blue-500/10 text-cyan-400 border border-blue-500/30 font-bold group-hover:bg-blue-500/20">
                COMMAND
              </span>
            </div>
            <p className="text-[9px] text-slate-400 tracking-wide font-sans group-hover:text-slate-300 transition-colors hidden sm:block mt-0.5">
              Tactical Journal • Psychology Intelligence • Risk Defense
            </p>
          </div>
        </button>

        {/* Account Quick Badge & Switcher Trigger */}
        {account && (
          <div className="hidden lg:flex items-center gap-1.5">
            <button
              onClick={onOpenAccountManager}
              title="Manage or Switch Accounts"
              className="flex items-center gap-2 bg-slate-950/80 hover:bg-slate-800/90 border border-slate-800 hover:border-blue-500/50 px-2.5 py-1 rounded-md transition text-left cursor-pointer group"
            >
              <div className="w-6 h-6 rounded bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition">
                <Wallet className="w-3 h-3" />
              </div>
              <div>
                <div className="text-[9px] uppercase font-mono-code text-slate-400 flex items-center gap-1">
                  <span>{account.accountName}</span>
                  {account.isCentAccount || account.accountType === 'CENT_ACCOUNT' || account.currency === 'USC' || account.currency === 'Cent' ? (
                    <span className="text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1 rounded text-[8px] font-bold">
                      🪙 CENT ACCOUNT (¢)
                    </span>
                  ) : account.accountCategory === 'FUNDED' || account.fundedConfig?.enabled ? (
                    <span className="text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1 rounded text-[8px] font-bold">
                      PROP: {account.fundedConfig?.firmName || 'FUNDED'}
                    </span>
                  ) : (
                    <span className="text-cyan-400/80 text-[8px] font-bold">[{account.accountType.replace(/_/g, ' ')}]</span>
                  )}
                </div>
                <div className="text-xs font-bold font-mono-code text-slate-100 flex items-center gap-1.5">
                  <span>
                    {formatCurrency(account.currentBalance, account.currency)}
                  </span>
                  <span className="text-[9px] text-cyan-400 font-semibold bg-blue-500/10 border border-blue-500/20 px-1 rounded">
                    SWITCH ▾
                  </span>
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Global discovery and account actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
          <GlobalSearch onNavigate={switchTab} />
          <button type="button" data-testid="open-palette" title="Command palette (Ctrl/⌘+K) · voice & live briefing"
            onClick={() => window.dispatchEvent(new Event('ppfx-open-palette'))}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2 py-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/20">
            <span>⌘K</span><span className="hidden sm:inline">Command</span>
          </button>
          <BriefHost />
          <CommandPalette categories={allNavCategories.map((c) => ({ id: c.id, label: c.label }))} onNavigate={switchTab}
            onOpenSymbol={(sym) => { switchTab('PRO_TRADING' as MainNavTab); setTimeout(() => openChart(sym), 250); }} />
          {currentUser ? (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                onClick={onOpenProfile}
                title="Edit Your Profile & Status"
                className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/40 text-slate-300 text-[11px] font-mono-code transition cursor-pointer group"
              >
                <div className="relative">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="w-5 h-5 rounded-full object-cover border border-blue-500/50"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-cyan-400">
                      <User className="w-3 h-3" />
                    </div>
                  )}
                  {/* Online status indicator dot */}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-slate-900 ${
                      currentUser.onlineStatus === 'AWAY'
                        ? 'bg-cyan-400'
                        : currentUser.onlineStatus === 'OFFLINE'
                        ? 'bg-slate-500'
                        : 'bg-emerald-400'
                    }`}
                    title={`Status: ${currentUser.onlineStatus || 'ONLINE'}`}
                  />
                </div>

                <div className="text-left hidden sm:block">
                  <div className="text-[10px] font-bold text-slate-200 group-hover:text-amber-300 transition flex items-center gap-1 leading-tight">
                    <span>{currentUser.name || currentUser.username}</span>
                    {currentUser.role === 'ADMIN' || currentUser.role === 'DEVELOPER' || currentUser.isDeveloper ? (
                      <ShieldCheck className="w-2.5 h-2.5 text-cyan-400 inline" />
                    ) : null}
                  </div>
                  <span className="text-[8px] text-slate-500 block leading-none">
                    @{currentUser.username}
                  </span>
                </div>
              </button>

              {/* FUNDAMENTALS — one click to the live Fundamental Analysis engine */}
              <button
                id="header-fundamentals-btn"
                type="button"
                onClick={() => switchTab('FUNDAMENTAL_INDICATORS')}
                title="Fundamentals — live bullish/bearish scores, long-term rankings, COT and sentiment"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border font-military font-bold text-[11.5px] tracking-wider transition-all duration-200 cursor-pointer ${
                  activeTab === 'FUNDAMENTAL_INDICATORS'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 border-emerald-300'
                    : 'bg-gradient-to-r from-emerald-500/25 via-teal-500/20 to-cyan-500/25 hover:from-emerald-500/40 hover:to-cyan-500/40 text-emerald-100 border-emerald-400/70 shadow-[0_0_18px_-4px_rgba(16,185,129,0.75)] hover:shadow-[0_0_24px_-2px_rgba(16,185,129,0.9)]'
                }`}
              >
                <span className="relative flex w-2 h-2"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" /><span className="relative inline-flex rounded-full w-2 h-2 bg-emerald-400" /></span>
                <Globe className="w-3.5 h-3.5 stroke-[2.2]" />
                <span className="whitespace-nowrap">Fundamentals</span>
                <span className="hidden sm:inline text-[8px] px-1 py-[1px] rounded bg-emerald-400 text-slate-950 font-bold tracking-wider">LIVE</span>
              </button>

              {/* LIVE NEWS CALENDAR — one click to the economic calendar */}
              <button
                id="header-news-calendar-btn"
                type="button"
                onClick={() => switchTab('FUNDAMENTAL_CALENDAR')}
                title="Live News Calendar — today's economic releases, impact and forecasts"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border font-military font-bold text-[11.5px] tracking-wider transition-all duration-200 cursor-pointer ${
                  activeTab === 'FUNDAMENTAL_CALENDAR'
                    ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 border-amber-200'
                    : 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/35 hover:to-orange-500/35 text-amber-100 border-amber-400/60'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 stroke-[2.2]" />
                <span className="whitespace-nowrap hidden sm:inline">Live News Calendar</span>
                <span className="whitespace-nowrap sm:hidden">News</span>
              </button>

              {onLogout && (
                <button
                  onClick={onLogout}
                  title={`Logout (${currentUser.username})`}
                  className="p-1 rounded-md bg-slate-950 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-500/30 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              {onOpenLogin && (
                <button
                  onClick={onOpenLogin}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-military font-bold tracking-wider transition shadow-md shadow-blue-500/20 cursor-pointer"
                >
                  <LogIn className="w-3 h-3" />
                  <span>LOGIN</span>
                </button>
              )}

              {/* FUNDAMENTALS — one click to the live Fundamental Analysis engine */}
              <button
                id="header-fundamentals-guest-btn"
                type="button"
                onClick={() => switchTab('FUNDAMENTAL_INDICATORS')}
                title="Fundamentals — live bullish/bearish scores, long-term rankings, COT and sentiment"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border font-military font-bold text-[11.5px] tracking-wider transition-all duration-200 cursor-pointer ${
                  activeTab === 'FUNDAMENTAL_INDICATORS'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 border-emerald-300'
                    : 'bg-gradient-to-r from-emerald-500/25 via-teal-500/20 to-cyan-500/25 hover:from-emerald-500/40 hover:to-cyan-500/40 text-emerald-100 border-emerald-400/70 shadow-[0_0_18px_-4px_rgba(16,185,129,0.75)] hover:shadow-[0_0_24px_-2px_rgba(16,185,129,0.9)]'
                }`}
              >
                <span className="relative flex w-2 h-2"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" /><span className="relative inline-flex rounded-full w-2 h-2 bg-emerald-400" /></span>
                <Globe className="w-3.5 h-3.5 stroke-[2.2]" />
                <span className="whitespace-nowrap">Fundamentals</span>
                <span className="hidden sm:inline text-[8px] px-1 py-[1px] rounded bg-emerald-400 text-slate-950 font-bold tracking-wider">LIVE</span>
              </button>

              {/* LIVE NEWS CALENDAR — one click to the economic calendar */}
              <button
                id="header-news-calendar-guest-btn"
                type="button"
                onClick={() => switchTab('FUNDAMENTAL_CALENDAR')}
                title="Live News Calendar — today's economic releases, impact and forecasts"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border font-military font-bold text-[11.5px] tracking-wider transition-all duration-200 cursor-pointer ${
                  activeTab === 'FUNDAMENTAL_CALENDAR'
                    ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 border-amber-200'
                    : 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/35 hover:to-orange-500/35 text-amber-100 border-amber-400/60'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 stroke-[2.2]" />
                <span className="whitespace-nowrap hidden sm:inline">Live News Calendar</span>
                <span className="whitespace-nowrap sm:hidden">News</span>
              </button>
            </div>
          )}

          {onOpenAccountManager && (
            <button
              id="mobile-account-manage-btn"
              onClick={onOpenAccountManager}
              className="lg:hidden flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950 border border-slate-800 hover:border-blue-500/40 text-cyan-400 font-military text-[11px] font-bold prime-ios-touch cursor-pointer"
              title="Accounts & Balance"
            >
              <Wallet className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">ACCOUNTS</span>
              <span className="sm:hidden text-[9px] font-mono-code">
                {account ? formatCurrency(account.currentBalance, account.currency).split('.')[0] : 'ACC'}
              </span>
            </button>
          )}

          <button
            id="open-new-trade-btn"
            onClick={onOpenNewTrade}
            className="prime-btn-primary prime-light-sweep flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 text-[11px] sm:text-xs shadow-md shadow-blue-500/20 cursor-pointer prime-ios-touch"
          >
            <PlusCircle className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span className="hidden sm:inline">ENTER NEW TRADE</span>
            <span className="sm:hidden">TRADE</span>
          </button>
        </div>
      </div>

      {/* Responsive current-session indicator */}
      <div className="flex w-full items-center gap-1.5 overflow-x-auto border-t border-slate-800/60 bg-[#070C16]/95 px-2.5 py-1 no-scrollbar sm:px-4">
        <span className="shrink-0 text-[9px] font-mono-code font-bold uppercase tracking-wider text-slate-500">Market now</span>
        {marketSessions.filter((session) => session.isOpen).map((session) => (
          <span key={session.id} className={`flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-mono-code ${session.isPeakLiquidity ? 'border-amber-400/50 bg-amber-400/10 text-amber-200' : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'}`}>
            <span>{session.flag}</span>
            <span>{session.name.replace(' Session', '')}</span>
            <span className="text-slate-500">{session.timeRemainingStr}</span>
          </span>
        ))}
        {!marketSessions.some((session) => session.isOpen) && <span className="shrink-0 text-[9px] font-mono-code text-slate-400">Global sessions closed</span>}
      </div>

      {/* Horizontally Scrollable Full Navigation Bar with 4-Side Animated Perimeter Beams & Prominent Scroll Markers */}
      <div id="category-navigation-bar" className="w-full border-y border-slate-800/80 py-1 px-1 sm:px-2 bg-[#0b1122]/95 backdrop-blur relative z-10 min-h-[40px] sm:min-h-[44px] flex items-center gap-1 sm:gap-2 shadow-lg shadow-slate-950/60 select-none overflow-hidden">
        {/* Category 4-Side Animated Perimeter Hyper-Laser Conduits with Multi-Color Quantum Orbit */}
        {/* 1. Top beam: Electric Violet to Neon Rose with White-Hot Core */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-slate-800/40 overflow-hidden pointer-events-none z-20">
          <div className="w-full h-full relative">
            <div className="absolute inset-y-0 w-1/3 flex items-center animate-category-beam-top">
              <div className="w-full h-full bg-gradient-to-r from-transparent via-violet-400 via-fuchsia-400 to-rose-400 shadow-[0_0_12px_#c084fc,0_0_24px_#f43f5e]" />
              <div className="w-1.5 h-1.5 -ml-0.5 rounded-full bg-white shadow-[0_0_6px_#ffffff,0_0_12px_#c084fc] shrink-0" />
            </div>
          </div>
        </div>

        {/* 2. Right beam: Neon Rose to Solar Amber with White-Hot Core */}
        <div className="absolute top-0 right-0 bottom-0 w-[2px] bg-slate-800/40 overflow-hidden pointer-events-none z-20">
          <div className="w-full h-full relative">
            <div className="absolute inset-x-0 h-1/3 flex flex-col items-center animate-category-beam-right">
              <div className="w-full h-full bg-gradient-to-b from-transparent via-rose-400 via-pink-400 to-amber-300 shadow-[0_0_12px_#f43f5e,0_0_24px_#f59e0b]" />
              <div className="w-1.5 h-1.5 -mt-0.5 rounded-full bg-white shadow-[0_0_6px_#ffffff,0_0_12px_#f43f5e] shrink-0" />
            </div>
          </div>
        </div>

        {/* 3. Bottom beam: Solar Amber to Matrix Emerald with White-Hot Core */}
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-800/40 overflow-hidden pointer-events-none z-20">
          <div className="w-full h-full relative">
            <div className="absolute inset-y-0 w-1/3 flex items-center justify-end animate-category-beam-bottom">
              <div className="w-1.5 h-1.5 -mr-0.5 rounded-full bg-white shadow-[0_0_6px_#ffffff,0_0_12px_#10b981] shrink-0" />
              <div className="w-full h-full bg-gradient-to-r from-emerald-400 via-amber-300 to-transparent shadow-[0_0_12px_#f59e0b,0_0_24px_#10b981]" />
            </div>
          </div>
        </div>

        {/* 4. Left beam: Matrix Emerald to Electric Violet with White-Hot Core */}
        <div className="absolute top-0 left-0 bottom-0 w-[2px] bg-slate-800/40 overflow-hidden pointer-events-none z-20">
          <div className="w-full h-full relative">
            <div className="absolute inset-x-0 h-1/3 flex flex-col items-center justify-end animate-category-beam-left">
              <div className="w-1.5 h-1.5 -mb-0.5 rounded-full bg-white shadow-[0_0_6px_#ffffff,0_0_12px_#a855f7] shrink-0" />
              <div className="w-full h-full bg-gradient-to-b from-violet-400 via-emerald-400 to-transparent shadow-[0_0_12px_#10b981,0_0_24px_#a855f7]" />
            </div>
          </div>
        </div>

        {navMode === 'menu' && (
          <div id="ppfx-nav-menu" className="relative flex-1 min-w-0 z-40 flex items-center gap-2">
            <button type="button" data-testid="nav-menu-button" aria-expanded={menuOpen} aria-haspopup="menu" onClick={(e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setMenuPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 348)), top: r.bottom + 6 }); setMenuOpen((v) => !v); setMenuQuery(''); }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono-code text-[12px] font-bold uppercase tracking-tight cursor-pointer transition ${menuOpen ? 'border-cyan-300 bg-cyan-500/25 text-cyan-50' : 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'}`}>
              <Layers className="w-4 h-4" />
              <span>Menu</span>
              <span className="hidden sm:inline text-slate-300 normal-case font-semibold">· {allNavCategories.find((c) => c.id === activeTab)?.label.replace(/^\d+\.\s*/, '') || 'Categories'}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>
            {menuOpen && createPortal(
              <div id="ppfx-nav-menu-panel" role="menu" data-testid="nav-menu-panel" style={{ left: menuPos.left, top: menuPos.top, maxHeight: `calc(100dvh - ${menuPos.top + 12}px)` }} className="fixed z-[120] w-[min(340px,calc(100vw-1rem))] flex flex-col rounded-2xl border border-cyan-400/40 bg-[#0b1122]/98 backdrop-blur-xl shadow-[0_25px_80px_-20px_rgba(34,211,238,0.35)]">
                <div className="p-2 border-b border-slate-800">
                  <input value={menuQuery} onChange={(e) => setMenuQuery(e.target.value)} placeholder="Find a category…" aria-label="Find a category" autoFocus
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-[12px] text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-400" />
                </div>
                <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                  {allNavCategories.filter((c) => !menuQuery.trim() || c.label.toLowerCase().includes(menuQuery.trim().toLowerCase())).map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    const locked = isCategoryLockedInDemo(item.id, isDemoMode, currentUser);
                    return (
                      <button key={item.id} type="button" role="menuitem" id={`nav-tab-${item.id.toLowerCase()}`} data-active-nav={isActive ? 'true' : 'false'}
                        onClick={() => { setMenuOpen(false); handleNavClick(item.id); }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left cursor-pointer transition ${isActive ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 border-cyan-300 font-bold' : 'border-transparent text-slate-200 hover:bg-slate-800/80 hover:border-slate-700'}`}>
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-950' : 'text-cyan-300'}`} />
                        <span className="flex-1 min-w-0 truncate text-[12px] font-mono-code font-bold uppercase tracking-tight">{item.label}</span>
                        {locked ? (
                          <span className="flex items-center gap-1 text-[8px] bg-amber-500/25 text-amber-300 border border-amber-500/50 px-1.5 py-0.5 rounded uppercase font-bold"><Lock className="w-2.5 h-2.5" />LOCKED</span>
                        ) : (
                          <>
                            {(item as any).comingSoon && <span className="text-[8px] bg-blue-500/20 text-cyan-300 border border-blue-500/40 px-1 rounded uppercase">SOON</span>}
                            {(item as any).isLive && <span className="flex items-center gap-1 text-[8px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-1.5 py-0.5 rounded font-bold uppercase"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />LIVE</span>}
                          </>
                        )}
                      </button>
                    );
                  })}
                  {!allNavCategories.some((c) => !menuQuery.trim() || c.label.toLowerCase().includes(menuQuery.trim().toLowerCase())) && <div className="px-3 py-4 text-center text-[12px] text-slate-500">No category matches “{menuQuery}”.</div>}
                </div>
                <div className="flex items-center gap-2 p-2 border-t border-slate-800">
                  {onOpenAllCategories && <button type="button" onClick={() => { setMenuOpen(false); onOpenAllCategories(); }} className="flex-1 px-2 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-200 text-[11px] font-bold cursor-pointer">Explore all (descriptions)</button>}
                  <button type="button" data-testid="nav-mode-tabs" onClick={() => { setMenuOpen(false); setNavMode('tabs'); }} className="px-2 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white text-[11px] cursor-pointer">Horizontal tabs</button>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {navMode === 'tabs' && (
          <button type="button" data-testid="nav-mode-menu" onClick={() => setNavMode('menu')} title="Show categories as a vertical menu" aria-label="Vertical menu"
            className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center border border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/30 cursor-pointer relative z-30"><Layers className="w-4 h-4" /></button>
        )}

        {navMode === 'tabs' && (<>
        {/* Left Scroll Marker Button — Prominent, bidirectional indicator */}
        <button
          type="button"
          id="category-scroll-left-marker"
          onClick={handleScrollLeft}
          title="Scroll Left — Reveal Previous Categories"
          aria-label="Scroll Categories Left"
          className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer shadow-md relative z-30 ${
            canScrollLeft
              ? 'bg-slate-900/90 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-400/60 hover:border-cyan-300 shadow-cyan-500/20 active:scale-90 hover:scale-105'
              : 'bg-slate-950/60 text-slate-600 border border-slate-800/80 hover:text-cyan-400 hover:border-slate-700 active:scale-95'
          }`}
        >
          <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
        </button>

        {/* Categories Horizontal Scroll Track with Overflow Edge Fades */}
        <div className="relative flex-1 min-w-0 overflow-hidden z-10">
          {canScrollLeft && (
            <div className="absolute left-0 top-0 bottom-0 w-6 sm:w-8 bg-gradient-to-r from-[#0e162b] to-transparent pointer-events-none z-10" />
          )}
          {canScrollRight && (
            <div className="absolute right-0 top-0 bottom-0 w-6 sm:w-8 bg-gradient-to-l from-[#0e162b] to-transparent pointer-events-none z-10" />
          )}

          <div
            ref={navScrollRef}
            onWheel={handleNavWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap cursor-grab active:cursor-grabbing touch-pan-x scroll-smooth py-0.5 px-0.5"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
          >
            {allNavCategories.map((item, navIdx) => {
              const Icon = item.icon;
              const NAV_TONES = [
                'border-cyan-400/60 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/30',
                'border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-100 hover:bg-fuchsia-500/30',
                'border-emerald-400/60 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/30',
                'border-amber-400/60 bg-amber-500/15 text-amber-100 hover:bg-amber-500/30',
                'border-violet-400/60 bg-violet-500/15 text-violet-100 hover:bg-violet-500/30',
                'border-rose-400/60 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30',
                'border-sky-400/60 bg-sky-500/15 text-sky-100 hover:bg-sky-500/30',
              ];
              const navTone = NAV_TONES[navIdx % NAV_TONES.length];
              const isActive = activeTab === item.id;
              const isComingSoon = (item as any).comingSoon;
              return (
                <button
                  key={item.id}
                  id={`nav-tab-${item.id.toLowerCase()}`}
                  data-active-nav={isActive ? 'true' : 'false'}
                  onClick={(e) => {
                    if (dragDistanceRef.current > 6) {
                      e.preventDefault();
                      return;
                    }
                    handleNavClick(item.id);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 border-cyan-300 font-bold shadow-md shadow-cyan-500/30'
                      : navTone + ' shadow-sm'
                  }`}
                  title={item.label}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-slate-950' : 'text-current'}`} />
                  <span className="text-[11.5px] font-mono-code font-bold tracking-tight uppercase">{item.label}</span>
                  {isCategoryLockedInDemo(item.id, isDemoMode, currentUser) ? (
                    <span className="flex items-center gap-1 text-[8px] bg-amber-500/25 text-amber-300 border border-amber-500/50 px-1.5 py-0.5 rounded uppercase font-bold shadow-xs">
                      <Lock className="w-2.5 h-2.5 text-amber-400" />
                      LOCKED
                    </span>
                  ) : (
                    <>
                      {isComingSoon && (
                        <span className="text-[8px] bg-blue-500/20 text-cyan-300 border border-blue-500/40 px-1 rounded uppercase">
                          SOON
                        </span>
                      )}
                      {(item as any).isLive && (
                        <span className="flex items-center gap-1 text-[8px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-1.5 py-0.5 rounded font-bold uppercase shadow-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          LIVE
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}

            {/* Dedicated Explore All Categories button right at end of tabs */}
            {onOpenAllCategories && (
              <button
                id="nav-explore-all-btn"
                type="button"
                onClick={onOpenAllCategories}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-mono-code text-[11px] font-bold tracking-wider transition cursor-pointer shrink-0 ml-1 shadow-sm"
                title="Explore all categories"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-300" />
                <span>EXPLORE ALL</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Scroll Marker Button — Prominent, bidirectional indicator */}
        <button
          type="button"
          id="category-scroll-right-marker"
          onClick={handleScrollRight}
          title="Scroll Right — Reveal More Categories"
          aria-label="Scroll Categories Right"
          className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer shadow-md relative z-30 ${
            canScrollRight
              ? 'bg-slate-900/90 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-400/60 hover:border-cyan-300 shadow-cyan-500/20 active:scale-90 hover:scale-105'
              : 'bg-slate-950/60 text-slate-600 border border-slate-800/80 hover:text-cyan-400 hover:border-slate-700 active:scale-95'
          }`}
        >
          <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
        </button>
        </>)}
      </div>
      </div>

      {/* Global Time & Market Session Modal */}
      <GlobalTimeSessionModal
        isOpen={isTimeModalOpen}
        onClose={() => setIsTimeModalOpen(false)}
      />
    </header>
  );
};