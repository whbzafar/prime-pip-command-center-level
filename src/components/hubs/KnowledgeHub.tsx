import React, { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, GraduationCap, Library, Search, Landmark, Youtube } from 'lucide-react';

const go = (tab: string) => window.dispatchEvent(new CustomEvent('ppfx-open-tab', { detail: tab }));
const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

interface Res { title: string; by: string; note: string; url: string }

const COURSES: Res[] = [
  { title: 'School of Pipsology', by: 'BabyPips', note: 'Free step-by-step forex course from "Kindergarten" to "Graduation". The best free starting point.', url: 'https://www.babypips.com/learn/forex' },
  { title: 'Financial Markets (Robert Shiller)', by: 'Yale, via Coursera', note: 'How markets, banks and risk really work, from a Nobel laureate. Free to audit.', url: 'https://www.coursera.org/learn/financial-markets-global' },
  { title: 'Finance Theory', by: 'MIT OpenCourseWare', note: 'University-grade lectures on valuation, risk and portfolios. Free lecture notes and videos.', url: 'https://ocw.mit.edu/search/?q=finance' },
  { title: 'Macroeconomics and Finance', by: 'Khan Academy', note: 'Inflation, interest rates, central banks and GDP in plain language. The base of fundamental analysis.', url: 'https://www.khanacademy.org/economics-finance-domain' },
  { title: 'TradingView Education', by: 'TradingView', note: 'Official tutorials for charts, indicators, drawing tools and Pine Script.', url: 'https://www.tradingview.com/education/' },
  { title: 'CME Group Education', by: 'CME Group', note: 'Free courses on futures, options, gold and interest-rate markets from the exchange itself.', url: 'https://www.cmegroup.com/education.html' },
];

const DATA: Res[] = [
  { title: 'FRED Economic Data', by: 'Federal Reserve Bank of St. Louis', note: 'Rates, inflation, jobs, yields. The reference database for US data.', url: 'https://fred.stlouisfed.org/' },
  { title: 'Commitments of Traders (COT)', by: 'CFTC', note: 'Weekly positions of large traders in gold, currencies and indices.', url: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
  { title: 'Goldhub', by: 'World Gold Council', note: 'Central-bank buying, ETF flows, jewellery and investment demand for gold.', url: 'https://www.gold.org/goldhub' },
  { title: 'Monetary policy and data', by: 'US Federal Reserve', note: 'FOMC statements, minutes and projections.', url: 'https://www.federalreserve.gov/monetarypolicy.htm' },
  { title: 'ECB Data Portal', by: 'European Central Bank', note: 'Euro-area rates, inflation and money data.', url: 'https://data.ecb.europa.eu/' },
  { title: 'Data and statistics', by: 'International Monetary Fund', note: 'Global growth, debt and balance-of-payments data by country.', url: 'https://www.imf.org/en/Data' },
  { title: 'Statistics', by: 'Bank for International Settlements', note: 'Global FX turnover and banking statistics.', url: 'https://data.bis.org/' },
];

const BOOKS = [
  { t: 'Trading in the Zone', a: 'Mark Douglas', n: 'The classic on probability thinking and emotional discipline.' },
  { t: 'Market Wizards', a: 'Jack Schwager', n: 'Interviews with top traders. Different styles, same respect for risk.' },
  { t: 'Reminiscences of a Stock Operator', a: 'Edwin Lefevre', n: 'A timeless story of speculation, patience and mistakes.' },
  { t: 'Technical Analysis of the Financial Markets', a: 'John J. Murphy', n: 'The standard reference for charts, trends and indicators.' },
  { t: 'Trading for a Living', a: 'Alexander Elder', n: 'The three Ms: mind, method and money management.' },
  { t: 'Thinking, Fast and Slow', a: 'Daniel Kahneman', n: 'Why our brain makes predictable money mistakes.' },
  { t: 'Fooled by Randomness', a: 'Nassim Nicholas Taleb', n: 'Luck versus skill, and why survival comes first.' },
  { t: 'The Intelligent Investor', a: 'Benjamin Graham', n: 'Margin of safety and long-term thinking.' },
];

const PATH = [
  { step: '1', title: 'Foundations', text: 'What a market, a broker and a pip are. Candles, trends, support and resistance.', links: [['School of Pipsology', COURSES[0].url]], tab: 'PRO_LEARNING', tabLabel: 'Pro Trading Learning' },
  { step: '2', title: 'Practice on charts', text: 'Replay history, mark zones, place paper trades with a stop loss and a target.', links: [], tab: 'BACKTESTING', tabLabel: 'Backtesting' },
  { step: '3', title: 'Risk and sizing', text: 'Risk a small fixed percent per trade. Calculate lot size before every entry.', links: [], tab: 'LOT_SIZE', tabLabel: 'Lot Size Calculator' },
  { step: '4', title: 'Fundamentals', text: 'Rates, inflation, jobs and positioning. Learn why gold and currencies move.', links: [['Khan Academy', COURSES[3].url], ['FRED', DATA[0].url]], tab: 'FUNDAMENTAL_INDICATORS', tabLabel: 'Fundamental Indicators' },
  { step: '5', title: 'Psychology and discipline', text: 'Journal every trade. Learn to handle losses, fear and overtrading.', links: [], tab: 'PSYCHOLOGY', tabLabel: 'Psychological Center' },
  { step: '6', title: 'Evaluate and scale', text: 'Prove a rule on history, trade it small, then consider a funded evaluation.', links: [], tab: 'FUNDED', tabLabel: 'Funded Accounts' },
];

const GLOSSARY: [string, string][] = [
  ['Pip', 'The standard small price step. For most pairs it is 0.0001; for JPY pairs 0.01.'],
  ['Lot', 'Trade size. One standard lot is 100,000 units of the base currency; for XAUUSD it is usually 100 oz.'],
  ['Spread', 'The difference between buy and sell price. It is the broker\'s built-in cost.'],
  ['Leverage', 'Borrowed exposure. It magnifies profit and loss equally.'],
  ['Margin', 'The deposit your broker holds to keep a leveraged position open.'],
  ['Stop loss (SL)', 'An order that closes a trade at a chosen loss so one mistake cannot grow.'],
  ['Take profit (TP)', 'An order that closes a trade at a chosen profit.'],
  ['Risk:reward (R:R)', 'Potential profit divided by risk. A 1:2 trade risks 1 to make 2.'],
  ['Drawdown', 'The fall from an equity peak to the next low.'],
  ['Slippage', 'Getting filled at a different price than requested, common in fast news.'],
  ['Liquidity', 'How easily you can trade without moving price. Also the stop orders that sit above highs and below lows.'],
  ['Market structure', 'The sequence of highs and lows that shows who controls price.'],
  ['Break of structure (BOS)', 'Price breaks a swing high or low in the direction of the trend.'],
  ['Change of character (CHoCH)', 'The first break against the trend, an early sign it may be changing.'],
  ['Order block', 'The last opposite candle before a strong move, often watched as a zone.'],
  ['Fair value gap (FVG)', 'A three-candle imbalance where price moved too fast and left a gap.'],
  ['Fibonacci retracement', 'Levels such as 50% and 61.8% used to find pullback zones.'],
  ['Smart money', 'Large institutions whose orders move the market.'],
  ['Fundamental analysis', 'Using economic data, rates and news to judge value and direction.'],
  ['Technical analysis', 'Using price, volume and patterns to judge direction.'],
  ['Sentiment', 'How crowded or fearful traders are. Extremes often precede reversals.'],
  ['Hawkish / dovish', 'A central bank leaning to higher rates (hawkish) or lower rates (dovish).'],
  ['CPI', 'Consumer Price Index, the main inflation gauge.'],
  ['NFP', 'US Non-Farm Payrolls, the monthly jobs report that often moves gold and USD.'],
  ['Real yield', 'Bond yield minus inflation. Gold tends to fall when real yields rise.'],
  ['Expectancy', 'Average profit per trade in R: (win rate x average win) minus (loss rate x average loss).'],
  ['Prop firm', 'A company that funds traders after they pass an evaluation and shares profits.'],
  ['Trading journal', 'A written record of each trade and the reason, the fastest way to improve.'],
];

const Card: React.FC<{ r: Res }> = ({ r }) => (
  <a href={r.url} target="_blank" rel="noopener noreferrer" className="group block rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-cyan-500/50 hover:bg-white/[0.06]">
    <div className="flex items-start justify-between gap-2"><div className="text-sm font-bold text-white">{r.title}</div><ExternalLink className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-cyan-300" /></div>
    <div className="mt-0.5 text-[11px] font-semibold text-cyan-300">{r.by}</div>
    <p className="mt-2 text-xs leading-relaxed text-slate-400">{r.note}</p>
  </a>
);

export const KnowledgeHub: React.FC = () => {
  const [q, setQ] = useState('');
  const terms = useMemo(() => GLOSSARY.filter(([k, v]) => !q.trim() || (k + ' ' + v).toLowerCase().includes(q.trim().toLowerCase())), [q]);
  return (
    <div className="mx-auto max-w-6xl space-y-8 p-3 text-white sm:p-4" data-testid="knowledge-hub">
      <header className="rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 to-cyan-950/40 p-5 sm:p-8">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-cyan-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300"><Library className="h-3.5 w-3.5" /> Knowledge Hub</div>
        <h1 className="text-2xl font-extrabold sm:text-4xl">Learn trading in depth, from the best free sources</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">A guided path, university-grade courses, the official data professionals use, essential books and a searchable glossary. Every link goes to the original publisher.</p>
      </header>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><GraduationCap className="h-5 w-5 text-cyan-300" /> Your study path</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {PATH.map((p) => (
            <div key={p.step} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500 text-xs font-extrabold text-black">{p.step}</span><span className="font-bold">{p.title}</span></div>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{p.text}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => go(p.tab)} className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25">Open {p.tabLabel}</button>
                {p.links.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/5">{l}</a>)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><BookOpen className="h-5 w-5 text-cyan-300" /> Free courses</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{COURSES.map((r) => <Card key={r.title} r={r} />)}</div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Landmark className="h-5 w-5 text-cyan-300" /> Official data sources</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{DATA.map((r) => <Card key={r.title} r={r} />)}</div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Youtube className="h-5 w-5 text-red-400" /> Video lessons</h2>
        <div className="flex flex-wrap gap-2">
          {[['Market structure explained', 'market structure explained forex'], ['Risk management for traders', 'trading risk management position sizing'], ['How gold is priced', 'what moves the gold price real yields dollar'], ['Reading central bank decisions', 'how to trade FOMC rate decision'], ['Trading psychology', 'trading psychology discipline']].map(([l, s]) => (
            <a key={l} href={yt(s)} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-red-500/50">{l}</a>
          ))}
          <a href="https://www.youtube.com/@primepipfx" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300">Prime Pip FX live streams</a>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Essential reading</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {BOOKS.map((b) => (<div key={b.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><div className="text-sm font-bold">{b.t}</div><div className="text-[11px] font-semibold text-cyan-300">{b.a}</div><p className="mt-1 text-xs text-slate-400">{b.n}</p></div>))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Glossary</h2>
        <div className="relative mb-3 max-w-sm"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a term" className="w-full rounded-xl border border-white/15 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-cyan-500" /></div>
        <dl className="grid gap-2 sm:grid-cols-2">
          {terms.map(([k, v]) => (<div key={k} className="rounded-xl border border-white/10 bg-white/[0.03] p-3"><dt className="text-sm font-bold text-cyan-300">{k}</dt><dd className="mt-0.5 text-xs leading-relaxed text-slate-300">{v}</dd></div>))}
          {terms.length === 0 && <p className="text-sm text-slate-500">No term matches that search.</p>}
        </dl>
      </section>
      <p className="text-[11px] text-slate-500">Education only, not financial advice. External sites are owned by their publishers.</p>
    </div>
  );
};

export default KnowledgeHub;
