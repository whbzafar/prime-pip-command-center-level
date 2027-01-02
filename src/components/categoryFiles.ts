/**
 * Which code files a category needs, by the name of its module. The build writes the finished list (`/assets/categories-<build>.json`),
 * so the app can fetch those files quietly before anybody clicks. Only files are fetched: no screen runs and no data is asked for.
 * The order is the order of fetching for somebody who has not opened anything yet.
 */
export const CATEGORY_FILES: Record<string, string[]> = {
  DASHBOARD: ['MainDashboard'],
  PRO_TRADING: ['ProTradingView', 'PineMainChart'],
  FUNDAMENTAL_INDICATORS: ['FundamentalIndicators'],
  CHART_ANALYSIS: ['UnlimitedChartAnalysis'],
  BACKTESTING: ['BacktestingSuite', 'BacktestingReplayPro'],
  FUNDAMENTAL_CALENDAR: ['FundamentalCalendar'],
  SBT_MODELS: ['SbtModelsHub'],
  JOURNAL: ['TradeJournal'],
  LOT_SIZE: ['LotSizeCalculator'],
  PRE_TRADE_PLAN: ['PreTradePlan'],
  MARKET_LAB: ['MarketLab'],
  META5_PREMIUM: ['MetaTrader5Terminal'],
  RESEARCH: ['TradingResearchCenter'],
  PRO_LEARNING: ['LearningHub'],
  COMMUNITY: ['CommunityChat'],
  DAILY_DEV: ['PersonalImprovementHub'],
  PSYCHOLOGY: ['PsychologyCenter'],
  MOTIVATION: ['MotivationHub'],
  CALMING_TOOLS: ['CalmingSuiteMaster'],
  COMPOUNDING: ['CompoundingEngine'],
  FREEHAND_WORKSPACE: ['FreehandWorkspace'],
  GOALS: ['GoalsProgress'],
  AI_COACH: ['AiTradingCoach'],
  BOOK_SESSION: ['BookSessionView'],
  BLACK_HOLE: ['BlackHole'],
  ADMIN: ['DeveloperAdminPanel'],
};

interface Chunk { type: string; name?: string; fileName: string; imports?: string[]; isEntry?: boolean }
/** From the finished bundle: category → files that the first page has not loaded already. */
export function listCategoryFiles(bundle: Record<string, Chunk>, css: (c: Chunk) => Iterable<string> = () => []) {
  const walk = (start: string, seen: Set<string>) => {
    const item = bundle[start];
    if (!item || item.type !== 'chunk' || seen.has(start)) return;
    seen.add(start); for (const c of css(item)) seen.add(c);
    (item.imports ?? []).forEach(f => walk(f, seen));
  };
  const first = new Set<string>();
  for (const c of Object.values(bundle)) if (c.type === 'chunk' && c.isEntry) walk(c.fileName, first);
  return Object.fromEntries(Object.entries(CATEGORY_FILES).map(([tab, names]) => {
    const files = new Set<string>();
    for (const c of Object.values(bundle)) if (c.type === 'chunk' && c.name && names.includes(c.name)) walk(c.fileName, files);
    return [tab, [...files].filter(f => !first.has(f)).map(f => '/' + f)];
  }));
}
