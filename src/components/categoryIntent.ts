// Import code only. Actual page and data access still go through navigation guards.
const loaders: Record<string, () => Promise<unknown>> = {
  WALLET: () => import('./wallet/WalletHub'),
  DASHBOARD: () => import('./MainDashboard'),
  JOURNAL: () => import('./TradeJournal'),
  PERFORMANCE: () => import('./PerformanceLab'),
  RESEARCH: () => import('./TradingResearchCenter'),
  SIGNALS: () => import('./PremiumSignalsHub'),
  LOT_SIZE: () => import('./LotSizeCalculator'),
  DAILY_DEV: () => import('./PersonalImprovementHub'),
  COMPOUNDING: () => import('./CompoundingEngine'),
  PSYCHOLOGY: () => import('./PsychologyCenter'),
  CALMING_TOOLS: () => import('./calming/CalmingSuiteMaster'),
  MOTIVATION: () => import('./motivation/MotivationHub'),
  FUNDAMENTAL_CALENDAR: () => import('./FundamentalCalendar'),
  FUNDAMENTAL_INDICATORS: () => import('./FundamentalIndicators'),
  FREEHAND_WORKSPACE: () => import('./FreehandWorkspace'),
  PRE_TRADE_PLAN: () => import('./PreTradePlan'),
  SBT_MODELS: () => import('./sbt/SbtModelsHub'),
  COMMUNITY: () => import('./CommunityChat'),
  BOOK_SESSION: () => import('./BookSessionView'),
  PRO_LEARNING: () => import('./learning/LearningHub'),
  PRO_TRADING: () => Promise.all([import('./ProTradingView'), import('./pine/PineMainChart')]),
  BACKTEST_REPLAY: () => import('./backtest/BacktestingReplayPro'),
  BACKTESTING: () => Promise.all([import('./backtest/BacktestingSuite'), import('./pine/PineMainChart')]),
  CHART_ANALYSIS: () => import('./chartAnalysis/UnlimitedChartAnalysis'),
  META5_PREMIUM: () => import('./meta5/MetaTrader5Terminal'),
  AI_COACH: () => import('./AiTradingCoach'),
  GOALS: () => import('./GoalsProgress'),
};
const started = new Set<string>();
export function categoryIntent(id: string) {
  const warm = () => {
    const connection = (navigator as any).connection;
    if (connection?.saveData || /2g/.test(connection?.effectiveType) || !Object.hasOwn(loaders,id) || !loaders[id] || started.has(id))
      return;
    started.add(id);
    void loaders[id]().catch(() => started.delete(id));
  };
  const press = () => {
    warm();
    if (id === 'PRO_TRADING' || id === 'BACKTESTING') {
      void import('./pine/pineLibrary').then(lib => lib.loadLibrary()).catch(() => {});
    }
  };
  // Skimming across the whole bar should not start a dozen competing downloads.
  let wait: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => clearTimeout(wait);
  return { onMouseEnter: () => { cancel(); wait=setTimeout(warm,100); }, onMouseLeave:cancel,
    onFocus:warm, onTouchStart:warm, onPointerDown:press };
}
