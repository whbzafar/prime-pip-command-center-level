import { Activity, Award, BookOpen, Brain, Calculator, Calendar, CandlestickChart, ClipboardCheck, Compass, Crosshair, Database, FlaskConical, Globe, GraduationCap, Layers, LineChart, MessageSquare, Orbit, PenTool, PlayCircle, ShieldCheck, Smartphone, Sparkles, TrendingUp, Users, Wind, Bot, type LucideIcon } from 'lucide-react';

/** The one list of categories. Side menu, phone menu, all-categories window, search and command palette all read it, so order and names never differ. */
export type NavGroupId = 'desk' | 'markets' | 'research' | 'learning' | 'more';
export interface NavCategory { id: string; name: string; desc: string; group: NavGroupId; icon: LucideIcon; words?: string; owner?: boolean }

export const NAV_GROUPS: { id: NavGroupId; name: string; ur: string }[] = [
  { id: 'desk', name: 'Trading desk', ur: 'ٹریڈنگ ڈیسک' },
  { id: 'markets', name: 'Markets and charts', ur: 'مارکیٹس اور چارٹس' },
  { id: 'research', name: 'Research and development', ur: 'ریسرچ اور ڈیویلپمنٹ' },
  { id: 'learning', name: 'Learning and mindset', ur: 'سیکھنا اور ذہن سازی' },
  { id: 'more', name: 'Community and system', ur: 'کمیونٹی اور سسٹم' },
];

export const NAV_CATEGORIES: NavCategory[] = [
  { id: 'DASHBOARD', name: 'Dashboard', desc: 'Your account, today’s risk and results at a glance.', group: 'desk', icon: Activity, words: 'home overview balance' },
  { id: 'PRE_TRADE_PLAN', name: 'Pre-Trade Plan', desc: 'A three-step checklist before you open a trade.', group: 'desk', icon: ClipboardCheck, words: 'checklist setup' },
  { id: 'LOT_SIZE', name: 'Lot Size Calculator', desc: 'The right position size for your risk and stop loss.', group: 'desk', icon: Calculator, words: 'position size pips margin' },
  { id: 'RISK', name: 'Risk Management', desc: 'Daily loss limit, risk per trade and your trading rules.', group: 'desk', icon: Crosshair, words: 'drawdown limit rules' },
  { id: 'JOURNAL', name: 'Trade Journal', desc: 'Record every trade and see what to improve.', group: 'desk', icon: BookOpen, words: 'log history vault performance' },
  { id: 'COMPOUNDING', name: 'Compounding Tools', desc: 'See how an account can grow step by step.', group: 'desk', icon: TrendingUp, words: 'growth simulator' },
  { id: 'FUNDAMENTAL_INDICATORS', name: 'Fundamental Indicators', desc: 'Bullish or bearish scores for currencies, gold, shares and crypto.', group: 'markets', icon: Globe, words: 'fundamentals cot sentiment gex macro market explorer' },
  { id: 'FUNDAMENTAL_CALENDAR', name: 'Live News Calendar', desc: 'Today’s economic news with forecast and result.', group: 'markets', icon: Calendar, words: 'economic calendar events' },
  { id: 'PRO_TRADING', name: 'Premium TradingView', desc: 'Full charts with drawing tools, indicators and live prices.', group: 'markets', icon: CandlestickChart, words: 'chart tradingview drawing' },
  { id: 'CHART_ANALYSIS', name: 'Unlimited Chart Analysis', desc: 'Live charts for all pairs without limits.', group: 'markets', icon: LineChart, words: 'charts' },
  { id: 'BACKTESTING', name: 'Backtesting', desc: 'Practise on past charts, candle by candle.', group: 'markets', icon: PlayCircle, words: 'replay practice' },
  { id: 'FREEHAND_WORKSPACE', name: 'Freehand Canvas', desc: 'Draw and mark your setups freely.', group: 'markets', icon: PenTool, words: 'draw markup' },
  { id: 'META5_PREMIUM', name: 'MT5', desc: 'Open MT5 or MT4 inside the terminal.', group: 'markets', icon: Smartphone, words: 'metatrader mt4 broker' },
  { id: 'MARKET_LAB', name: 'Market Lab', desc: 'Surprise index, best hours, gold compared, US pulse, bond auctions, earnings and stock screener.', group: 'research', icon: FlaskConical, words: 'surprise earnings screener vix gold silver insiders short interest' },
  { id: 'RESEARCH', name: 'Academic Research', desc: 'Search scientific papers about markets and trading.', group: 'research', icon: Compass, words: 'papers studies' },
  { id: 'DAILY_DEV', name: 'Daily Development', desc: 'Daily habits, reviews and progress of your discipline.', group: 'research', icon: Award, words: 'habits review routine' },
  { id: 'CALMING_TOOLS', name: 'Trading Tool Suite', desc: 'Breathing, focus and calm before and after trading.', group: 'research', icon: Wind, words: 'calm breathing focus relax' },
  { id: 'SBT_MODELS', name: 'Pro SBT Course', desc: 'All SBT models with checklists, risk and psychology.', group: 'learning', icon: Layers, words: 'sbt models course strategy' },
  { id: 'PRO_LEARNING', name: 'Pro Trading Learning', desc: 'Learn trading from zero to professional level.', group: 'learning', icon: GraduationCap, words: 'learn course beginner' },
  { id: 'PSYCHOLOGY', name: 'Psychological Center', desc: 'Control fear, greed and revenge trading.', group: 'learning', icon: Brain, words: 'mindset emotion tilt' },
  { id: 'MOTIVATION', name: 'Motivation', desc: 'Videos and speeches that keep you going.', group: 'learning', icon: Sparkles, words: 'videos' },
  { id: 'BOOK_SESSION', name: 'Book a Session', desc: 'A personal lesson with a mentor.', group: 'learning', icon: MessageSquare, words: 'mentor coaching' },
  { id: 'COMMUNITY', name: 'Contacts', desc: 'Chat, call and share with classmates.', group: 'more', icon: Users, words: 'community chat friends' },
  { id: 'BLACK_HOLE', name: 'Black Hole', desc: 'Explore space and time.', group: 'more', icon: Orbit, words: 'space observatory' },
  { id: 'SETTINGS', name: 'Data Export and Backup', desc: 'Save your journal and bring it back.', group: 'more', icon: Database, words: 'export import backup' },
  { id: 'PRIME_AGENT', name: 'Prime Agent', desc: 'Teach a setup and test it on real history.', group: 'more', icon: Bot, owner: true, words: 'agent' },
  { id: 'ADMIN', name: 'Admin Panel', desc: 'Members, access and the Pro Evolution Engine.', group: 'more', icon: ShieldCheck, owner: true, words: 'owner members evolution engine' },
];

export const navCategory = (id: string): NavCategory | undefined => NAV_CATEGORIES.find((c) => c.id === id);
export const isOwner = (user: { role?: string; isDeveloper?: boolean } | null | undefined) => user?.role === 'ADMIN' || user?.role === 'DEVELOPER' || !!user?.isDeveloper;
/** What this person may see in a menu. Owner-only categories are never listed for anyone else. */
export const visibleCategories = (user: Parameters<typeof isOwner>[0], inMode: (id: string) => boolean = () => true) => NAV_CATEGORIES.filter((c) => (!c.owner || isOwner(user)) && inMode(c.id));
export const byGroup = (list: NavCategory[]) => NAV_GROUPS.map((g) => ({ ...g, items: list.filter((c) => c.group === g.id) })).filter((g) => g.items.length);
export const matchesCategory = (c: NavCategory, query: string) => { const q = query.trim().toLowerCase(); return !q || `${c.name} ${c.desc} ${c.words ?? ''} ${NAV_GROUPS.find((g) => g.id === c.group)?.name ?? ''}`.toLowerCase().includes(q); };
