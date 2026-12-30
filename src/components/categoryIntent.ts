// Warm modules and authenticated chart data on intent. Navigation guards still apply.
const loaders: Record<string, () => Promise<unknown>> = {
  BLACK_HOLE: () => Promise.all([import('./observatory/BlackHole'),import('./observatory/space')]),
  MARKET_LAB: () => import('./marketLab/MarketLab'),
  DASHBOARD: () => import('./MainDashboard'),
  JOURNAL: () => import('./TradeJournal'),
  RESEARCH: () => import('./TradingResearchCenter'),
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
  BACKTEST_REPLAY: () => Promise.all([import('./backtest/BacktestingSuite'),import('./pine/PineMainChart')]),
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
    return loaders[id]().catch(() => {started.delete(id);});
  };
  const press = () => {
    warm();
    if ((navigator as any).connection?.saveData || /2g/.test((navigator as any).connection?.effectiveType)) return;
    if(id==='CHART_ANALYSIS')void import('./chartAnalysis/brokerBars').then(m=>m.warmWorkspace()).catch(()=>{})
    if(id==='FUNDAMENTAL_INDICATORS')void import('./fundamentalAnalysis/ui').then(m=>m.fetchJsonSafe('/api/macro/overview')).catch(()=>{})
    if (id === 'BACKTESTING' || id === 'BACKTEST_REPLAY') {
      void import('./chartAnalysis/brokerBars').then(m=>m.replayBars('FOREXCOM:XAUUSD','15')).catch(()=>{});
      void import('./pine/pineLibrary').then(lib => lib.loadLibrary()).catch(() => {});
    }
  };
  // Skimming across the whole bar should not start a dozen competing downloads.
  let wait: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => clearTimeout(wait);
  return { onMouseEnter: () => { cancel(); wait=setTimeout(warm,100); }, onMouseLeave:cancel,
    onFocus:warm, onTouchStart:warm, onPointerDown:press };
}

// Rank frequent destinations first, breaking ties by most recent visit.
// Limit speculation to two code chunks at idle, never data or trial requests.
export function warmNextCategories(visits: string[]) {
  if (!Array.isArray(visits)) return;
  const history = visits.slice(0, 8);
  const count = (id: string) => history.filter(v => v === id).length;
  const queue = [...new Set(history)].filter(id => typeof id === 'string' && Object.hasOwn(loaders,id) && (count(id) >= 2 || id===history[0]))
    .sort((a,b) => count(b) - count(a)).slice(0, 2);
  let cancelled = false;
  let cancel = () => {};
  function schedule() {
    if (cancelled || !queue.length || document.hidden) return;
    const run = async () => {
      const connection = (navigator as any).connection;
      if (cancelled || document.hidden || navigator.onLine===false || connection?.saveData || /2g|3g/.test(connection?.effectiveType)) return;
      await categoryIntent(queue.shift()!).onFocus();
      schedule();
    };
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run, {timeout: 2400});
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 1600);
      cancel = () => clearTimeout(id);
    }
  }
  schedule();
  return () => { cancelled = true; cancel(); };
}
