// Force HMR refresh
import { startBackupNotice } from './utils/backupNotice';
import { SecurityWarningModal } from './components/SecurityWarningModal';
import { StaticStars } from './components/StaticStars';
import { NewEraWelcome } from './components/welcome/NewEraWelcome';
import { shouldShowNewEra, markNewEraSeen, welcomeName } from './components/welcome/newEra';
const FounderExperienceModal = React.lazy(() => import('./components/FounderExperienceModal').then((m) => ({ default: m.FounderExperienceModal })));
import { setOpenTrades } from './services/openPositions';
import { DisciplineGuard, DisciplineToast, TraderDnaPanel } from './components/dna/TraderDnaPanel';
import { startInsights, trackSection } from './utils/insights';
import { trackState, type AnalyticsState } from './services/analyticsClient';
import { sendPreciseLocation } from './utils/preciseLocation';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Header } from './components/Header';
import { StudentRecorder } from './components/StudentRecorder';
import { CommandCenterAtmosphere } from './components/CommandCenterAtmosphere';
import { RiskCenter, TradeLimitAlertSystem } from './components/RiskCenter';
import { MainNavTab } from './components/Header';
import { popupSeen, markPopup, GATE_TTL } from './utils/popupMemory';
import { LocationPromptModal } from './components/LocationPromptModal';
import { AccountOnboardingModal } from './components/AccountOnboardingModal';
import { initialRules, initialGoals } from './data/initialTrades';
import { Trade, TradingRule, TradingGoal, AccountSettings, UserAccount } from './types';
import { calculateDashboardMetrics } from './utils/tradeAnalytics';
import { LoginModal } from './components/LoginModal';
import { FirstOpenLoginScreen } from './components/FirstOpenLoginScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SubscriptionPage } from './components/SubscriptionPage';
import { LiveDock } from './components/agent/LiveAgent';
import { ChartStage } from './components/agent/ChartStage';
import { BuildStage } from './components/agent/BuildStage';
import { liveSession, CATEGORIES } from './utils/liveSession';
import { SubscriptionGateModal } from './components/SubscriptionGateModal';
import { SbtIndicatorBanner } from './components/subscription/SbtIndicatorBanner';
import { planPriceShort, isLifetimeOfferActive, PRICE_STANDARD, PRICE_WITH_CODE } from './config/pricing';
import { LifetimeOfferCountdown } from './components/subscription/LifetimeOfferCountdown';
import { NotificationsPanel } from './components/NotificationsPanel';
import { CATEGORY_SUMMARIES, CategorySummary, isCategoryLockedInDemo } from './data/categorySummaries';
import { PostTradeImpactSummary } from './types';
import { calculatePostTradeImpact } from './utils/fundedRiskEngine';
import { apiRecordTelemetrySignal } from './utils/evolutionClient';
import { getCurrentUser, logoutUser, verifyCurrentSession, getStoredToken, isUserAdmin, hasFullAccess, isTrialActive } from './utils/authClient';
import { TrialBanner, TrialReviewModal } from './components/subscription/TrialExperience';
import {
  getAllAccounts,
  saveAccount,
  saveActiveAccountToServer,
  deleteAccount,
  getTradesForAccount,
  saveTrade,
  deleteTrade,
  getRulesForAccount,
  saveRulesForAccount,
  getGoalsForAccount,
  saveGoalsForAccount,
  syncUserDataFromServer,
  syncUserDataToServer,
  exportAllData,
  saveScreenshotTradeGuaranteed,
} from './utils/db';
import { googleDriveService } from './services/googleDriveService';
import { Loader2, Shield, AlertTriangle, X, Lock } from 'lucide-react';
import IqbalSplash from './components/IqbalSplash';
import { playDisciplineAlert } from './utils/audioAlerts';
import { getKarachiDate, getKarachiTime } from './utils/time';
import { AppearanceControls } from './components/AppearanceControls';
import { AppFooter } from './components/AppFooter';
import { CommunicationNotifications } from './components/CommunicationNotifications';
import { TabErrorBoundary } from './components/common/TabErrorBoundary';

// Heavy modals load only when opened (keeps the first download small).
function lazyModal<P extends object>(load: () => Promise<any>, name: string): React.FC<P> { const C = React.lazy(() => load().then((m) => ({ default: m[name] }))); return (props: P) => <React.Suspense fallback={null}><C {...(props as any)} /></React.Suspense>; }
const AllCategoriesModal = lazyModal<any>(() => import('./components/AllCategoriesModal'), 'AllCategoriesModal');
const UserProfileModal = lazyModal<any>(() => import('./components/UserProfileModal'), 'UserProfileModal');
const TraderExperienceProfileModal = lazyModal<any>(() => import('./components/evolution/TraderExperienceProfileModal'), 'TraderExperienceProfileModal');
const OnboardingModal = lazyModal<any>(() => import('./components/OnboardingModal'), 'OnboardingModal');
const LockedCategoryModal = lazyModal<any>(() => import('./components/LockedCategoryModal'), 'LockedCategoryModal');
const PostTradeGuidanceModal = lazyModal<any>(() => import('./components/account/PostTradeGuidanceModal'), 'PostTradeGuidanceModal');
const MainDashboard = React.lazy(() => import('./components/MainDashboard').then((m) => ({ default: m.MainDashboard })));
const TradeJournal = React.lazy(() => import('./components/TradeJournal').then((m) => ({ default: m.TradeJournal })));
const TradeEntryModal = lazyModal<any>(() => import('./components/TradeEntryModal'), 'TradeEntryModal');
const AccountManagerModal = lazyModal<any>(() => import('./components/AccountManagerModal'), 'AccountManagerModal');
const DataBackupModal = lazyModal<any>(() => import('./components/DataBackupModal'), 'DataBackupModal');
const CreateAccountWizard = lazyModal<any>(() => import('./components/account/CreateAccountWizard'), 'CreateAccountWizard');
const CommunityReviewsModal = lazyModal<any>(() => import('./components/CommunityReviewsModal'), 'CommunityReviewsModal');
// Heavy category screens load on demand so the first screen opens fast (big win on phones).
const LearningHub = React.lazy(() => import('./components/learning/LearningHub').then((m) => ({ default: m.LearningHub })));
const PerformanceLab = React.lazy(() => import('./components/PerformanceLab').then((m) => ({ default: m.PerformanceLab })));
const loadMotivation = () => import('./components/motivation/MotivationHub');
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback?.bind(window) || ((callback: () => void) => setTimeout(callback, 4000));
  idle(() => {
    void fetch('/api/motivation/feed?offset=0').then(response => response.ok ? loadMotivation() : undefined).catch(() => undefined);
  });
}
const MotivationHub = React.lazy(() => loadMotivation().then((m) => ({ default: m.MotivationHub })));
// After first paint, quietly fetch the main category screens one by one so every tab opens instantly (skipped on Data Saver / 2G).
if (typeof window !== 'undefined') {
  const conn = (navigator as any).connection;
  if (!(conn && (conn.saveData || /2g/.test(conn.effectiveType || '')))) {
    const jobs: Array<() => Promise<unknown>> = [
      () => import('./components/FundamentalIndicators'), () => import('./components/ProTradingView'), () => import('./components/FundamentalCalendar'),
      () => import('./components/chartAnalysis/UnlimitedChartAnalysis'), () => import('./components/PsychologyCenter'), () => import('./components/PerformanceLab'),
      () => import('./components/learning/LearningHub'), () => import('./components/calming/CalmingSuiteMaster'), () => import('./components/AiTradingCoach'),
      () => import('./components/PersonalImprovementHub'), () => import('./components/PremiumSignalsHub'), () => import('./components/backtest/BacktestingSuite'),
      () => import('./components/gex/GexRadar'), () => import('./components/fundamental/IndiaMarketsView'), () => import('./components/fundamental/MarketsGuideView'), () => import('./components/fundamental/AutoUpdateJobsView'), () => import('./components/agent/LiveAgent'),
    ];
    const idle: (f: () => void) => void = (window as any).requestIdleCallback ? (f) => (window as any).requestIdleCallback(f, { timeout: 4000 }) : (f) => setTimeout(f, 1500);
    const run = (i: number) => { if (i >= jobs.length) return; idle(() => { jobs[i]().catch(() => undefined).finally(() => setTimeout(() => run(i + 1), 400)); }); };
    window.addEventListener('load', () => setTimeout(() => run(0), 3500), { once: true });
  }
}
const PsychologyCenter = React.lazy(() => import('./components/PsychologyCenter').then((m) => ({ default: m.PsychologyCenter })));
const AiTradingCoach = React.lazy(() => import('./components/AiTradingCoach').then((m) => ({ default: m.AiTradingCoach })));
const GoalsProgress = React.lazy(() => import('./components/GoalsProgress').then((m) => ({ default: m.GoalsProgress })));
const CompoundingEngine = React.lazy(() => import('./components/CompoundingEngine').then((m) => ({ default: m.CompoundingEngine })));
const PersonalImprovementHub = React.lazy(() => import('./components/PersonalImprovementHub').then((m) => ({ default: m.PersonalImprovementHub })));
const LotSizeCalculator = React.lazy(() => import('./components/LotSizeCalculator').then((m) => ({ default: m.LotSizeCalculator })));
const DeveloperAdminPanel = React.lazy(() => import('./components/DeveloperAdminPanel').then((m) => ({ default: m.DeveloperAdminPanel })));
const PreTradePlan = React.lazy(() => import('./components/PreTradePlan').then((m) => ({ default: m.PreTradePlan })));
const StudentTutor = React.lazy(() => import('./components/agent/StudentTutor').then((m) => ({ default: m.StudentTutor })));
const PrimeAgent = React.lazy(() => import('./components/PrimeAgent').then((m) => ({ default: m.PrimeAgent })));
const SbtModelsHub = React.lazy(() => import('./components/sbt/SbtModelsHub').then((m) => ({ default: m.SbtModelsHub })));
const FundamentalCalendar = React.lazy(() => import('./components/FundamentalCalendar').then((m) => ({ default: m.FundamentalCalendar })));
const FundamentalIndicators = React.lazy(() => import('./components/FundamentalIndicators').then((m) => ({ default: m.FundamentalIndicators })));
const FreehandWorkspace = React.lazy(() => import('./components/FreehandWorkspace').then((m) => ({ default: m.FreehandWorkspace })));
const CommunityChat = React.lazy(() => import('./components/CommunityChat').then((m) => ({ default: m.CommunityChat })));
const BookSessionView = React.lazy(() => import('./components/BookSessionView').then((m) => ({ default: m.BookSessionView })));
const TradingResearchCenter = React.lazy(() => import('./components/TradingResearchCenter').then((m) => ({ default: m.TradingResearchCenter })));
const PremiumSignalsHub = React.lazy(() => import('./components/PremiumSignalsHub').then((m) => ({ default: m.PremiumSignalsHub })));
const CalmingSuiteMaster = React.lazy(() => import('./components/calming/CalmingSuiteMaster').then((m) => ({ default: m.CalmingSuiteMaster })));
const MetaTrader5Terminal = React.lazy(() => import('./components/meta5/MetaTrader5Terminal').then((m) => ({ default: m.MetaTrader5Terminal })));
const BacktestingReplayPro = React.lazy(() => import('./components/backtest/BacktestingReplayPro').then((m) => ({ default: m.BacktestingReplayPro })));
const BacktestingSuite = React.lazy(() => import('./components/backtest/BacktestingSuite').then((m) => ({ default: m.BacktestingSuite })));
const UnlimitedChartAnalysis = React.lazy(() => import('./components/chartAnalysis/UnlimitedChartAnalysis').then((m) => ({ default: m.UnlimitedChartAnalysis })));
const SituationSaver = React.lazy(() => import('./components/situationSaver/SituationSaver').then((m) => ({ default: m.SituationSaver })));
const PairSaver = React.lazy(() => import('./components/pairSaver/PairSaver').then((m) => ({ default: m.PairSaver })));
const ProTradingView = React.lazy(() => import('./components/ProTradingView').then((m) => ({ default: m.ProTradingView })));
// Background prefetch of the lazy tab bundles once the app is idle, so opening a category does not
// wait on the network. Light bundles first; the chart engine (several MB) only on desktop / unmetered.
const PREFETCH_LIGHT: Array<() => Promise<unknown>> = [
  () => import('./components/MainDashboard'),
  () => import('./components/TradeJournal'),
  () => import('./components/AiTradingCoach'),
  () => import('./components/BookSessionView'),
  () => import('./components/CommunityChat'),
  () => import('./components/CompoundingEngine'),
  () => import('./components/DeveloperAdminPanel'),
  () => import('./components/FreehandWorkspace'),
  () => import('./components/FundamentalCalendar'),
  () => import('./components/FundamentalIndicators'),
  () => import('./components/GoalsProgress'),
  () => import('./components/LotSizeCalculator'),
  () => import('./components/PerformanceLab'),
  () => import('./components/PersonalImprovementHub'),
  () => import('./components/PreTradePlan'),
  () => import('./components/PremiumSignalsHub'),
  () => import('./components/ProTradingView'),
  () => import('./components/PsychologyCenter'),
  () => import('./components/TradingResearchCenter'),
  () => import('./components/calming/CalmingSuiteMaster'),
  () => import('./components/learning/LearningHub'),
  () => import('./components/meta5/MetaTrader5Terminal'),
  () => import('./components/pairSaver/PairSaver'),
  () => import('./components/sbt/SbtModelsHub'),
  () => import('./components/situationSaver/SituationSaver'),
];
const PREFETCH_HEAVY: Array<() => Promise<unknown>> = [
  () => import('./components/pine/PineMainChart'), // the Pro chart engine (largest bundle) — ready before the first click
  () => import('./components/chartAnalysis/UnlimitedChartAnalysis'),
  () => import('./components/backtest/BacktestingSuite'),
  () => import('./components/backtest/BacktestingReplayPro'),
];
let prefetchStarted = false;
const prefetchTabBundles = (includeHeavy: boolean) => {
  if (prefetchStarted || typeof window === 'undefined') return;
  prefetchStarted = true;
  const conn = (navigator as any).connection;
  if (conn?.saveData) return;
  const slow = /2g/.test(conn?.effectiveType || '');
  if (slow) return;
  const queue = includeHeavy ? [...PREFETCH_LIGHT, ...PREFETCH_HEAVY] : PREFETCH_LIGHT;
  let i = 0;
  const next = () => {
    if (i >= queue.length) return;
    const load = queue[i++];
    load().catch(() => {}).finally(() => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
      if (ric) ric(next, { timeout: 1500 }); else setTimeout(next, 250);
    });
  };
  setTimeout(next, 700);
};
// Prefetch only once the person is signed in (login screen stays light: Lighthouse/mobile) and the page has finished loading.
const startPrefetchWhenReady = (includeHeavy: boolean) => {
  if (typeof window === 'undefined') return;
  const tick = () => { if (document.readyState !== 'complete') return false; if (!getCurrentUser()) return false; prefetchTabBundles(includeHeavy); return true; };
  const iv = window.setInterval(() => { if (tick()) window.clearInterval(iv); }, 1500);
};

const TabFallback = () => (
  <div className="flex items-center justify-center gap-2 py-24 text-xs font-mono-code text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
);

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState<MainNavTab>('DASHBOARD');
  const [newEraOpen, setNewEraOpen] = useState(false);
  const [founderOpen, setFounderOpen] = useState(false);
  const [founderMin, setFounderMin] = useState(false);
  useEffect(() => { const f = () => { setFounderMin(false); setFounderOpen(true); }; window.addEventListener('ppfx-open-founder', f); return () => window.removeEventListener('ppfx-open-founder', f); }, []);
  // Prime Agent can open any category during a live call; the call itself keeps running.
  useEffect(() => { if (CATEGORIES[activeTab]) liveSession.context(`The user opened the ${CATEGORIES[activeTab]} category`); }, [activeTab]);
  // Once the MT5 terminal has been opened, keep it mounted (hidden) across tab switches so the
  // user's MT5 session survives navigating the app instead of asking for login again.
  const [mt5Visited, setMt5Visited] = useState(false);
  useEffect(() => { if (activeTab === 'META5_PREMIUM') setMt5Visited(true); }, [activeTab]);
  // Desktop: warm the MT5 PC terminal quietly in the background (parked invisible) so it is already loaded when opened.
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(max-width: 768px)').matches) return;
    const conn = (navigator as any).connection;
    if (conn?.saveData || /2g/.test(conn?.effectiveType || '')) return;
    const t = window.setTimeout(() => setMt5Visited(true), 12_000);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => { startPrefetchWhenReady(!isLightweight); // eslint-disable-line react-hooks/exhaustive-deps
  }, []);
  // Health + usage signals (errors on screen, which sections are opened). Declared up here: hooks must run before any early return.
  useEffect(() => { startInsights(); }, []);
  useEffect(() => { startBackupNotice(); }, []);
  useEffect(() => { trackSection(String(activeTab)); }, [activeTab]);

  // Demo Mode State with persistence to prevent repeated login prompts
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    try {
      const user = getCurrentUser();
      if (user) return false;
      return localStorage.getItem('primepipfx_demo_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [demoToast, setDemoToast] = useState<string | null>(null);
  // The "Payment Verification Required" prompt: closing it, or choosing Continue with Demo, dismisses it for this session.
  const [gateDismissed, setGateDismissed] = useState<boolean>(() => { const id = getCurrentUser()?.id; return !!id && popupSeen(`gate:${id}`, GATE_TTL); });


  // Modal States
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [isScreenshotImportModalOpen, setIsScreenshotImportModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isStudentOnboardingOpen, setIsStudentOnboardingOpen] = useState(false);
  const [isAccountManagerOpen, setIsAccountManagerOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const [isTraderProfileOpen, setIsTraderProfileOpen] = useState(false);
  const [isAllCategoriesOpen, setIsAllCategoriesOpen] = useState(false);
  const [prefilledTradeData, setPrefilledTradeData] = useState<Partial<Trade> | null>(null);
  const [postTradeImpactSummary, setPostTradeImpactSummary] = useState<PostTradeImpactSummary | null>(null);
  const [isPostTradeModalOpen, setIsPostTradeModalOpen] = useState<boolean>(false);
  const [isCreateAccountWizardOpen, setIsCreateAccountWizardOpen] = useState<boolean>(false);
  const [isReviewsOpen, setIsReviewsOpen] = useState<boolean>(false);

  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => getCurrentUser());
  useEffect(() => { if (!currentUser) return; const t = setTimeout(sendPreciseLocation, 5000); return () => clearTimeout(t); }, [currentUser]);
  useEffect(() => { if (activeTab === 'DASHBOARD' && shouldShowNewEra(currentUser)) { const t = setTimeout(() => setNewEraOpen(true), 700); return () => clearTimeout(t); } }, [activeTab, currentUser]);

  // Owner analytics: which screen is open, and what kind of visitor (guest / demo / subscriber). Declared before any early return.
  // Phones and "reduce motion" users skip the decorative always-on animations (glow, ribbon, atmosphere) — much faster scrolling and taps.
  const [isLightweight, setIsLightweight] = useState<boolean>(() => typeof window !== 'undefined' && (window.matchMedia('(max-width: 768px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  useEffect(() => {
    const a = window.matchMedia('(max-width: 768px)'), b = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setIsLightweight(a.matches || b.matches);
    a.addEventListener?.('change', f); b.addEventListener?.('change', f);
    return () => { a.removeEventListener?.('change', f); b.removeEventListener?.('change', f); };
  }, []);
  const analyticsRef = useRef<AnalyticsState>({ tab: 'LOGIN', cls: 'guest' });
  useEffect(() => {
    const cls: AnalyticsState['cls'] = currentUser && isUserAdmin(currentUser) ? 'admin'
      : currentUser && hasFullAccess(currentUser) ? 'subscriber'
      : (currentUser || isDemoMode) ? 'demo' : 'guest';
    const next: AnalyticsState = { tab: !currentUser && !isDemoMode ? 'LOGIN' : String(activeTab), cls, user: currentUser?.username };
    analyticsRef.current = next;
    trackState(next, () => analyticsRef.current);
  }, [activeTab, currentUser, isDemoMode]);
  const [lockedCategoryModal, setLockedCategoryModal] = useState<CategorySummary | null>(null);

  // Active Category / Tab State & Main Container Reference
  const activeCategory = activeTab;
  const mainContainerRef = useRef<HTMLElement>(null);

  // Fix Navigation Gap / Black Screen: Immediately align scroll position so content is visible right away
  useEffect(() => {
    if (mainContainerRef.current) {
      mainContainerRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeCategory, activeTab]);

  // Continuous Telemetry Observation Hook
  useEffect(() => {
    try {
      apiRecordTelemetrySignal(
        currentUser?.id || 'trader_default',
        'TOOL_SWITCH',
        activeTab,
        { timestamp: Date.now() }
      );
    } catch {
      // Non-blocking telemetry
    }
  }, [activeTab, currentUser?.id]);

  // Background Server-authoritative Session Verification
  const [sessionChecked, setSessionChecked] = useState(false);
  useEffect(() => {
    verifyCurrentSession().then((user) => {
      setSessionChecked(true);
      if (user) {
        setCurrentUser(user);
        setIsDemoMode(!hasFullAccess(user));
        try {
          localStorage.removeItem('primepipfx_demo_mode');
        } catch {}
        if ((user.needsOnboarding || !user.hasCompletedOnboarding) && !isUserAdmin(user) && !popupSeen(`onb:${user.id}`)) {
          markPopup(`onb:${user.id}`);
          setIsStudentOnboardingOpen(true);
        }
      } else {
        setCurrentUser(null);
      }
    });
  }, []);

  // Body scroll lock while subscription modal is open
  useEffect(() => {
    if (!isSubscriptionModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isSubscriptionModalOpen]);

  // Core Data States
  const [accounts, setAccounts] = useState<AccountSettings[]>([]);
  const [activeAccount, setActiveAccount] = useState<AccountSettings | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  useEffect(() => { setOpenTrades(trades); }, [trades]);
  const [rules, setRules] = useState<TradingRule[]>([]);
  const [goals, setGoals] = useState<TradingGoal[]>([]);
  const [selectedInstrument, setSelectedInstrument] = useState<string>('XAUUSD');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  // Opening film: shown once per visit. It ends itself (finale, then onDone); the timer is only a safety net.
  const [splashHold, setSplashHold] = useState<boolean>(() => { try { return !sessionStorage.getItem('pp_iqbal_seen'); } catch { return true; } });
  const endSplash = useCallback(() => { try { sessionStorage.setItem('pp_iqbal_seen', '1'); } catch { /* private mode */ } setSplashHold(false); }, []);
  useEffect(() => { if (!splashHold) return; const safety = setTimeout(endSplash, 20000); return () => clearTimeout(safety); }, [splashHold, endSplash]);

  const [lastSavedTime, setLastSavedTime] = useState<string>('');

  // Load account data helper
  const loadAccountData = useCallback(async (account: AccountSettings) => {
    try {
      const accountTrades = await getTradesForAccount(account.id);
      // Strictly isolate trades belonging specifically to this account.
      // Non-default accounts must ONLY see trades explicitly logged with their accountId.
      const strictlyIsolated = (accountTrades || []).filter(
        (t) => (account.id === 'acc-default' ? (!t.accountId || t.accountId === account.id) : t.accountId === account.id)
      );
      setTrades(strictlyIsolated);

      // If this account has no recorded trades, ensure currentBalance & currentEquity match its initialBalance
      if (strictlyIsolated.length === 0 && account.initialBalance > 0) {
        if (account.currentBalance !== account.initialBalance || account.currentEquity !== account.initialBalance) {
          const resetAcc: AccountSettings = {
            ...account,
            currentBalance: account.initialBalance,
            currentEquity: account.initialBalance,
          };
          setActiveAccount(resetAcc);
          setAccounts((prev) => prev.map((a) => (a.id === resetAcc.id ? resetAcc : a)));
          saveAccount(resetAcc).catch(() => {});
        }
      }

      const accountRules = await getRulesForAccount(account.id);
      if (accountRules && accountRules.length > 0) {
        setRules(accountRules);
      } else {
        const seededRules = initialRules.map((r) => ({
          ...r,
          accountId: account.id,
          isActive: true,
          active: true,
        }));
        await saveRulesForAccount(account.id, seededRules);
        setRules(seededRules);
      }

      const accountGoals = await getGoalsForAccount(account.id);
      if (accountGoals && accountGoals.length > 0) {
        setGoals(accountGoals);
      } else {
        const seededGoals = initialGoals.map((g) => ({
          ...g,
          accountId: account.id,
        }));
        await saveGoalsForAccount(account.id, seededGoals);
        setGoals(seededGoals);
      }
    } catch (err) {
      console.error('Error loading account data:', err);
    }
  }, []);

  // Enter Demo Mode Helper — always lands on a working, restricted demo workspace (never back on a sign-in / account-creation screen).
  const handleEnterDemoMode = useCallback(
    async (options?: { isCentAccount?: boolean; quickStart?: boolean; keepFullAccess?: boolean }) => {
      // keepFullAccess: a 30-minute trial user gets the ready-made workspace without demo restrictions.
      if (!options?.keepFullAccess) {
        setIsDemoMode(true);
        try {
          localStorage.setItem('primepipfx_demo_mode', 'true');
        } catch {}
      }
      setGateDismissed(true);
      { const id = getCurrentUser()?.id; if (id) markPopup(`gate:${id}`); }
      setIsLoginModalOpen(false);
      setIsSubscriptionModalOpen(false);
      setIsCreateAccountWizardOpen(false);
      setLockedCategoryModal(null);
      setActiveTab('DASHBOARD');

      // Keep whatever account the user already has; only create a demo account when there is none.
      if (activeAccount) return;
      const isCent = options?.isCentAccount || false;
      const demoAccount: AccountSettings = {
        id: isCent ? 'acc-demo-cent' : 'acc-demo-preview',
        traderName: 'DEMO TRADER',
        accountName: isCent ? 'Demo Cent Account (USC)' : 'Demo Preview Account',
        accountType: isCent ? 'CENT_ACCOUNT' : 'DEMO',
        accountKind: isCent ? 'CENT' : 'DEMO',
        accountCategory: 'PERSONAL',
        isCentAccount: isCent,
        initialBalance: isCent ? 10000 : 5000,
        currentBalance: isCent ? 10000 : 5000,
        currentEquity: isCent ? 10000 : 5000,
        broker: isCent ? 'Exness Cent / MT5' : 'PrimePipFX Simulation',
        currency: isCent ? 'USC' : 'USD',
        maxDailyLossPercent: 4.0,
        maxDrawdownPercent: 5.0,
        maxDailyTrades: 2,
        maxRiskPerTradePercent: 1.0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setAccounts((prev) => [demoAccount, ...prev.filter((a) => a.id !== demoAccount.id)]);
      setActiveAccount(demoAccount);
      try { await saveAccount(demoAccount); await loadAccountData(demoAccount); } catch (e) { console.warn('Demo account setup:', e); }
    },
    [activeAccount, loadAccountData]
  );

  // Demo visitors always land in a working workspace (also after a reload): create the demo account if there is none.
  useEffect(() => {
    if (isDemoMode && !isLoading && !activeAccount && (!currentUser || gateDismissed)) void handleEnterDemoMode();
  }, [isDemoMode, isLoading, activeAccount, currentUser, gateDismissed, handleEnterDemoMode]);

  // ── 30-minute free trial (self sign-ups) ──
  const [trialTick, setTrialTick] = useState(0);
  const [showTrialReview, setShowTrialReview] = useState(false);
  const trialActive = isTrialActive(currentUser); // eslint-disable-line @typescript-eslint/no-unused-vars
  void trialTick;
  // Trial users follow the normal flow: after sign-in they pick their account type in the standard
  // account set-up (the same three options paid members see), with full access for 30 minutes.
  useEffect(() => {
    if (trialActive && isDemoMode) setIsDemoMode(false);
  }, [trialActive, isDemoMode]);
  const handleTrialExpired = useCallback(() => {
    setTrialTick((n) => n + 1);
    setIsDemoMode(true);
    setGateDismissed(true);
    { const id = getCurrentUser()?.id; if (id) markPopup(`gate:${id}`); }
    try { localStorage.setItem('primepipfx_demo_mode', 'true'); } catch {}
    setActiveTab('DASHBOARD');
    const key = `ppfx_trial_review_${currentUser?.id || 'anon'}`;
    try { if (!localStorage.getItem(key)) setShowTrialReview(true); } catch { setShowTrialReview(true); }
  }, [currentUser?.id]);
  // Someone returning after their trial ended (e.g. closed the tab) also gets the review prompt once.
  useEffect(() => {
    if (!currentUser?.trialEndsAt || trialActive || hasFullAccess(currentUser)) return;
    const key = `ppfx_trial_review_${currentUser.id}`;
    try { if (!localStorage.getItem(key)) setShowTrialReview(true); } catch { /* ignore */ }
  }, [currentUser, trialActive]);
  const closeTrialReview = useCallback(() => {
    try { localStorage.setItem(`ppfx_trial_review_${currentUser?.id || 'anon'}`, '1'); } catch {}
    setShowTrialReview(false);
  }, [currentUser?.id]);

  // Tab Selection with strict subscription guard
  const handleSelectTab = useCallback(
    (tab: MainNavTab | string) => {
      if (isCategoryLockedInDemo(tab, isDemoMode, currentUser)) {
        const isAdminTab = tab === 'ADMIN';
        const summary = CATEGORY_SUMMARIES[tab] || {
          id: tab,
          name: String(tab),
          shortDesc: 'Subscription required',
          overview: 'This module is part of the full subscription.',
          keyFeatures: ['Full institutional access'],
        };
        setLockedCategoryModal({
          ...summary,
          shortDesc: isAdminTab ? '🔒 Owner access only' : tab === 'COMMUNITY' ? '🔒 Coming soon' : '🔒 Subscription required',
        });
        return false;
      }
      if (tab === 'ACCOUNTS') {
        setIsAccountManagerOpen(true);
      } else if (tab === 'SETTINGS') {
        setIsBackupModalOpen(true);
      } else {
        setActiveTab(tab as any);
      }
      return true;
    },
    [isDemoMode, currentUser]
  );

  useEffect(() => {
    const open = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const tab = typeof detail === 'string' ? detail : detail?.tab;
      const accepted = typeof tab === 'string' && Object.hasOwn(CATEGORIES, tab) && handleSelectTab(tab);
      if (typeof detail?.result === 'function') detail.result(accepted);
    };
    window.addEventListener('ppfx-open-tab', open);
    return () => window.removeEventListener('ppfx-open-tab', open);
  }, [handleSelectTab]);

  // Safety net: whatever code path switched tab (deep link, banner button, restored state), a locked module never renders.
  useEffect(() => {
    if (activeTab !== 'DASHBOARD' && isCategoryLockedInDemo(String(activeTab), isDemoMode, currentUser)) {
      const summary = CATEGORY_SUMMARIES[String(activeTab)];
      setActiveTab('DASHBOARD');
      if (summary) setLockedCategoryModal(summary);
    }
  }, [activeTab, isDemoMode, currentUser]);

  // "Open chart" links from Fundamentals / Sentiment / rankings → Premium TradingView with that pair.
  useEffect(() => {
    const on = () => handleSelectTab('PRO_TRADING');
    window.addEventListener('ppfx:open-chart', on);
    // "Go to section" requests from inside pages (e.g. the Academy's SBT link).
    const nav = (e: Event) => { const t = (e as CustomEvent).detail?.tab; if (typeof t === 'string' && t) handleSelectTab(t as MainNavTab); };
    window.addEventListener('primepipfx_navigate_tab', nav);
    return () => { window.removeEventListener('ppfx:open-chart', on); window.removeEventListener('primepipfx_navigate_tab', nav); };
  }, [handleSelectTab]);

  // Initial Load from IndexedDB
  const initApp = useCallback(async () => {
    setIsLoading(true);
    try {
      let loadedAccounts = await getAllAccounts();

      // A signed-in student on a new device/browser: fetch their saved accounts from the cloud BEFORE deciding
      // there is nothing here, so the "choose account type" screen is not shown again.
      if (loadedAccounts.length === 0 && currentUser && currentUser.role !== 'DEVELOPER') {
        const tk = getStoredToken();
        if (tk) {
          try {
            await Promise.race([syncUserDataFromServer(tk), new Promise((r) => setTimeout(r, 8000))]);
            loadedAccounts = await getAllAccounts();
          } catch { /* fall through to onboarding */ }
        }
      }

      // Legacy fallback: check if there was an account saved in localStorage (demo user only)
      if (loadedAccounts.length === 0 && !currentUser) {
        try {
          const legacyAccountStr = localStorage.getItem('primepipfx_account_v1');
          if (legacyAccountStr) {
            const legacy = JSON.parse(legacyAccountStr);
            if (legacy && legacy.accountName && legacy.initialBalance) {
              const legacyAccount: AccountSettings = {
                ...legacy,
                id: legacy.id || `acc-${Date.now()}`,
              };
              await saveAccount(legacyAccount);

              // migrate legacy trades if any
              const legacyTradesStr = localStorage.getItem('primepipfx_trades_v1');
              if (legacyTradesStr) {
                const legacyTrades = JSON.parse(legacyTradesStr);
                if (Array.isArray(legacyTrades)) {
                  for (const t of legacyTrades) {
                    await saveTrade({ ...t, accountId: legacyAccount.id });
                  }
                }
              }
              loadedAccounts = [legacyAccount];
            }
          }
        } catch (migrationErr) {
          console.warn('Legacy migration notice:', migrationErr);
        }
      }

      if (loadedAccounts.length === 0) {
        // First-time User Onboarding: No accounts exist
        setAccounts([]);
        setActiveAccount(null);
        setTrades([]);
        setIsOnboardingOpen(true);
      } else {
        setAccounts(loadedAccounts);
        const currentUserId = currentUser?.id || 'demo-user';
        const savedActiveId =
          localStorage.getItem(`primepipfx_active_account_id_${currentUserId}`) ||
          localStorage.getItem('primepipfx_active_account_id');
        const matched = loadedAccounts.find((a) => a.id === savedActiveId) || loadedAccounts[0];
        setActiveAccount(matched);
        localStorage.setItem(`primepipfx_active_account_id_${currentUserId}`, matched.id);
        await loadAccountData(matched);
      }
    } catch (err) {
      console.error('Failed to initialize app from IndexedDB:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser?.id, loadAccountData]);

  useEffect(() => {
    initApp();
  }, [currentUser?.id, initApp]);

  // Cloud sync for authenticated customers
  useEffect(() => {
    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataFromServer(token).then((synced) => {
        if (synced) {
          initApp();
        }
      });
    }
  }, [currentUser?.id, initApp]);

  // Sync current user ID with Google Drive service
  useEffect(() => {
    googleDriveService.setCurrentUserId(currentUser?.id);
  }, [currentUser?.id]);

  // Free Automatic Google Drive Storage Sync (runs whenever user updates trades, accounts, rules, or goals)
  useEffect(() => {
    if (!currentUser?.id || !googleDriveService.isConnected() || !googleDriveService.isAutoSaveEnabled()) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const allData = await exportAllData();
        await googleDriveService.autoSaveUserData(allData);
      } catch (err) {
        console.warn('AutoSave to Google Drive error:', err);
      }
    }, 3500); // 3.5-second debounce

    return () => clearTimeout(timer);
  }, [trades, accounts, rules, goals, currentUser?.id]);

  // Account Operations
  const handleSelectAccount = async (accountId: string) => {
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;
    setTrades([]); // Immediately clear trades so previous account metrics do not bleed into target
    setActiveAccount(target);
    const currentUserId = currentUser?.id || 'demo-user';
    localStorage.setItem(`primepipfx_active_account_id_${currentUserId}`, target.id);
    { const tk = getStoredToken(); if (tk && currentUser && currentUser.role !== 'DEVELOPER') void saveActiveAccountToServer(tk, target.id); }
    await loadAccountData(target);
  };

  const handleAccountCreated = async (newAccount: AccountSettings) => {
    await saveAccount(newAccount);
    const updatedAccounts = await getAllAccounts();
    setAccounts(updatedAccounts);
    setActiveAccount(newAccount);
    const currentUserId = currentUser?.id || 'demo-user';
    localStorage.setItem(`primepipfx_active_account_id_${currentUserId}`, newAccount.id);

    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }

    // Initialize with fresh state for new account
    setTrades([]);

    const seededRules = initialRules.map((r) => ({
      ...r,
      accountId: newAccount.id,
      isActive: true,
      active: true,
    }));
    await saveRulesForAccount(newAccount.id, seededRules);
    setRules(seededRules);

    const seededGoals = initialGoals.map((g) => ({
      ...g,
      accountId: newAccount.id,
    }));
    await saveGoalsForAccount(newAccount.id, seededGoals);
    setGoals(seededGoals);

    setIsOnboardingOpen(false);
  };

  const handleAuthenticatedUser = useCallback(
    async (user: UserAccount, token?: string, options?: { isCentAccount?: boolean }) => {
      // Immediately scroll to the very top so the account setup screen is visibly framed
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setCurrentUser(user);
      setIsDemoMode(!hasFullAccess(user));
      setGateDismissed(popupSeen(`gate:${user.id}`, GATE_TTL));
      try {
        localStorage.removeItem('primepipfx_demo_mode');
      } catch {}
      setIsLoginModalOpen(false);

      if (options?.isCentAccount) {
        const loadedAccounts = await getAllAccounts();
        const existingCent = loadedAccounts.find(
          (a) => a.isCentAccount || a.accountType === 'CENT_ACCOUNT' || a.currency === 'USC' || a.currency === 'Cent'
        );
        if (existingCent) {
          await handleSelectAccount(existingCent.id);
        } else {
          const centAccount: AccountSettings = {
            id: `acc-cent-${Date.now()}`,
            traderName: user.name || user.username || 'TRADER',
            accountName: 'Personal Cent Account',
            accountType: 'CENT_ACCOUNT',
            accountCategory: 'PERSONAL',
            isCentAccount: true,
            initialBalance: 10000, // 10,000 cents ($100)
            currentBalance: 10000,
            currentEquity: 10000,
            broker: 'MetaTrader 5 Cent Broker',
            currency: 'USC',
            maxDailyLossPercent: 4.0,
            maxDrawdownPercent: 10.0,
            maxDailyTrades: 2,
            targetRiskPerTradePercent: 1.0,
            maxRiskPerTradePercent: 1.0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await handleAccountCreated(centAccount);
        }
      } else if (isUserAdmin(user)) {
        setActiveTab('ADMIN');
      } else {
        const loadedAccounts = await getAllAccounts();
        if (loadedAccounts.length === 0) {
          setIsCreateAccountWizardOpen(false); // Let AccountOnboardingModal handle the primary creation screen directly
        }
      }
    },
    [handleAccountCreated, handleSelectAccount]
  );

  const handleUpdateAccount = async (updatedAccount: AccountSettings) => {
    await saveAccount(updatedAccount);
    setAccounts((prev) => prev.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)));
    if (activeAccount?.id === updatedAccount.id) {
      setActiveAccount(updatedAccount);
    }
    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    await deleteAccount(accountId);
    const updated = accounts.filter((a) => a.id !== accountId);
    setAccounts(updated);

    const currentUserId = currentUser?.id || 'demo-user';
    if (activeAccount?.id === accountId) {
      if (updated.length > 0) {
        handleSelectAccount(updated[0].id);
      } else {
        localStorage.removeItem(`primepipfx_active_account_id_${currentUserId}`);
        setActiveAccount(null);
        setTrades([]);
        setRules([]);
        setGoals([]);
        setIsOnboardingOpen(true);
      }
    }
    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }
  };

  // Trades Handlers
  const handleSaveTrade = async (newTrade: Trade) => {
    if (!activeAccount) return;

    if (isDemoMode && !currentUser) {
      playDisciplineAlert('WARNING');
      setDemoToast('WARNING: Running in demo preview mode. Trade recorded to local session.');
    } else if (
      currentUser &&
      currentUser.role !== 'DEVELOPER' &&
      !currentUser.isDeveloper &&
      (currentUser.subscriptionStatus === 'EXPIRED' ||
        currentUser.subscriptionStatus === 'SUSPENDED' ||
        currentUser.subscriptionStatus === 'PAYMENT_REQUIRED')
    ) {
      playDisciplineAlert('WARNING');
      setDemoToast(
        'WARNING: Account access status is restricted from recording live executions.'
      );
      setIsEntryModalOpen(false);
      return;
    }

    // Risk Management Rule: 1% maximum risk per trade (Non-blocking warning)
    const tradeRisk =
      typeof newTrade.riskAmount === 'number' && activeAccount.initialBalance > 0
        ? (newTrade.riskAmount / activeAccount.initialBalance) * 100
        : 0;
    const isRiskExceeded = tradeRisk > 1.001;

    // Risk Management Rule: Maximum 2 trades per day (Non-blocking warning)
    const tradeDate = newTrade.date || getKarachiDate();
    const existingDayTrades = trades.filter((t) => t.date === tradeDate);
    const isDailyLimitExceeded = existingDayTrades.length >= 2;

    // Trigger visual advisory toast and audio alert without blocking the user
    if (isRiskExceeded && isDailyLimitExceeded) {
      playDisciplineAlert('LIMIT_REACHED');
      setDemoToast(
        `ADVISORY WARNING: Trade recorded with ${tradeRisk.toFixed(1)}% risk and exceeds the 2 trades/day guideline (${existingDayTrades.length + 1} trades today).`
      );
    } else if (isRiskExceeded) {
      playDisciplineAlert('WARNING');
      setDemoToast(
        `ADVISORY WARNING: Trade recorded with ${tradeRisk.toFixed(1)}% risk (recommended threshold is 1.0%).`
      );
    } else if (isDailyLimitExceeded) {
      playDisciplineAlert('WARNING');
      setDemoToast(
        `ADVISORY WARNING: Trade recorded exceeding your 2 trades/day guideline (${existingDayTrades.length + 1} trades logged today).`
      );
    }

    setIsEntryModalOpen(false);

    const tradeWithAccount = { ...newTrade, accountId: activeAccount.id };
    await saveTrade(tradeWithAccount);
    const nextTrades = [tradeWithAccount, ...trades];
    setTrades(nextTrades);
    setLastSavedTime(getKarachiTime());

    // Update active account balance and equity with realized profit/loss
    const pnl = typeof newTrade.profitLoss === 'number'
      ? newTrade.profitLoss
      : typeof (newTrade as any).netProfitLoss === 'number'
      ? (newTrade as any).netProfitLoss
      : 0;
    const prevBal = activeAccount.currentBalance ?? activeAccount.initialBalance;
    const prevEquity = activeAccount.currentEquity ?? activeAccount.initialBalance;
    const nextBal = Number((prevBal + pnl).toFixed(2));
    const nextEq = Number((prevEquity + pnl).toFixed(2));

    const updatedAccount: AccountSettings = {
      ...activeAccount,
      currentBalance: nextBal,
      currentEquity: nextEq,
      updatedAt: new Date().toISOString(),
    };
    await saveAccount(updatedAccount);
    setActiveAccount(updatedAccount);
    setAccounts((prev) => prev.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)));

    // Calculate and trigger immediate Post-Trade Impact Guidance
    try {
      const impact = calculatePostTradeImpact(tradeWithAccount, updatedAccount, trades);
      setPostTradeImpactSummary(impact);
      setIsPostTradeModalOpen(true);
    } catch (err) {
      console.warn('Post-trade impact calculation notice:', err);
    }

    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }

    // Check Discipline Alerts & Trigger Web Audio Synthesizer
    const todayDate = getKarachiDate();
    const todayTrades = nextTrades.filter((t) => t.date === todayDate);
    const tradesTodayCount = todayTrades.length;
    const todayPnL = todayTrades.reduce(
      (acc, t) => acc + (typeof t.profitLoss === 'number' ? t.profitLoss : 0),
      0
    );
    const dailyLossLimitDollars =
      (activeAccount.initialBalance * (activeAccount.maxDailyLossPercent || 3)) / 100;
    const isDailyLossLimitHit = todayPnL <= -dailyLossLimitDollars;

    if (tradesTodayCount >= activeAccount.maxDailyTrades || isDailyLossLimitHit) {
      // Daily lockout alarm: max trades or daily loss limit reached!
      playDisciplineAlert('LIMIT_REACHED');
    } else if (newTrade.ruleViolation && newTrade.ruleViolation !== 'NONE') {
      // Rule violation warning buzzer
      playDisciplineAlert('WARNING');
    } else if (typeof newTrade.profitLoss === 'number' && newTrade.profitLoss < 0) {
      // Loss alert
      playDisciplineAlert('WARNING');
    } else {
      // Clean execution chime
      playDisciplineAlert('CHIME');
    }
  };

  const handleDeleteTrade = async (id: string) => {
    if (!activeAccount) return;

    if (
      currentUser &&
      currentUser.role !== 'DEVELOPER' &&
      !currentUser.isDeveloper &&
      (currentUser.subscriptionStatus === 'EXPIRED' ||
        currentUser.subscriptionStatus === 'SUSPENDED' ||
        currentUser.subscriptionStatus === 'PAYMENT_REQUIRED')
    ) {
      playDisciplineAlert('WARNING');
      setDemoToast(
        'WARNING: Trade modification is disabled for this account status.'
      );
      return;
    }

    await deleteTrade(id, activeAccount.id);
    const nextTrades = trades.filter((t) => t.id !== id);
    setTrades(nextTrades);
    setLastSavedTime(getKarachiTime());

    // Recalculate balance from all closed trades for data integrity
    const totalRealizedPnl = nextTrades
      .filter((t) => t.status !== 'OPEN')
      .reduce((acc, t) => acc + (typeof t.profitLoss === 'number' ? t.profitLoss : 0), 0);
    const updatedBal = Number((activeAccount.initialBalance + totalRealizedPnl).toFixed(2));
    const updatedAccount: AccountSettings = {
      ...activeAccount,
      currentBalance: updatedBal,
      currentEquity: updatedBal,
      updatedAt: new Date().toISOString(),
    };
    await saveAccount(updatedAccount);
    setActiveAccount(updatedAccount);
    setAccounts((prev) => prev.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)));

    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }
  };

  const handleUpdateTrade = async (updatedTrade: Trade) => {
    if (!activeAccount) return;
    await saveTrade(updatedTrade);
    const nextTrades = trades.map((t) => (t.id === updatedTrade.id ? updatedTrade : t));
    setTrades(nextTrades);
    setLastSavedTime(getKarachiTime());

    // Recalculate balance from all closed trades
    const totalRealizedPnl = nextTrades
      .filter((t) => t.status !== 'OPEN')
      .reduce((acc, t) => acc + (typeof t.profitLoss === 'number' ? t.profitLoss : 0), 0);
    const updatedBal = Number((activeAccount.initialBalance + totalRealizedPnl).toFixed(2));
    const updatedAccount: AccountSettings = {
      ...activeAccount,
      currentBalance: updatedBal,
      currentEquity: updatedBal,
      updatedAt: new Date().toISOString(),
    };
    await saveAccount(updatedAccount);
    setActiveAccount(updatedAccount);
    setAccounts((prev) => prev.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)));

    const token = getStoredToken();
    if (token && currentUser && currentUser.role !== 'DEVELOPER') {
      syncUserDataToServer(token);
    }
  };

  const handleSaveScreenshotImportedTrade = async (
    draftTrade: Trade,
    options?: { allowDuplicateOverride?: boolean }
  ) => {
    const targetAccount = activeAccount || accounts[0];
    if (!targetAccount) {
      return {
        ok: false,
        saved: false,
        error: 'No active trading account found.',
      };
    }

    if (
      currentUser &&
      currentUser.role !== 'DEVELOPER' &&
      !currentUser.isDeveloper &&
      (currentUser.subscriptionStatus === 'EXPIRED' ||
        currentUser.subscriptionStatus === 'SUSPENDED' ||
        currentUser.subscriptionStatus === 'PAYMENT_REQUIRED')
    ) {
      playDisciplineAlert('WARNING');
      return {
        ok: false,
        saved: false,
        error: 'Account subscription status is restricted from recording journal entries.',
      };
    }

    const token = getStoredToken();
    const canPersistToServer = Boolean(
      token &&
        currentUser &&
        (currentUser.isDeveloper ||
          currentUser.role === 'ADMIN' ||
          currentUser.subscriptionStatus === 'ACTIVE' ||
          currentUser.subscriptionStatus === 'LIFETIME')
    );

    const saveResult = await saveScreenshotTradeGuaranteed(draftTrade, {
      accountId: targetAccount.id,
      allowDuplicateOverride: options?.allowDuplicateOverride,
      token,
      canPersistToServer,
    });

    if (!saveResult.ok || !saveResult.saved || !saveResult.trade) {
      return saveResult;
    }

    const savedTrade = saveResult.trade;
    setTrades((prev) => [savedTrade, ...prev.filter((t) => t.id !== savedTrade.id)]);
    setLastSavedTime(getKarachiTime());

    if (savedTrade.status === 'CLOSED' && typeof savedTrade.profitLoss === 'number' && savedTrade.profitLoss !== 0) {
      const prevBal = targetAccount.currentBalance ?? targetAccount.initialBalance;
      const prevEq = targetAccount.currentEquity ?? targetAccount.initialBalance;
      const updatedAccount: AccountSettings = {
        ...targetAccount,
        currentBalance: Number((prevBal + savedTrade.profitLoss).toFixed(2)),
        currentEquity: Number((prevEq + savedTrade.profitLoss).toFixed(2)),
        updatedAt: new Date().toISOString(),
      };
      await saveAccount(updatedAccount);
      setActiveAccount(updatedAccount);
      setAccounts((prev) => prev.map((a) => (a.id === updatedAccount.id ? updatedAccount : a)));
    }

    playDisciplineAlert('CHIME');
    return saveResult;
  };

  // Meta5 Premium Terminal Auto-Log Handler
  const handleAutoLogMeta5Trade = useCallback(
    async (partialTrade: Partial<Trade>) => {
      const targetAccountId = activeAccount?.id || accounts[0]?.id || 'acc-default';
      const existing = partialTrade.instrument
        ? trades.find(
            (t) =>
              t.instrument === partialTrade.instrument &&
              t.direction === partialTrade.direction &&
              t.status === 'OPEN'
          )
        : null;

      if (existing && partialTrade.status === 'CLOSED') {
        const closedTrade: Trade = {
          ...existing,
          exitPrice: partialTrade.exitPrice || existing.exitPrice,
          profitLoss: partialTrade.profitLoss !== undefined ? partialTrade.profitLoss : existing.profitLoss,
          status: 'CLOSED',
          result: (partialTrade.profitLoss || 0) > 0 ? 'WIN' : (partialTrade.profitLoss || 0) < 0 ? 'LOSS' : 'BREAKEVEN',
          notes: partialTrade.notes || existing.notes,
        };
        await handleUpdateTrade(closedTrade);
      } else {
        const newTrade: Trade = {
          id: `trade-m5-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          accountId: targetAccountId,
          tradeNumber: trades.length + 1,
          date: partialTrade.date || new Date().toISOString().slice(0, 10),
          time: partialTrade.time || new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }),
          broker: partialTrade.broker || (activeAccount?.broker || 'Meta5 Terminal'),
          accountType: activeAccount?.accountType || 'DEMO',
          accountSize: activeAccount?.startingBalance || 10000,
          instrument: partialTrade.instrument || 'XAUUSD',
          direction: (partialTrade.direction as any) || 'BUY',
          timeframe: (partialTrade.timeframe as any) || 'M15',
          session: 'NEW_YORK',
          status: partialTrade.status || 'OPEN',
          result: partialTrade.result,
          entryPrice: partialTrade.entryPrice || 0,
          exitPrice: partialTrade.exitPrice || partialTrade.entryPrice || 0,
          stopLoss: partialTrade.stopLoss || 0,
          takeProfit: partialTrade.takeProfit || 0,
          lotSize: partialTrade.lotSize || 0.1,
          riskAmount: partialTrade.riskAmount || 100,
          profitLoss: partialTrade.profitLoss || 0,
          rMultiple: 0,
          pips: 0,
          strategy: partialTrade.strategy || 'Meta5 Direct Execution',
          htfTrend: 'BULLISH',
          ltfTrend: 'BULLISH',
          marketStructure: 'Consolidation',
          alignmentScore: {
            htfDirection: 25,
            marketStructure: 20,
            entryModel: 20,
            riskManagement: 20,
            newsCondition: 15,
            totalQuality: 100,
          },
          preEmotion: 'FOCUSED',
          postPsychology: {
            followedPlan: true,
            movedStopLoss: false,
            closedEarly: false,
            overtraded: false,
            revengeTraded: false,
            increasedLotSizeEmotionally: false,
          },
          ruleViolation: 'NONE',
          violatedRules: [],
          mistakeReason: 'None (Flawless)',
          grade: 'A',
          screenshots: {},
          notes: partialTrade.notes || 'Executed via Meta5 Premium Mobile Terminal',
        };
        await saveTrade(newTrade);
        setTrades((prev) => [newTrade, ...prev]);
        setLastSavedTime(getKarachiTime());
        const token = getStoredToken();
        if (token && currentUser && currentUser.role !== 'DEVELOPER') {
          syncUserDataToServer(token);
        }
      }
    },
    [activeAccount, accounts, trades, currentUser]
  );

  // Rules Handlers
  const handleToggleRule = async (id: string) => {
    if (!activeAccount) return;
    const nextRules = rules.map((r) => {
      if (r.id === id) {
        const nextActive = !r.isActive;
        return { ...r, isActive: nextActive, active: nextActive };
      }
      return r;
    });
    setRules(nextRules);
    await saveRulesForAccount(activeAccount.id, nextRules);
  };

  const handleSaveRule = async (rule: TradingRule) => {
    if (!activeAccount) return;
    const idx = rules.findIndex((r) => r.id === rule.id);
    let nextRules: TradingRule[];
    if (idx >= 0) {
      nextRules = [...rules];
      nextRules[idx] = { ...rule, accountId: activeAccount.id };
    } else {
      nextRules = [...rules, { ...rule, accountId: activeAccount.id }];
    }
    setRules(nextRules);
    await saveRulesForAccount(activeAccount.id, nextRules);
  };

  const handleAddRule = async (
    title: string,
    category: 'RISK' | 'EXECUTION' | 'PSYCHOLOGY',
    isHardRule: boolean,
    description?: string,
    severity?: 'MAJOR' | 'MINOR'
  ) => {
    if (!activeAccount) return;
    const newRule: TradingRule = {
      id: `rule-${Date.now()}`,
      accountId: activeAccount.id,
      title,
      description: description || '',
      category,
      severity: severity || (isHardRule ? 'MAJOR' : 'MINOR'),
      isHardRule,
      isActive: true,
      active: true,
      violationCount: 0,
    };
    const nextRules = [...rules, newRule];
    setRules(nextRules);
    await saveRulesForAccount(activeAccount.id, nextRules);
  };

  const handleDeleteRule = async (id: string) => {
    if (!activeAccount) return;
    const nextRules = rules.filter((r) => r.id !== id);
    setRules(nextRules);
    await saveRulesForAccount(activeAccount.id, nextRules);
  };

  // Goals Handlers
  const handleToggleGoal = async (id: string) => {
    if (!activeAccount) return;
    const nextGoals = goals.map((g) =>
      g.id === id
        ? {
            ...g,
            isCompleted: !g.isCompleted,
            current: !g.isCompleted ? g.target : 0,
          }
        : g
    );
    setGoals(nextGoals);
    await saveGoalsForAccount(activeAccount.id, nextGoals);
  };

  const handleAddGoal = async (title: string, target: number, unit: string) => {
    if (!activeAccount) return;
    const newGoal: TradingGoal = {
      id: `goal-${Date.now()}`,
      accountId: activeAccount.id,
      title,
      target,
      current: 0,
      unit,
      category: 'PROCESS',
      isCompleted: false,
    };
    const nextGoals = [...goals, newGoal];
    setGoals(nextGoals);
    await saveGoalsForAccount(activeAccount.id, nextGoals);
  };

  const handleDeleteGoal = async (id: string) => {
    if (!activeAccount) return;
    const nextGoals = goals.filter((g) => g.id !== id);
    setGoals(nextGoals);
    await saveGoalsForAccount(activeAccount.id, nextGoals);
  };

  // Derived dashboard metrics
  const metrics = activeAccount
    ? calculateDashboardMetrics(trades, activeAccount)
    : calculateDashboardMetrics([], {
        id: 'temp',
        traderName: 'TRADER',
        accountName: 'Loading',
        accountType: 'PERSONAL_LIVE',
        initialBalance: 0,
        currentBalance: 0,
        currentEquity: 0,
        currency: 'USD',
        maxDailyLossPercent: 2,
        maxDrawdownPercent: 5,
        maxRiskPerTradePercent: 1,
        maxDailyTrades: 2,
        broker: '',
      });

  // Keep activeAccount financial balance synchronized with calculated metrics balance
  useEffect(() => {
    if (activeAccount && metrics && typeof metrics.accountBalance === 'number' && metrics.accountBalance > 0) {
      if (Math.abs((activeAccount.currentBalance || 0) - metrics.accountBalance) > 0.001) {
        const synced: AccountSettings = {
          ...activeAccount,
          currentBalance: metrics.accountBalance,
          currentEquity: metrics.currentEquity,
        };
        setActiveAccount(synced);
        setAccounts((prev) => prev.map((a) => (a.id === synced.id ? synced : a)));
        saveAccount(synced).catch(() => {});
      }
    }
  }, [metrics.accountBalance, metrics.currentEquity, activeAccount?.id]);

  // App Loading Spinner
  if (splashHold) return <IqbalSplash ready={!isLoading} onDone={endSplash} />;
  if (isLoading) {
    return <div className="min-h-screen bg-[#02030a] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-cyan-400" aria-label="Loading" /></div>;
  }

  const handleLogout = () => {
          logoutUser();
          try {
            localStorage.removeItem('primepipfx_demo_mode');
            localStorage.removeItem('primepipfx_session_token');
            localStorage.removeItem('primepipfx_user_profile');
          } catch {}
          setCurrentUser(null);
          setIsDemoMode(false);
          setGateDismissed(false);
          setIsLoginModalOpen(false);
          setActiveAccount(null);
          setAccounts([]);
          setTrades([]);
          setRules([]);
          setGoals([]);
        };

  const subscriptionEl = isSubscriptionModalOpen
    ? createPortal(
      <div className="fixed inset-0 z-[100002] flex items-center justify-center bg-black/80 backdrop-blur-sm overflow-y-auto p-4 animate-in fade-in duration-150">
        <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl overflow-y-auto p-4 sm:p-6 animate-in zoom-in-95 duration-150">
          <SubscriptionPage
            currentUser={currentUser}
            onClose={() => setIsSubscriptionModalOpen(false)}
            onOpenLogin={() => {
              setIsSubscriptionModalOpen(false);
              if (currentUser || isDemoMode) setIsLoginModalOpen(true); // on the login screen, closing the plan reveals the sign-in form
            }}
            onContinueDemo={() => { setIsSubscriptionModalOpen(false); void handleEnterDemoMode(); }}
          />
        </div>
      </div>,
      document.body
        )
    : null;

  // ── Access model: only a paid subscription gives full access. Everyone else is limited to the demo. ──
  const isUnpaidUser = !!currentUser && !hasFullAccess(currentUser);
  const gateEl = isUnpaidUser && !gateDismissed ? (
    <SubscriptionGateModal
      user={currentUser}
      isOpen={true}
      onClose={() => { void handleEnterDemoMode(); }}
      onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
      onSwitchAccount={handleLogout}
      onContinueDemo={() => { void handleEnterDemoMode(); }}
    />
  ) : null;

  // Sign-in screen opened from anywhere ("Sign in to existing account" etc.). Rendered on document.body and
  // included in every early-return screen too — before, it only existed inside the dashboard, so the button did nothing elsewhere.
  const loginModalEl = isLoginModalOpen ? createPortal(
    <FirstOpenLoginScreen
      isModal={true}
      onClose={() => setIsLoginModalOpen(false)}
      onLoginSuccess={(...a: any[]) => { setIsLoginModalOpen(false); return (handleAuthenticatedUser as any)(...a); }}
      onExploreDemo={() => setIsLoginModalOpen(false)}
      onOpenSubscription={() => {
        setIsLoginModalOpen(false);
        setIsSubscriptionModalOpen(true);
      }}
    />,
    document.body
  ) : null;

  // Section 1: FIRST-OPEN LOGIN SCREEN
  // When the application is opened for the first time, immediately display the Login screen.
  // Do not open the Dashboard before authentication.
  if (!currentUser && !isDemoMode) {
    return (
      <>
        <FirstOpenLoginScreen
          onLoginSuccess={handleAuthenticatedUser}
          onExploreDemo={handleEnterDemoMode}
          onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
        />
        {subscriptionEl}
      </>
    );
  }

  // Signed in but not paid: "Payment Verification Required" first. Continue-with-Demo / close opens a restricted demo workspace.
  if (isUnpaidUser && !gateDismissed) {
    return (
      <div className="prime-command-shell w-full min-h-screen text-slate-100 flex items-center justify-center">
        {gateEl}
        {subscriptionEl}
        {loginModalEl}
      </div>
    );
  }

  // If no account exists yet, force Onboarding for paid users; unpaid users get the demo workspace instead.
  if (!activeAccount || accounts.length === 0) {
    if (isUnpaidUser || isDemoMode) {
      return (
        <div className="prime-command-shell w-full min-h-screen text-slate-100 flex items-center justify-center text-xs font-mono-code text-slate-400">
          Opening your demo workspace…
          {subscriptionEl}
          {loginModalEl}
        </div>
      );
    }
    return (
      <>
        <AccountOnboardingModal
          onAccountCreated={handleAccountCreated}
          onExploreDemo={() => handleEnterDemoMode({ quickStart: true })}
          onOpenSignIn={() => {
            setIsDemoMode(false);
            setIsLoginModalOpen(true);
          }}
          onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
        />
        {loginModalEl}
        {subscriptionEl}
      </>
    );
  }


  return (
    <div className="prime-command-shell w-full max-w-full min-h-screen text-slate-100 flex flex-col selection:bg-blue-500/30 selection:text-cyan-200 relative overflow-x-clip">
      <CommunicationNotifications currentUser={currentUser} onOpenCommunication={() => setActiveTab('COMMUNITY')} onOpenSubscription={() => setIsSubscriptionModalOpen(true)} />
      {sessionChecked && currentUser && !isUserAdmin(currentUser) && !(currentUser.province && currentUser.city) && !popupSeen(`loc:${currentUser.id}`) && (
        <LocationPromptModal user={currentUser} onSaved={(u) => { markPopup(`loc:${u.id}`); setCurrentUser(u); }} />
      )}

      {/* 4-Side Animated Laser Perimeter Frame */}
      

      {/* Top Prismatic Ambient Theme Optical Ribbon */}

      {/* Global Animated Background Elements with Calibrated Clean Cyber Atmosphere */}
      <div className="fixed inset-0 pointer-events-none z-0" style={{ background: 'radial-gradient(circle at 18% 30%, rgba(14, 165, 233, 0.05), transparent 45%), radial-gradient(circle at 82% 25%, rgba(168, 85, 247, 0.04), transparent 45%), radial-gradient(circle at 50% 85%, rgba(16, 185, 129, 0.03), transparent 55%)' }}></div>
      <div className="fixed inset-0 pointer-events-none z-0 opacity-15" style={{ backgroundImage: 'linear-gradient(rgba(255, 255, 255, 0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.02) 1px, transparent 1px)', backgroundSize: '30px 30px' }}></div>

      {/* Navigation HUD Header */}
      <StaticStars />
      {newEraOpen && currentUser && <NewEraWelcome name={welcomeName(currentUser)} onEnter={() => { markNewEraSeen(currentUser.id); setNewEraOpen(false); }} onFounder={() => { markNewEraSeen(currentUser.id); setNewEraOpen(false); setFounderMin(false); setFounderOpen(true); }} />}
      {founderOpen && <React.Suspense fallback={null}><FounderExperienceModal isOpen isMinimized={founderMin} onClose={() => { setFounderOpen(false); setFounderMin(false); }} onMinimize={() => setFounderMin(true)} onReopen={() => setFounderMin(false)} /></React.Suspense>}
      {currentUser && !isDemoMode && <StudentRecorder />}
      <SecurityWarningModal userId={currentUser && !isUserAdmin(currentUser) ? currentUser.id : undefined} />
      <Header
        activeTab={activeTab as any}
        onSelectTab={handleSelectTab}
        account={activeAccount}
        tradesToday={metrics.tradesToday}
        maxDailyTrades={activeAccount.maxDailyTrades}
        overallScore={metrics.performanceScores.overallTradingScore}
        lastSavedTime={lastSavedTime}
        isDemoMode={isDemoMode}
        onOpenNewTrade={() => {
          setIsEntryModalOpen(true);
        }}
        onOpenAccountManager={() => setIsAccountManagerOpen(true)}
        onOpenCreateAccount={() => setIsCreateAccountWizardOpen(true)}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onLogout={handleLogout}
        onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
        onOpenAdmin={() => {
          if (currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER' || currentUser?.isDeveloper) {
            setActiveTab('ADMIN');
          } else {
            setIsLoginModalOpen(true);
          }
        }}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenTraderProfile={() => setIsTraderProfileOpen(true)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenAppearance={() => setIsAppearanceOpen(true)}
        onOpenAllCategories={() => setIsAllCategoriesOpen(true)}
      />

      {/* SBT Indicator announcement — top of the app for everyone (logged in or demo) */}
      <SbtIndicatorBanner persistClose={hasFullAccess(currentUser)} />

      {/* Early-bird lifetime offer ($50 until 1 Dec 2026) with a live countdown — shown after sign-in to anyone without full access */}
      {currentUser && !hasFullAccess(currentUser) && isLifetimeOfferActive() && <LifetimeOfferCountdown variant="bar" />}

      {/* 30-minute free trial countdown, then a one-time review prompt */}
      {trialActive && (
        <TrialBanner user={currentUser} onExpire={handleTrialExpired} onSubscribe={() => setIsSubscriptionModalOpen(true)} />
      )}
      {currentUser?.trialDenied && !currentUser?.trialEndsAt && !hasFullAccess(currentUser) && (
        <div data-testid="trial-denied" className="relative z-10 border-b border-amber-400/30 bg-amber-950/60 px-3 py-2 text-center text-[12px] text-amber-100">
          The free 30-minute trial has already been used on this network or device, so this account starts in demo mode.{' '}
          <button type="button" onClick={() => setIsSubscriptionModalOpen(true)} className="font-bold underline cursor-pointer">Subscribe to unlock everything</button>
        </div>
      )}
      {showTrialReview && (
        <TrialReviewModal user={currentUser} onClose={closeTrialReview} onSubscribe={() => { closeTrialReview(); setIsSubscriptionModalOpen(true); }} />
      )}

      {/* Demo notice: the demo is limited; the only way to unlock everything is the subscription */}
      {isDemoMode && (
        <div data-testid="demo-banner" className="relative z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-b border-cyan-500/25 bg-slate-950/90 px-3 py-2 text-center text-[11px] font-mono-code text-slate-300">
          <span className="inline-flex items-center gap-2 font-bold text-cyan-300">
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" /> DEMO — limited access
          </span>
          <span className="hidden text-slate-400 sm:inline">Unlock every category with the subscription:</span>
          <span className="font-bold text-amber-300">{planPriceShort()}</span>
          <div className="flex items-center gap-2">
            {!currentUser && (
              <button type="button" onClick={() => setIsLoginModalOpen(true)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-200 hover:bg-slate-800">
                Sign in
              </button>
            )}
            <button type="button" onClick={() => setIsSubscriptionModalOpen(true)} className="rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-950 hover:from-amber-400 hover:to-yellow-300">
              Subscribe
            </button>
          </div>
        </div>
      )}

      {/* Warning / Advisory Alert Toast */}
      {demoToast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 max-w-md bg-slate-900/95 border border-amber-500/40 p-4 shadow-2xl rounded-xl text-xs font-mono-code text-slate-200 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 backdrop-blur-md">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="font-bold font-military text-amber-400 text-xs tracking-wider flex items-center gap-1.5">
                <span>SYSTEM WARNING</span>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              </div>
              <button
                onClick={() => setDemoToast(null)}
                className="text-slate-400 hover:text-slate-200 transition p-0.5 rounded cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-slate-300 text-[11px] leading-relaxed">{demoToast}</p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => setDemoToast(null)}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-medium transition cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {!isLightweight && <CommandCenterAtmosphere account={activeAccount} metrics={metrics} currentUser={currentUser} activeTab={activeTab} />}

      {/* Cinematic pro-level command atmosphere inspired by the supplied interface references */}

      {/* Main Content Area */}
      <main
        ref={mainContainerRef}
        className={`flex-1 w-full mx-auto px-2 sm:px-6 pt-1 sm:pt-3 pb-4 overflow-x-clip focus:outline-none ${
          activeTab === 'FUNDAMENTAL_INDICATORS'
            ? 'max-w-[1750px]'
            : activeTab === 'FREEHAND_WORKSPACE'
            ? 'max-w-none w-full px-1 sm:px-3'
            : 'max-w-7xl'
        }`}
      >
        <React.Suspense fallback={<TabFallback />}>
        {activeTab === 'DASHBOARD' && <div className="mb-4 empty:hidden"><DisciplineGuard trades={trades} /></div>}
        {activeTab === 'DASHBOARD' && (
          <MainDashboard
            metrics={metrics}
            account={activeAccount}
            trades={trades}
            currentUser={currentUser}
            isDemoMode={isDemoMode}
            onOpenNewTrade={(prefill) => {
              if (prefill) {
                setPrefilledTradeData(prefill);
              }
              setIsEntryModalOpen(true);
            }}
            onNavigateToTab={(tab) => handleSelectTab(tab)}
            onOpenAccountModal={() => setIsAccountManagerOpen(true)}
            onOpenTraderProfile={() => setIsTraderProfileOpen(true)}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            onUpdateAccount={handleUpdateAccount}
          />
        )}

        {activeTab === 'PRE_TRADE_PLAN' && (
          <PreTradePlan
            account={activeAccount}
            rules={rules}
            trades={trades}
            onSaveTrade={handleSaveTrade}
            onNavigateToJournal={() => setActiveTab('JOURNAL')}
            onNavigateToLotSize={() => setActiveTab('LOT_SIZE')}
            onNavigateToCalendar={() => setActiveTab('FUNDAMENTAL_CALENDAR')}
            onNavigateToCot={() => {
              setActiveTab('FUNDAMENTAL_INDICATORS');
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('primepipfx_open_fundamental_tab', { detail: { tab: 'COT_REPORT' } }));
              }, 50);
            }}
          />
        )}

        {activeTab === 'PRIME_TUTOR' && <StudentTutor />}
        {activeTab === 'PRIME_AGENT' && (currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER') && <PrimeAgent />}

        {activeTab === 'SBT_MODELS' && (
          <SbtModelsHub />
        )}

        {activeTab === 'FUNDAMENTAL_CALENDAR' && (
          <FundamentalCalendar />
        )}

        {activeTab === 'FUNDAMENTAL_INDICATORS' && (
          <FundamentalIndicators
            currentUser={currentUser}
            isDemoMode={isDemoMode}
            onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
          />
        )}

        {activeTab === 'SITUATION_SAVER' && (
          <SituationSaver
            activeAccount={activeAccount}
            onOpenNewTrade={(prefill) => {
              if (prefill) setPrefilledTradeData(prefill);
              setIsEntryModalOpen(true);
            }}
            onNavigateTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'PAIR_SAVER' && (
          <PairSaver
            onOpenNewTrade={(prefill) => {
              if (prefill) setPrefilledTradeData(prefill);
              setIsEntryModalOpen(true);
            }}
            onNavigateTab={(tab) => handleSelectTab(tab)}
            onOpenCurrencyWorkspace={() => {
              handleSelectTab('FUNDAMENTAL_INDICATORS');
            }}
            onSaveSituationForPair={() => {
              handleSelectTab('SITUATION_SAVER');
            }}
          />
        )}

        {activeTab === 'FREEHAND_WORKSPACE' && (
          <FreehandWorkspace
            userKey={currentUser?.id || currentUser?.email || 'guest'}
            onNavigateTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'PRO_LEARNING' && (
          <LearningHub onNavigateTab={(tab) => handleSelectTab(tab)} />
        )}

        {/* TRADER COMMUNITY FEED — locked for everyone (admins included) until launch */}
        {activeTab === 'COMMUNITY' && (
          <div className="max-w-2xl mx-auto mt-10 rounded-3xl p-[1px] bg-gradient-to-br from-cyan-500/40 via-violet-500/30 to-amber-400/40">
            <div className="rounded-[23px] bg-[#070b14] px-6 py-10 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-violet-500/30">
                <Lock className="w-6 h-6 text-white" />
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-1 rounded-full border border-amber-400/50 bg-amber-500/10 text-amber-200">Coming soon</div>
              <h2 className="mt-3 text-2xl font-extrabold text-slate-50">Trader Community Feed</h2>
              <p className="mt-2 text-[13px] text-slate-400 leading-relaxed">Friends, private messages, groups, voice &amp; video calls and the Hub are being prepared for launch. This section is locked for everyone until it is ready.</p>
            </div>
          </div>
        )}

        {activeTab === 'BOOK_SESSION' && (
          <BookSessionView
            currentUser={currentUser}
            onOpenLogin={() => setIsLoginModalOpen(true)}
          />
        )}

        {activeTab === 'JOURNAL' && (
          <TradeJournal
            trades={trades}
            onOpenNewTrade={() => {
              setIsScreenshotImportModalOpen(false);
              setIsEntryModalOpen(true);
            }}
            onOpenScreenshotImport={() => {
              setIsScreenshotImportModalOpen(true);
              setIsEntryModalOpen(true);
            }}
            onDeleteTrade={handleDeleteTrade}
            onUpdateTrade={handleUpdateTrade}
            currency={activeAccount?.currency || 'USD'}
          />
        )}

        {activeTab === 'LOT_SIZE' && (
          <LotSizeCalculator
            accountBalance={activeAccount?.currentBalance ?? 0}
            currency={activeAccount?.currency || 'USD'}
          />
        )}

        {activeTab === 'ADMIN' && (
          <DeveloperAdminPanel
            currentUser={currentUser || undefined}
            onClose={() => setActiveTab('DASHBOARD')}
            onUserUpdated={() => {
              verifyCurrentSession().then((u) => {
                if (u) setCurrentUser(u);
              });
            }}
          />
        )}

        {activeTab === 'PERFORMANCE' && <div className="mb-6"><TraderDnaPanel trades={trades} /></div>}
        {activeTab === 'PERFORMANCE' && (
          <PerformanceLab
            trades={trades}
            account={activeAccount}
            onOpenNewTrade={() => setIsEntryModalOpen(true)}
            onNavigateToTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'RESEARCH' && (
          <TradingResearchCenter />
        )}

        {activeTab === 'SIGNALS' && (
          <PremiumSignalsHub
            isAdmin={isUserAdmin(currentUser)}
            currentUser={currentUser}
            onSelectSignalForTrade={(signal) => {
              setPrefilledTradeData({
                instrument: signal.pair.replace('/', ''),
                type: signal.direction,
                entryPrice: signal.entryPrice,
                stopLoss: signal.stopLoss,
                takeProfit: signal.takeProfit1,
                riskAmount: ((activeAccount?.currentBalance || 10000) * (signal.recommendedRiskPercent || 1.0)) / 100,
                notes: `Signal: ${signal.strategyNotes}`,
              });
              setIsEntryModalOpen(true);
            }}
          />
        )}

        {activeTab === 'PRO_TRADING' && (
          <TabErrorBoundary tabName="Premium TradingView">
            <ProTradingView
              onOpenNewTrade={() => setIsEntryModalOpen(true)}
              currentUser={currentUser}
              isDemoMode={isDemoMode}
              activeAccount={activeAccount}
              trades={trades}
              onAutoLogTradeToJournal={handleAutoLogMeta5Trade}
              onUpdateAccount={handleUpdateAccount}
              onNavigateToJournal={() => handleSelectTab('JOURNAL')}
              onRequireSubscription={() => {
                setIsSubscriptionModalOpen(true);
              }}
              onNavigateToFundamental={() => handleSelectTab('FUNDAMENTAL_INDICATORS')}
            />
          </TabErrorBoundary>
        )}

        {(activeTab === 'BACKTESTING' || activeTab === 'BACKTEST_REPLAY') && (
          <TabErrorBoundary tabName="Backtesting">
            <BacktestingSuite
              activeAccount={activeAccount}
              onAutoLogTrade={handleAutoLogMeta5Trade}
              onNavigateToJournal={() => handleSelectTab('JOURNAL')}
            />
          </TabErrorBoundary>
        )}

        {activeTab === 'CHART_ANALYSIS' && (
          <TabErrorBoundary tabName="Unlimited Chart Analysis">
            <UnlimitedChartAnalysis
              activeAccount={activeAccount}
              onOpenNewTrade={(prefill) => {
                if (prefill) setPrefilledTradeData(prefill);
                setIsEntryModalOpen(true);
              }}
              onNavigateToTab={(tab) => handleSelectTab(tab as any)}
            />
          </TabErrorBoundary>
        )}

        {mt5Visited && (!isLightweight || activeTab === 'META5_PREMIUM') && (
          /* Keep the MT5 terminal mounted AND rendering while other tabs are open: display:none
             froze its charts (feed kept running but the canvas stopped), so instead it is parked
             invisible and inert at full size, and snaps back live when the tab returns. */
          <div className={activeTab === 'META5_PREMIUM' ? '' : 'fixed top-0 left-0 w-screen h-[100dvh] overflow-hidden invisible pointer-events-none -z-50'} aria-hidden={activeTab !== 'META5_PREMIUM'}>
            <MetaTrader5Terminal />
          </div>
        )}

        {(activeTab === 'DAILY_DEV' || activeTab === 'IMPROVEMENT') && (
          <PersonalImprovementHub
            account={activeAccount}
            trades={trades}
            metrics={metrics}
            onOpenNewTrade={() => setIsEntryModalOpen(true)}
            onNavigateToTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'COMPOUNDING' && (
          <CompoundingEngine
            account={activeAccount}
            trades={trades}
          />
        )}

        {activeTab === 'REPORTS' && (
          <PerformanceLab
            trades={trades}
            account={activeAccount}
            onOpenNewTrade={() => setIsEntryModalOpen(true)}
          />
        )}

        {activeTab === 'PSYCHOLOGY' && (
          hasFullAccess(currentUser) ? (
            <div className="space-y-6">
            <TraderDnaPanel trades={trades} />
            <PsychologyCenter
              trades={trades}
              account={activeAccount}
              currentUser={currentUser}
              onUpdateTrade={handleSaveTrade}
              onOpenNewTrade={() => setIsEntryModalOpen(true)}
              onClose={() => setActiveTab('DASHBOARD')}
            />
            </div>
          ) : (
            <div className="max-w-2xl mx-auto my-12 p-8 rounded-3xl bg-slate-950/90 border border-amber-500/40 shadow-2xl space-y-6 text-center font-mono-code backdrop-blur-xl animate-in fade-in">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-inner">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-military font-bold text-white tracking-wide uppercase">
                  Psychological Command Center Locked
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                  For users without an active subscription, the Psychological Center is locked. Subscribe to unlock real-time tilt monitoring, cognitive bias audits, and mental discipline tools.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSubscriptionModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-military font-bold text-xs uppercase cursor-pointer hover:from-amber-400 hover:to-yellow-300 shadow-lg shadow-amber-500/20"
                >
                  Unlock Access (${PRICE_STANDARD})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('DASHBOARD')}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-military font-bold text-xs uppercase cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            </div>
          )
        )}

        {activeTab === 'MOTIVATION' && <MotivationHub />}

        {activeTab === 'CALMING_TOOLS' && (
          <CalmingSuiteMaster
            trades={trades}
            userId={currentUser?.id}
            onNavigateToTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'RISK' && (
          <RiskCenter
            account={activeAccount}
            onUpdateAccount={handleUpdateAccount}
            rules={rules}
            onToggleRule={handleToggleRule}
            onAddRule={handleAddRule}
            onSaveRule={handleSaveRule}
            onDeleteRule={handleDeleteRule}
            metrics={metrics}
            trades={trades}
            defaultInstrument={selectedInstrument}
            onInstrumentChange={setSelectedInstrument}
            onNavigateToTab={(tab) => handleSelectTab(tab)}
          />
        )}

        {activeTab === 'STRATEGIES' && (
          <AiTradingCoach trades={trades} account={activeAccount} />
        )}

        {activeTab === 'AI_COACH' && (
          <AiTradingCoach trades={trades} account={activeAccount} />
        )}

        {activeTab === 'GOALS' && (
          <GoalsProgress
            goals={goals}
            onToggleGoal={handleToggleGoal}
            onAddGoal={handleAddGoal}
            onDeleteGoal={handleDeleteGoal}
            trades={trades}
            account={activeAccount || undefined}
            onUpdateAccount={handleUpdateAccount}
          />
        )}

        {(activeTab === 'SUBSCRIPTION' || activeTab === 'REFERRALS') && (
          <SubscriptionPage
            currentUser={currentUser}
            onClose={() => setActiveTab('DASHBOARD')}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            onContinueDemo={handleEnterDemoMode}
          />
        )}

        </React.Suspense>

        {/* Secondary Bottom Process Goal Link */}
        {activeTab !== 'GOALS' && activeTab !== 'FREEHAND_WORKSPACE' && (
          <div className="border-t border-slate-800/80 bg-slate-950/60 py-3 px-6 text-center text-xs font-mono-code text-slate-400 mt-6 mb-4">
            <span>PROCESS OVER OUTCOME • </span>
            <button
              onClick={() => setActiveTab('GOALS')}
              className="text-cyan-400 hover:underline font-bold cursor-pointer"
            >
              VIEW PROCESS DISCIPLINE GOALS ({goals.filter((g) => g.isCompleted).length}/{goals.length} ACTIVE)
            </button>
          </div>
        )}

        {activeTab !== 'FREEHAND_WORKSPACE' && (
          <div className="w-full pb-14 md:pb-0">
            <AppFooter onOpenReviews={() => setIsReviewsOpen(true)} />
          </div>
        )}
      </main>

      {/* Native Mobile Bottom App Bar (Sticky Thumb Navigation for Modern Phones) */}
      {isNotificationsOpen && (
        <NotificationsPanel
          onClose={() => setIsNotificationsOpen(false)}
          onNavigate={(link) => {
            if (link === "/community") handleSelectTab("COMMUNITY");
            else if (link === "/trade") handleSelectTab("DASHBOARD");
            else console.log("Navigate to", link);
          }}
        />
      )}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenNewTrade={() => {
          setIsEntryModalOpen(true);
        }}
        currentUser={currentUser}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
        onOpenAllCategories={() => setIsAllCategoriesOpen(true)}
        isDemoMode={isDemoMode}
        onLogout={currentUser ? handleLogout : undefined}
      />

      {/* All 21 Categories Directory Modal */}
      <AllCategoriesModal
        isOpen={isAllCategoriesOpen}
        onLogout={currentUser ? handleLogout : undefined}
        onClose={() => setIsAllCategoriesOpen(false)}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setIsAllCategoriesOpen(false);
          handleSelectTab(tab);
        }}
        currentUser={currentUser}
        isDemoMode={isDemoMode}
        onOpenSubscription={() => setIsSubscriptionModalOpen(true)}
      />

      <AppearanceControls isOpen={isAppearanceOpen} onClose={() => setIsAppearanceOpen(false)} />

      {/* Unified Trade Entry & TradingView Screenshot Import Modal */}
      {isEntryModalOpen && <DisciplineToast trades={trades} />}
      {isEntryModalOpen && (
        <TradeEntryModal
          isOpen={isEntryModalOpen}
          onClose={() => {
            setIsEntryModalOpen(false);
            setIsScreenshotImportModalOpen(false);
            setPrefilledTradeData(null);
          }}
          onSaveTrade={handleSaveTrade}
          onSaveScreenshotTrade={handleSaveScreenshotImportedTrade}
          rules={rules}
          account={activeAccount}
          tradeCount={trades.length}
          existingTrades={trades}
          initialInstrument={selectedInstrument}
          onInstrumentChange={setSelectedInstrument}
          onOpenPreTradePlan={() => {
            setIsEntryModalOpen(false);
            setIsScreenshotImportModalOpen(false);
            setPrefilledTradeData(null);
            handleSelectTab('PRE_TRADE_PLAN');
          }}
          prefilledTradeData={prefilledTradeData}
          authToken={getStoredToken()}
          autoFocusScreenshotUpload={isScreenshotImportModalOpen}
        />
      )}

      {/* Account Manager Modal */}
      {isAccountManagerOpen && (
        <AccountManagerModal
          isOpen={isAccountManagerOpen}
          onClose={() => setIsAccountManagerOpen(false)}
          accounts={accounts}
          activeAccount={activeAccount}
          onSelectAccount={handleSelectAccount}
          onCreateAccount={handleAccountCreated}
          onUpdateAccount={handleUpdateAccount}
          onDeleteAccount={handleDeleteAccount}
        />
      )}

      {/* Data Backup & Restore Modal */}
      {isBackupModalOpen && (
        <DataBackupModal
          isOpen={isBackupModalOpen}
          onClose={() => setIsBackupModalOpen(false)}
          onDataRestored={initApp}
          accountsCount={accounts.length}
          tradesCount={trades.length}
          activeAccount={activeAccount}
          trades={trades}
        />
      )}

      {/* The account wizard is NOT rendered here: it is a full-page block, so inside the app shell it appeared under every tab.
          Account creation opens as an overlay (isCreateAccountWizardOpen) from Wallet / Accounts, and the first-time gate renders it above. */}

      {/* User Login Modal - Renders authentic first screen in modal mode */}
      {/* Rendered on document.body: inside the app shell it could end up underneath the header / off-screen. */}
      {loginModalEl}

      {subscriptionEl}
      {(currentUser?.role === 'ADMIN' || currentUser?.role === 'DEVELOPER' || currentUser?.isDeveloper)
        ? <LiveDock role="owner" userId={currentUser?.id} userName={currentUser?.name || currentUser?.username} hidden={activeTab === 'PRIME_AGENT'} onOpen={() => setActiveTab('PRIME_AGENT')} />
        : (currentUser || isDemoMode) && <LiveDock role="student" userId={currentUser?.id} userName={currentUser?.name || currentUser?.username} locked={!hasFullAccess(currentUser)} onLocked={() => setIsSubscriptionModalOpen(true)} />}
      <ChartStage />
      <BuildStage />

      {/* Automated Trade Limit & Loss Alert System */}
      <TradeLimitAlertSystem
        account={activeAccount}
        metrics={metrics}
        trades={trades}
        onNavigateToTab={(tab) => setActiveTab(tab)}
      />

      {/* User Profile & Identity Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        user={currentUser}
        onUpdateUser={(updated) => {
          setCurrentUser(updated);
        }}
        onStartWalkthrough={() => setIsStudentOnboardingOpen(true)}
        onOpenCreateAccount={() => setIsCreateAccountWizardOpen(true)}
      />

      {/* Student Guided Walkthrough / Onboarding Modal */}
      {currentUser && (
        <OnboardingModal
          isOpen={isStudentOnboardingOpen}
          user={currentUser}
          onClose={() => setIsStudentOnboardingOpen(false)}
          onComplete={(updated) => {
            setCurrentUser(updated);
            setIsStudentOnboardingOpen(false);
          }}
        />
      )}

      {/* Trader Experience Profile Modal */}
      {isTraderProfileOpen && (
        <TraderExperienceProfileModal
          currentUser={currentUser || undefined}
          onClose={() => setIsTraderProfileOpen(false)}
        />
      )}

      {/* Locked Category Demo Guard Modal with Category Summary and Subscription Prompt */}
      {lockedCategoryModal && (
        <LockedCategoryModal
          summary={lockedCategoryModal}
          onClose={() => setLockedCategoryModal(null)}
          onOpenSubscription={() => {
            setLockedCategoryModal(null);
            setIsSubscriptionModalOpen(true);
          }}
          onExploreDemo={handleEnterDemoMode}
        />
      )}
      {/* Post-Trade Real-Time Risk Guidance Modal */}
      {isPostTradeModalOpen && postTradeImpactSummary && activeAccount && (
        <PostTradeGuidanceModal
          isOpen={isPostTradeModalOpen}
          onClose={() => setIsPostTradeModalOpen(false)}
          summary={postTradeImpactSummary}
          account={activeAccount}
          onOpenJournal={() => setActiveTab('JOURNAL')}
          onOpenRiskCommand={() => setActiveTab('RISK')}
        />
      )}

      {/* Standalone Create Account Wizard Modal (Fund Account, Personal Account, Cent, Demo) */}
      {isCreateAccountWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="w-full max-w-4xl my-auto">
            <CreateAccountWizard
              onAccountCreated={(newAcc) => {
                handleAccountCreated(newAcc);
                setIsCreateAccountWizardOpen(false);
              }}
              onCancel={() => {
                if (!activeAccount) {
                  handleEnterDemoMode({ quickStart: true });
                }
                setIsCreateAccountWizardOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Community Ratings & Reviews Modal */}
      {isReviewsOpen && <CommunityReviewsModal
        isOpen={isReviewsOpen}
        onClose={() => setIsReviewsOpen(false)}
        currentUser={currentUser}
      />}

    </div>
  );
}
