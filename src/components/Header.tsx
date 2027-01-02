import React from 'react';
import {
  Bell, ChevronDown, Clock, Database, Download, LogIn, LogOut, Minus, Moon, Palette, Plus, Search, ShieldAlert, SlidersHorizontal, Sun, Upload, User, Volume2, VolumeX, Wallet, PenTool,
} from 'lucide-react';
import { useAppMode, isTabInMode } from '../utils/appMode';
import { categoryIntent } from './categoryIntent';
import { BrightnessController } from './BrightnessController';
import { applyInterfaceTemplate, getTemplateById, savedTemplateId } from '../data/interfaceTemplates';
import { AccountSettings, TraderPerformanceScores, UserAccount } from '../types';
import { formatCurrency } from '../utils/currencyFormatter';
import { getAppLiveClock, getMarketSessions, MarketSession } from '../utils/time';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { playDisciplineAlert, getAlertSettings, toggleSoundEnabled, AlertSettings } from '../utils/audioAlerts';
import { DailyPrayerBar } from './DailyPrayerBar';
import { ModeSwitch } from './ModeSwitch';
import { LiquidGlassThemeToggle } from './LiquidGlassThemeToggle';
import { EvolutionStatusBadge } from './evolution/EvolutionStatusBadge';
import { lazyModal } from './common/deferred';
const GlobalTimeSessionModal = lazyModal<any>(() => import('./GlobalTimeSessionModal'), 'GlobalTimeSessionModal');
import { GlobalSearch } from './GlobalSearch';
import CommandPalette from './CommandPalette';
import { BriefHost } from './fundamentalAnalysis/Brief';
import { CategoryBriefButton, CategoryBriefHost } from './shell/CategoryBrief';
import { RowSwitch, SideNav, SideSwitch } from './shell/SideNav';
import { BrandMark } from './shell/BrandMark';
import { navCategory, visibleCategories } from '../data/navigation';
import { openChart } from '../utils/openChart';
import { isCategoryLockedInDemo } from '../data/categorySummaries';

export type MainNavTab =
  | 'DASHBOARD'
  | 'JOURNAL'
  | 'PERFORMANCE'
  | 'BLACK_HOLE'
  | 'MARKET_LAB'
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
  | 'KNOWLEDGE'
  | 'FUNDED'
  | 'COMMUNITY'
  | 'BOOK_SESSION'
  | 'ACCOUNTS'
  | 'SETTINGS'
  | 'ADMIN'
  | 'EVOLUTION'
  | 'PRO_LEARNING'
  | 'SITUATION_SAVER'
  | 'PAIR_SAVER'
  | 'PRO_TRADING'
  | 'BACKTEST_REPLAY'
  | 'BACKTESTING'
  | 'CHART_ANALYSIS'
  | 'META5_PREMIUM'
  | 'WALLET';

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

/** The only part of the header that changes every second. */
const LiveClockText: React.FC<{ fallback?: string; short?: boolean }> = ({ fallback = '', short = false }) => {
  const [t, setT] = React.useState<string>(() => { try { return getAppLiveClock(new Date()).full; } catch { return ''; } });
  React.useEffect(() => {
    const tick = () => { try { setT(getAppLiveClock(new Date()).full); } catch { /* ignore */ } };
    const id = setInterval(tick, 1000);
    window.addEventListener('primepipfx_timezone_changed', tick);
    return () => { clearInterval(id); window.removeEventListener('primepipfx_timezone_changed', tick); };
  }, []);
  return <>{(short ? t.match(/^\s*(\d{1,2}:\d{2})(?::\d{2})?(\s*[AP]M)?/i)?.slice(1).join('') : t) || fallback}</>;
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
  const displayScore = overallScore ?? scores?.overallTradingScore ?? 76;  const [isTimeModalOpen, setIsTimeModalOpen] = React.useState<boolean>(false);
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
      setCurrentThemeId(savedTemplateId());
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

  const appMode = useAppMode();
  const categories = React.useMemo(() => visibleCategories(currentUser, (id) => isTabInMode(id, appMode)), [currentUser, appMode]);
  const current = navCategory(activeTab);
  const locked = (id: string) => isCategoryLockedInDemo(id, isDemoMode, currentUser);
  // The frame of a page takes the colour of its group.
  React.useEffect(() => { document.documentElement.setAttribute('data-pp-group', current?.owner ? 'owner' : current?.group ?? 'desk'); }, [current?.id]);
  React.useEffect(() => { if (appMode === 'basic' && !isTabInMode(activeTab, 'basic')) switchTab('DASHBOARD'); }, [appMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => {
    if (id === 'ACCOUNTS' && onOpenAccountManager) onOpenAccountManager();
    else if (id === 'SETTINGS' && onOpenBackupModal) onOpenBackupModal();
    else switchTab(id as MainNavTab);
  };
  // Leave exactly as much room in the title bar as the floating buttons (themes, news, messages) need.
  React.useEffect(() => {
    const el = document.querySelector<HTMLElement>('.ppfx-global-float'); if (!el) return;
    const fit = () => document.documentElement.style.setProperty('--pp-float-w', `${Math.ceil(el.offsetWidth) + 8}px`);
    fit(); const watch = new ResizeObserver(fit); watch.observe(el); return () => watch.disconnect();
  }, [currentUser?.id]);
  const quick = React.useRef<HTMLDivElement>(null);
  // After the new screen has been painted: measuring in the middle of a switch made the browser lay out the whole page a second time.
  React.useEffect(() => { const t = setTimeout(() => quick.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }), 200); return () => clearTimeout(t); }, [activeTab]);
  const openSessions = marketSessions.filter((s) => s.isOpen);

  return (
    <>
      <SideNav categories={categories} active={activeTab} onOpen={open} isLocked={locked} />
      <header className="pp-top" data-testid="top-bar">
        <div className="pp-bar">
          <button type="button" className="pp-bar-brand" onClick={() => switchTab('DASHBOARD')} aria-label="Go to the dashboard"><BrandMark className="h-7 w-7" /></button>
          <SideSwitch active={activeTab} />
          {current && <span className="pp-title-icon" aria-hidden>{React.createElement(current.icon, { size: 18, strokeWidth: 2 })}</span>}
          <div className="pp-title">
            <h1>{current?.name ?? 'Prime Pip Command Center'}</h1>
            {current && <p>{current.desc}</p>}
          </div>
          <CategoryBriefButton id={activeTab} className="pp-phone-off" />
          <span className="flex-1" />
          <div className="hidden w-full max-w-[250px] lg:block"><GlobalSearch onNavigate={switchTab} /></div>
          <button type="button" data-testid="open-palette" className="pp-btn pp-phone-off" title="Open anything by name (Ctrl or ⌘ and K)" onClick={() => window.dispatchEvent(new Event('ppfx-open-palette'))}><Search className="h-3.5 w-3.5 lg:hidden" /><span className="hidden lg:inline">⌘K</span></button>
          <button type="button" id="open-new-trade-btn" className="pp-btn pp-phone-off" data-main="" onClick={onOpenNewTrade}><Plus className="h-4 w-4" />New trade</button>
        </div>
        <BriefHost />
        <CategoryBriefHost />
        <CommandPalette categories={categories.map((c) => ({ id: c.id as MainNavTab, label: c.name }))} onNavigate={(tab) => open(tab)} onOpenSymbol={(sym) => { switchTab('PRO_TRADING'); setTimeout(() => openChart(sym), 250); }} />

        <div className="pp-status">
          <CategoryBriefButton id={activeTab} className="pp-phone-only" />
          <button type="button" className="pp-link" onClick={() => setIsTimeModalOpen(true)} title="Time zone and trading sessions around the world"><Clock className="h-3.5 w-3.5" /><b className="pp-phone-off"><LiveClockText fallback="World clock" /></b><b className="pp-phone-only"><LiveClockText short fallback="Clock" /></b></button>
          <span className="hidden items-center gap-4 md:flex" title="Trading sessions open now, and how long they stay open">
            {openSessions.map((s) => <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="pp-dot" />{s.name.replace(' Session', '')} <span className="pp-closes opacity-75">{s.timeRemainingStr}</span></span>)}
            {!openSessions.length && <span className="inline-flex items-center gap-1.5"><i className="pp-dot" data-off="" />Markets closed</span>}
          </span>
          <DailyPrayerBar />
          <span className="pp-grow" />
          {isLimitReached && <span className="inline-flex items-center gap-1.5 text-rose-400" title="Your own daily limit. Stop for today."><ShieldAlert className="h-3.5 w-3.5" />Daily trade limit reached</span>}
          {account && onOpenAccountManager && (
            <button type="button" id="mobile-account-manage-btn" className="pp-link" onClick={onOpenAccountManager} title={`${account.accountName}: manage or switch account`}><Wallet className="h-3.5 w-3.5" /><span className="hidden 2xl:inline">{account.accountName}</span><b className="pp-phone-off">{formatCurrency(account.currentBalance, account.currency)}</b></button>
          )}
          {currentUser && (
            <button type="button" className="pp-link" onClick={onOpenProfile} title="Your profile">
              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" className="h-5 w-5 rounded-full object-cover" /> : <User className="h-3.5 w-3.5" />}
              <span className="hidden max-w-[130px] truncate sm:inline">{currentUser.name || currentUser.username}</span>
            </button>
          )}
          <button type="button" className="pp-link" onClick={() => setToolsOpen((v) => !v)} aria-expanded={toolsOpen} data-testid="header-tools-toggle" aria-label="Tools"><SlidersHorizontal className="h-3.5 w-3.5" /><span className="pp-phone-off">Tools</span><ChevronDown className={`pp-phone-off h-3.5 w-3.5 transition-transform ${toolsOpen ? 'rotate-180' : ''}`} /></button>
          {currentUser && onLogout && <button type="button" className="pp-link pp-phone-off" onClick={onLogout} title={`Sign out ${currentUser.username}`} aria-label="Sign out"><LogOut className="h-3.5 w-3.5" /><span className="hidden 2xl:inline">Sign out</span></button>}
          {!currentUser && onOpenLogin && <button type="button" className="pp-btn" data-main="" onClick={onOpenLogin}><LogIn className="h-3.5 w-3.5" />Sign in</button>}
        </div>

      {/* Everything used now and then: sound, brightness, themes, backup */}
      <div className="pp-tools" hidden={!toolsOpen}>
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 flex-wrap">
          <span className="inline-flex items-center gap-2 md:hidden"><ModeSwitch /><RowSwitch active={activeTab} /></span>
          {/* Offline/Online Status */}
          <OfflineIndicator />

          {/* Autonomous Evolution Engine Status Badge */}
          <EvolutionStatusBadge onOpenEvolution={onOpenEvolution} />

          {/* Demo Mode Badge with Direct Freehand Canvas Access */}
          {isDemoMode && (
            <button
              type="button"
              onClick={() => switchTab('FREEHAND_WORKSPACE')}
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


        <div ref={quick} className="pp-quick" aria-label="Categories">
          {categories.map((c) => <button key={c.id} type="button" {...categoryIntent(c.id)} aria-current={c.id === activeTab ? 'page' : undefined} onClick={() => open(c.id)}>{c.name}</button>)}
          {onOpenAllCategories && <button type="button" onClick={onOpenAllCategories}>All categories</button>}
        </div>
        <GlobalTimeSessionModal isOpen={isTimeModalOpen} onClose={() => setIsTimeModalOpen(false)} />
      </header>
    </>
  );
};
