/**
 * What each central bank watches before it sets its interest rate, and which readings would push that rate hard.
 *
 * `keys` are titles of the live calendar (see tvCalendar.ts): dates, frequency and results always come from there, never from here.
 * `impact` is how much weight the bank itself gives a release: 3 = it decides (the bank's own goal), 2 = it can tip the balance,
 * 1 = an early or supporting sign. `sign` 1 = a higher number speaks for higher rates, -1 = for lower rates.
 */
export interface Driver {
  id: string; name: string; keys: string[]; impact: 1 | 2 | 3; sign: 1 | -1; why: string;
  /** Only this edition of a release that comes in several (flash, preliminary, final). */
  title?: RegExp;
  /** Shown behind the frequency. `until` hides it after that day. */
  note?: string; until?: string;
  /** Published together with this monthly series, for the last month of the quarter. */
  together?: string;
  /** Publisher's own yearly schedule (US_DATES). */
  official?: string;
  country?: string;
}
/** A reading with limits. `marks` = [value, place on the scale 0–100]; 50 = calm, left = rate cuts, right = rate hikes. */
export interface Gauge {
  id: string; name: string; keys: string[]; title?: RegExp; marks: Array<[number, number]>;
  how?: 'last' | 'rise' | 'average3'; unit?: string; say?: string;
}
export interface Shock { up: boolean; what: string; watch: string }
export interface RateList { country: string; bank: string; decision: string[]; drivers: Driver[]; gauges: Gauge[]; shocks: Shock[] }

const FLASH = /flash/i, PRELIM = /prel|flash|adv/i;
const final2 = 'first estimate; the final figure follows about two weeks later';
/** Inflation around a goal of `t`: one point away starts the pressure, further away is extreme. */
const around = (t: number): Gauge['marks'] => [[t - 2, 15], [t - 1, 35], [t + 1, 65], [t + 3, 85]];
const rise = (keys = ['unemployment rate']): Gauge => ({ id: 'jobless', name: 'Rise in unemployment', keys, how: 'rise', unit: ' pt', marks: [[2, 15], [0.5, 35], [0, 50]], say: 'above its lowest level of the past year' });
const growth = (key = 'gdp growth rate qoq', title?: RegExp): Gauge => ({ id: 'growth', name: 'Growth in the last quarter', keys: [key], title, marks: [[-2, 15], [0, 35], [1, 65], [2, 85]] });

export const RATE_LISTS: Record<string, RateList> = {
  USD: {
    country: 'US', bank: 'Federal Reserve', decision: ['interest rate'],
    drivers: [
      { id: 'ism-m', name: 'ISM Manufacturing PMI', keys: ['ism manufacturing pmi'], impact: 2, sign: 1, why: 'The first big survey of the month. Its price part is an early hint of inflation.' },
      { id: 'jolts', name: 'Job openings (JOLTS)', keys: ['jolts job openings'], impact: 1, sign: 1, why: 'Many open jobs mean companies must pay more.' },
      { id: 'adp', name: 'ADP private jobs', keys: ['adp employment change'], impact: 1, sign: 1, why: 'An early look at the official jobs report.' },
      { id: 'ism-s', name: 'ISM Services PMI', keys: ['ism services pmi'], impact: 2, sign: 1, why: 'Services are the largest part of the US economy.' },
      { id: 'claims', name: 'Jobless claims', keys: ['initial jobless claims'], impact: 1, sign: -1, why: 'The fastest sign that people are losing their jobs.' },
      { id: 'nfp', name: 'Non-farm payrolls', keys: ['non farm payrolls'], impact: 3, sign: 1, official: 'jobs', why: 'Maximum employment is one of the two goals the law gives the Fed.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 3, sign: -1, official: 'jobs', why: 'When it climbs, the Fed can lower rates to protect jobs.' },
      { id: 'wages', name: 'Average hourly earnings (yearly)', keys: ['average hourly earnings yoy'], impact: 2, sign: 1, official: 'jobs', why: 'Fast pay growth keeps service prices rising.' },
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, official: 'cpi', why: 'Stable prices are the other goal of the Fed.' },
      { id: 'core-cpi', name: 'Core CPI (monthly)', keys: ['core inflation rate mom'], impact: 3, sign: 1, official: 'cpi', why: 'Without food and energy it shows where inflation is heading.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi yoy'], impact: 2, sign: 1, official: 'ppi', why: 'Costs of companies. Some of its parts go straight into PCE inflation.' },
      { id: 'retail', name: 'Retail sales (monthly)', keys: ['retail sales mom'], impact: 2, sign: 1, official: 'retail', why: 'Shows whether people still spend at today’s rates.' },
      { id: 'michigan', name: 'Inflation expectations (Michigan)', keys: ['michigan inflation expectations'], title: /prel/i, impact: 1, sign: 1, note: final2, why: 'If people expect high inflation, it becomes harder to bring down.' },
      { id: 'gdp', name: 'GDP growth (yearly pace)', keys: ['gdp growth rate qoq'], impact: 2, sign: 1, official: 'gdp', note: 'three estimates for every quarter', why: 'Strong growth gives room for high rates, weak growth asks for lower ones.' },
      { id: 'pce', name: 'Core PCE inflation (yearly)', keys: ['core pce price index yoy'], impact: 3, sign: 1, official: 'gdp', why: 'The Fed’s 2% goal is written in PCE prices. Core shows the trend.' },
      { id: 'eci', name: 'Employment Cost Index', keys: ['employment cost index qoq'], impact: 2, sign: 1, official: 'eci', why: 'The most complete measure of pay and benefits.' },
    ],
    gauges: [
      { id: 'core', name: 'Core PCE inflation', keys: ['core pce price index yoy'], marks: around(2) },
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: around(2) },
      { id: 'expect', name: 'Expected inflation, next 12 months', keys: ['michigan inflation expectations'], marks: [[1.5, 15], [2.5, 35], [4, 65], [6, 85]] },
      { id: 'wages', name: 'Hourly pay growth', keys: ['average hourly earnings yoy'], marks: [[1.5, 15], [2.5, 35], [4.5, 65], [5.5, 85]] },
      { id: 'payrolls', name: 'New jobs per month', keys: ['non farm payrolls'], how: 'average3', unit: 'K', marks: [[-300, 15], [0, 35], [250, 65], [500, 85]], say: 'average of the last three reports' },
      rise(),
      { id: 'growth', name: 'GDP growth, yearly pace', keys: ['gdp growth rate qoq'], marks: [[-5, 15], [0, 35], [4, 65], [7, 85]] },
      { id: 'services', name: 'ISM Services PMI', keys: ['ism services pmi'], marks: [[45, 15], [50, 35], [58, 65], [62, 85]] },
    ],
    shocks: [
      { up: true, what: 'Oil, tariffs or shortages make prices jump again', watch: 'CPI, producer prices, core PCE' },
      { up: true, what: 'Pay and hiring run too hot', watch: 'Payrolls, hourly earnings, Employment Cost Index' },
      { up: true, what: 'People stop believing in 2% inflation', watch: 'Michigan inflation expectations' },
      { up: false, what: 'Jobs are lost month after month', watch: 'Payrolls below zero, unemployment, jobless claims' },
      { up: false, what: 'A bank crisis or credit freeze', watch: 'Bank shares, jobless claims, ISM surveys' },
      { up: false, what: 'A market crash or pandemic stops spending', watch: 'Retail sales, ISM Services, GDP' },
    ],
  },
  EUR: {
    country: 'EU', bank: 'European Central Bank', decision: ['deposit facility rate'],
    drivers: [
      { id: 'sentiment', name: 'Economic sentiment', keys: ['economic sentiment'], impact: 1, sign: 1, why: 'Mood of companies and households in all member states.' },
      { id: 'expect', name: 'Consumers’ price expectations', keys: ['consumer inflation expectations'], impact: 1, sign: 1, why: 'Shows whether households expect prices to rise faster.' },
      { id: 'de-cpi', name: 'German inflation, first estimate', keys: ['inflation rate yoy'], country: 'DE', title: /prel|flash/i, impact: 2, sign: 1, why: 'Germany is the largest member state and reports before the euro area.' },
      { id: 'hicp', name: 'Inflation HICP (yearly)', keys: ['inflation rate yoy'], title: FLASH, impact: 3, sign: 1, note: final2, why: 'The ECB has one main goal: 2% HICP inflation.' },
      { id: 'core', name: 'Core inflation (yearly)', keys: ['core inflation rate yoy'], title: FLASH, impact: 3, sign: 1, note: final2, why: 'Without food and energy it shows whether the rise is lasting.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 2, sign: -1, why: 'A weaker jobs market slows pay and prices.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi yoy'], impact: 1, sign: 1, why: 'Energy and factory costs reach shops months later.' },
      { id: 'retail', name: 'Retail sales (monthly)', keys: ['retail sales mom'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
      { id: 'industry', name: 'Industrial production (monthly)', keys: ['industrial production mom'], impact: 1, sign: 1, why: 'Europe’s large factories react early to high rates.' },
      { id: 'zew', name: 'ZEW economic sentiment', keys: ['zew economic sentiment index'], impact: 1, sign: 1, why: 'What finance professionals expect for the next six months.' },
      { id: 'wages', name: 'Wage growth (yearly)', keys: ['wage growth yoy'], impact: 2, sign: 1, why: 'Pay drives service prices, which fall last.' },
      { id: 'pmi', name: 'Composite PMI, first estimate', keys: ['s&p global composite pmi'], title: FLASH, impact: 2, sign: 1, why: 'The quickest picture of the whole economy.' },
      { id: 'ifo', name: 'German Ifo business climate', keys: ['ifo business climate'], country: 'DE', impact: 1, sign: 1, why: 'A survey of about 9,000 German companies.' },
      { id: 'credit', name: 'Loans to households (yearly)', keys: ['loans to households yoy'], impact: 1, sign: 1, why: 'Shows whether past rate moves already reach borrowers.' },
      { id: 'gdp', name: 'GDP growth, first estimate', keys: ['gdp growth rate qoq'], title: FLASH, impact: 2, sign: 1, note: 'two more estimates follow for every quarter', why: 'A shrinking economy makes a cut more likely.' },
    ],
    gauges: [
      { id: 'core', name: 'Core inflation', keys: ['core inflation rate yoy'], marks: around(2) },
      { id: 'headline', name: 'Inflation HICP', keys: ['inflation rate yoy'], marks: around(2) },
      { id: 'wages', name: 'Wage growth', keys: ['wage growth yoy'], marks: [[1, 15], [2, 35], [4, 65], [5.5, 85]] },
      rise(), growth(),
    ],
    shocks: [
      { up: true, what: 'Gas and energy prices jump', watch: 'Producer prices, HICP first estimate' },
      { up: true, what: 'The euro falls hard and imports get dearer', watch: 'EUR/USD, producer prices, core inflation' },
      { up: true, what: 'Large pay deals keep service prices high', watch: 'Wage growth, core inflation' },
      { up: false, what: 'A recession in Germany, France or Italy', watch: 'PMI, Ifo, GDP, unemployment' },
      { up: false, what: 'Stress between member states’ bonds', watch: 'Gap between Italian and German yields' },
      { up: false, what: 'Inflation drops clearly below 2%', watch: 'HICP and core inflation, price expectations' },
    ],
  },
  GBP: {
    country: 'GB', bank: 'Bank of England', decision: ['interest rate'],
    drivers: [
      { id: 'house', name: 'House prices (monthly)', keys: ['house price index mom'], impact: 1, sign: 1, why: 'Many British mortgages are fixed for only a few years, so houses feel rates quickly.' },
      { id: 'brc', name: 'BRC retail sales (yearly)', keys: ['brc retail sales monitor yoy'], impact: 1, sign: 1, why: 'Early spending figures from the shops themselves.' },
      { id: 'gdp-m', name: 'Monthly GDP', keys: ['gdp mom'], impact: 2, sign: 1, why: 'Shows the direction of the economy every month.' },
      { id: 'gdp', name: 'GDP of the quarter, first estimate', keys: ['gdp growth rate qoq'], title: PRELIM, impact: 2, sign: 1, note: 'the final figure follows about six weeks later', why: 'A shrinking economy makes a cut more likely.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 2, sign: -1, why: 'Rising unemployment takes pressure off pay.' },
      { id: 'pay', name: 'Pay without bonuses (yearly)', keys: ['average earnings excluding bonus'], impact: 3, sign: 1, why: 'The Bank names pay growth as a main sign of lasting inflation.' },
      { id: 'payrolls', name: 'Employees on payrolls', keys: ['hmrc payrolls change'], impact: 2, sign: 1, why: 'Counted from tax records, so it is fast and complete.' },
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, why: 'The government sets the Bank a 2% CPI goal.' },
      { id: 'core', name: 'Core CPI (yearly)', keys: ['core inflation rate yoy'], impact: 3, sign: 1, why: 'Without food and energy it shows the trend.' },
      { id: 'services', name: 'Services inflation (yearly)', keys: ['services inflation yoy'], impact: 3, sign: 1, why: 'The price measure the Bank watches most for home-made inflation.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi output yoy'], impact: 1, sign: 1, why: 'Factory prices reach shops months later.' },
      { id: 'pmi', name: 'Composite PMI, first estimate', keys: ['s&p global composite pmi'], title: FLASH, impact: 2, sign: 1, why: 'The quickest picture of the whole economy.' },
      { id: 'retail', name: 'Retail sales (monthly)', keys: ['retail sales mom'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
    ],
    gauges: [
      { id: 'services', name: 'Services inflation', keys: ['services inflation yoy'], marks: [[1, 15], [2, 35], [5, 65], [7, 85]] },
      { id: 'core', name: 'Core CPI', keys: ['core inflation rate yoy'], marks: around(2) },
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: around(2) },
      { id: 'pay', name: 'Pay growth without bonuses', keys: ['average earnings excluding bonus'], marks: [[1.5, 15], [2.5, 35], [5, 65], [7, 85]] },
      rise(), growth(),
    ],
    shocks: [
      { up: true, what: 'Energy bills jump', watch: 'CPI, producer prices' },
      { up: true, what: 'Pay keeps rising faster than output', watch: 'Pay without bonuses, services inflation' },
      { up: true, what: 'Pound and government bonds are sold, as in September 2022', watch: 'GBP/USD, 10-year yield' },
      { up: false, what: 'Companies cut staff quickly', watch: 'Employees on payrolls, unemployment rate' },
      { up: false, what: 'House prices fall and mortgages fail', watch: 'House prices, retail sales' },
      { up: false, what: 'The economy shrinks for two quarters', watch: 'Monthly GDP, PMI' },
    ],
  },
  JPY: {
    country: 'JP', bank: 'Bank of Japan', decision: ['interest rate'],
    drivers: [
      { id: 'tankan', name: 'Tankan business survey', keys: ['tankan large manufacturers index'], impact: 2, sign: 1, why: 'The bank’s own survey of companies.' },
      { id: 'spending', name: 'Household spending (yearly)', keys: ['household spending yoy'], impact: 1, sign: 1, why: 'Shows whether higher prices scare buyers away.' },
      { id: 'pay', name: 'Cash earnings (yearly)', keys: ['average cash earnings yoy'], impact: 3, sign: 1, why: 'The bank wants to see pay and prices rise together.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi yoy'], impact: 1, sign: 1, why: 'A weak yen shows here first, through import costs.' },
      { id: 'gdp', name: 'GDP growth, first estimate', keys: ['gdp growth rate qoq'], title: PRELIM, impact: 2, sign: 1, note: 'the second estimate follows about three weeks later', why: 'A shrinking economy makes the bank wait.' },
      { id: 'core', name: 'Core CPI without fresh food (yearly)', keys: ['core inflation rate yoy'], impact: 3, sign: 1, why: 'The bank’s own inflation forecasts use this measure.' },
      { id: 'corecore', name: 'CPI without food and energy (yearly)', keys: ['inflation rate ex-food and energy yoy'], impact: 2, sign: 1, why: 'Shows price rises that come from Japan itself.' },
      { id: 'sppi', name: 'Services producer prices (yearly)', keys: ['services ppi yoy'], impact: 1, sign: 1, why: 'Shows whether companies pass higher pay on to customers.' },
      { id: 'tokyo', name: 'Tokyo core CPI (yearly)', keys: ['tokyo core cpi yoy'], impact: 2, sign: 1, why: 'Comes about three weeks before the national figure.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 1, sign: -1, why: 'Too few workers push pay up.' },
      { id: 'retail', name: 'Retail sales (yearly)', keys: ['retail sales yoy'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
      { id: 'industry', name: 'Industrial production, first estimate', keys: ['industrial production mom'], title: PRELIM, impact: 1, sign: 1, why: 'Japan lives from its exports and factories.' },
    ],
    gauges: [
      { id: 'core', name: 'Core CPI without fresh food', keys: ['core inflation rate yoy'], marks: around(2) },
      { id: 'tokyo', name: 'Tokyo core CPI', keys: ['tokyo core cpi yoy'], marks: around(2) },
      { id: 'pay', name: 'Cash earnings growth', keys: ['average cash earnings yoy'], marks: [[0, 15], [1, 35], [3, 65], [5, 85]] },
      rise(), growth(),
    ],
    shocks: [
      { up: true, what: 'The yen falls hard and imports get dearer', watch: 'USD/JPY, producer prices, Tokyo core CPI' },
      { up: true, what: 'The spring pay round brings large rises (first results in March)', watch: 'Cash earnings, services producer prices' },
      { up: true, what: 'Prices keep rising even without food and energy', watch: 'CPI without food and energy' },
      { up: false, what: 'The yen jumps because carry trades are closed', watch: 'USD/JPY, Japanese shares' },
      { up: false, what: 'World trade collapses', watch: 'Tankan, industrial production, GDP' },
      { up: false, what: 'Inflation slips back towards zero', watch: 'Tokyo core CPI, cash earnings' },
    ],
  },
  CAD: {
    country: 'CA', bank: 'Bank of Canada', decision: ['interest rate'],
    drivers: [
      { id: 'bos', name: 'Business Outlook Survey', keys: ['boc business outlook future sales'], impact: 2, sign: 1, why: 'The bank’s own interviews with companies, shortly before decisions.' },
      { id: 'ivey', name: 'Ivey PMI', keys: ['ivey pmi'], title: /s\.?a\.?$/i, impact: 1, sign: 1, why: 'Shows what purchasing managers order.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 2, sign: -1, why: 'Rising unemployment takes pressure off prices.' },
      { id: 'jobs', name: 'Employment change', keys: ['employment change'], impact: 2, sign: 1, why: 'New or lost jobs in the month.' },
      { id: 'wages', name: 'Hourly wages (yearly)', keys: ['average hourly wages yoy'], impact: 2, sign: 1, why: 'Fast pay growth keeps service prices rising.' },
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, why: 'The goal is 2%, the middle of a 1–3% band.' },
      { id: 'trim', name: 'CPI trimmed mean (yearly)', keys: ['cpi trimmed-mean yoy'], impact: 3, sign: 1, why: 'One of the bank’s own core measures: the extremes are cut off.' },
      { id: 'median', name: 'CPI median (yearly)', keys: ['cpi median yoy'], impact: 3, sign: 1, why: 'The bank’s second core measure: the price change in the middle.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi yoy'], impact: 1, sign: 1, why: 'Factory prices reach shops months later.' },
      { id: 'retail', name: 'Retail sales (monthly)', keys: ['retail sales mom'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
      { id: 'gdp-m', name: 'Monthly GDP', keys: ['monthly gdp mom'], impact: 2, sign: 1, why: 'Shows the direction of the economy every month.' },
      { id: 'gdp', name: 'GDP of the quarter (yearly pace)', keys: ['gdp growth rate annualized'], impact: 2, sign: 1, why: 'The bank compares it with its own forecast.' },
    ],
    gauges: [
      { id: 'core', name: 'CPI trimmed mean', keys: ['cpi trimmed-mean yoy'], marks: around(2) },
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: around(2) },
      { id: 'wages', name: 'Hourly wage growth', keys: ['average hourly wages yoy'], marks: [[1, 15], [2, 35], [5, 65], [6, 85]] },
      rise(), growth(),
    ],
    shocks: [
      { up: true, what: 'Oil jumps: more income for Canada and dearer fuel', watch: 'Oil price, CPI, producer prices' },
      { up: true, what: 'The Canadian dollar falls or tariffs raise prices', watch: 'USD/CAD, producer prices, CPI median' },
      { up: true, what: 'Core inflation leaves the 1–3% band', watch: 'CPI trimmed mean and median' },
      { up: false, what: 'The USA slows down or closes its market', watch: 'US data, Ivey PMI, employment' },
      { up: false, what: 'Oil crashes', watch: 'Oil price, monthly GDP, employment' },
      { up: false, what: 'Mortgages become too heavy and houses fall', watch: 'Retail sales, unemployment' },
    ],
  },
  AUD: {
    country: 'AU', bank: 'Reserve Bank of Australia', decision: ['rba interest rate decision'],
    drivers: [
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, why: 'The goal is 2–3%, and the bank aims for the middle.' },
      { id: 'trim-m', name: 'Trimmed mean, monthly (yearly change)', keys: ['rba trimmed mean cpi yoy'], impact: 2, sign: 1, why: 'A new series. It fills the gap between the quarterly figures.' },
      { id: 'trim-q', name: 'Trimmed mean, quarterly (yearly change)', keys: ['quarterly rba trimmed mean cpi yoy'], together: 'inflation rate yoy', impact: 3, sign: 1, why: 'The bank’s preferred measure of lasting inflation.' },
      { id: 'spending', name: 'Household spending (monthly)', keys: ['household spending mom'], impact: 1, sign: 1, why: 'Most mortgages have variable rates, so spending reacts quickly.' },
      { id: 'consumer', name: 'Consumer confidence (monthly)', keys: ['consumer confidence mom'], impact: 1, sign: 1, why: 'Shows the mood of households.' },
      { id: 'nab', name: 'NAB business conditions', keys: ['nab business conditions'], impact: 1, sign: 1, why: 'Sales, profits and hiring of companies.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 3, sign: -1, why: 'Full employment is the bank’s second goal.' },
      { id: 'jobs', name: 'Employment change', keys: ['employment change'], impact: 2, sign: 1, why: 'New or lost jobs in the month.' },
      { id: 'ppi', name: 'Producer prices (yearly)', keys: ['ppi yoy'], impact: 1, sign: 1, why: 'Costs of companies, including building.' },
      { id: 'wages', name: 'Wage growth (yearly)', keys: ['wage growth yoy'], impact: 2, sign: 1, why: 'The bank compares it with productivity.' },
      { id: 'gdp', name: 'GDP growth (quarterly)', keys: ['gdp growth rate qoq'], impact: 2, sign: 1, why: 'Shows whether demand is still larger than supply.' },
    ],
    gauges: [
      { id: 'core', name: 'Trimmed mean, quarterly', keys: ['quarterly rba trimmed mean cpi yoy'], marks: around(2.5) },
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: around(2.5) },
      { id: 'wages', name: 'Wage growth', keys: ['wage growth yoy'], marks: [[1.5, 15], [2.5, 35], [4, 65], [5, 85]] },
      rise(), growth(),
    ],
    shocks: [
      { up: true, what: 'Inflation stays above the 2–3% band', watch: 'Trimmed mean, CPI' },
      { up: true, what: 'Iron ore, coal and gas boom', watch: 'Commodity prices, NAB survey, wages' },
      { up: true, what: 'The Australian dollar falls hard', watch: 'AUD/USD, CPI' },
      { up: false, what: 'China’s demand collapses', watch: 'Iron ore, Chinese data, NAB survey' },
      { up: false, what: 'Unemployment climbs quickly', watch: 'Unemployment rate, employment change' },
      { up: false, what: 'Families stop spending because of their mortgage', watch: 'Household spending, consumer confidence' },
    ],
  },
  NZD: {
    country: 'NZ', bank: 'Reserve Bank of New Zealand', decision: ['rbnz interest rate decision'],
    drivers: [
      { id: 'gdt', name: 'Global dairy prices', keys: ['global dairy trade price index'], impact: 1, sign: 1, why: 'Milk products are the country’s largest export.' },
      { id: 'pmi', name: 'BusinessNZ manufacturing PMI', keys: ['business nz pmi'], impact: 1, sign: 1, why: 'Above 50 the factories are growing.' },
      { id: 'nzier', name: 'NZIER business survey', keys: ['nzier business confidence'], impact: 2, sign: 1, why: 'Shows spare capacity and the price plans of companies.' },
      { id: 'cards', name: 'Card spending (monthly)', keys: ['electronic retail card spending mom'], impact: 1, sign: 1, why: 'The quickest figure on spending.' },
      { id: 'food', name: 'Food prices (monthly)', keys: ['food price index mom'], impact: 1, sign: 1, why: 'A monthly sign between the quarterly inflation reports.' },
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, note: 'Stats NZ plans a monthly CPI from July 2027', until: '2027-12-31', why: 'The bank’s goal is 1–3%, with 2% as the middle.' },
      { id: 'anz', name: 'ANZ business confidence', keys: ['anz business confidence'], impact: 1, sign: 1, why: 'Also asks companies which prices they plan.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 3, sign: -1, why: 'A weak jobs market lowers home-made inflation.' },
      { id: 'jobs', name: 'Employment (quarterly)', keys: ['employment change qoq'], impact: 2, sign: 1, why: 'New or lost jobs in the quarter.' },
      { id: 'wages', name: 'Labour costs (yearly)', keys: ['labour costs index yoy'], impact: 2, sign: 1, why: 'Pay for the same work, so it shows real pay pressure.' },
      { id: 'expect', name: 'Expected inflation in one year', keys: ['rbnz inflation expectations 1 year'], impact: 2, sign: 1, why: 'The bank’s own survey. It must stay near 2%.' },
      { id: 'retail', name: 'Retail sales (quarterly)', keys: ['retail sales qoq'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
      { id: 'gdp', name: 'GDP growth (quarterly)', keys: ['gdp growth rate qoq'], impact: 2, sign: 1, why: 'Shows how much spare capacity is left.' },
    ],
    gauges: [
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: around(2) },
      { id: 'expect', name: 'Expected inflation in one year', keys: ['rbnz inflation expectations 1 year'], marks: [[0.5, 15], [1.5, 35], [3, 65], [4.5, 85]] },
      { id: 'wages', name: 'Labour cost growth', keys: ['labour costs index yoy'], marks: [[0.5, 15], [1.5, 35], [3.5, 65], [4.5, 85]] },
      rise(), growth(),
      { id: 'pmi', name: 'Manufacturing PMI', keys: ['business nz pmi'], marks: [[43, 15], [48, 35], [57, 65], [62, 85]] },
    ],
    shocks: [
      { up: true, what: 'Inflation stays above the 1–3% band', watch: 'CPI, expected inflation' },
      { up: true, what: 'The New Zealand dollar falls and fuel gets dearer', watch: 'NZD/USD, food prices, CPI' },
      { up: true, what: 'Dairy prices boom', watch: 'Global dairy prices, business surveys' },
      { up: false, what: 'Dairy prices or Chinese demand collapse', watch: 'Global dairy prices, Chinese data' },
      { up: false, what: 'Unemployment climbs quickly', watch: 'Unemployment rate, employment' },
      { up: false, what: 'The housing market falls', watch: 'Retail sales, card spending' },
    ],
  },
  CHF: {
    country: 'CH', bank: 'Swiss National Bank', decision: ['snb interest rate decision'],
    drivers: [
      { id: 'pmi', name: 'Manufacturing PMI', keys: ['procure.ch manufacturing pmi'], impact: 1, sign: 1, why: 'Above 50 the factories are growing.' },
      { id: 'retail', name: 'Retail sales (monthly)', keys: ['retail sales mom'], impact: 1, sign: 1, why: 'Shows how much people spend.' },
      { id: 'cpi', name: 'CPI inflation (yearly)', keys: ['inflation rate yoy'], impact: 3, sign: 1, why: 'The bank wants inflation above 0 and below 2%.' },
      { id: 'unemployment', name: 'Unemployment rate', keys: ['unemployment rate'], impact: 1, sign: -1, why: 'Low in Switzerland, so even small moves count.' },
      { id: 'import', name: 'Producer and import prices (yearly)', keys: ['producer & import prices yoy'], impact: 2, sign: 1, why: 'Shows how the franc changes the price of imports.' },
      { id: 'gdp', name: 'GDP growth, first estimate', keys: ['gdp growth rate qoq'], title: FLASH, impact: 2, sign: 1, note: 'the full figure follows two to three weeks later', why: 'Shows whether the strong franc hurts the economy.' },
      { id: 'kof', name: 'KOF leading indicator', keys: ['kof leading indicators'], impact: 1, sign: 1, why: 'Points to growth in the coming months. 100 is normal.' },
    ],
    gauges: [
      { id: 'headline', name: 'CPI inflation', keys: ['inflation rate yoy'], marks: [[-1, 15], [0, 35], [2, 65], [3, 85]] },
      { id: 'import', name: 'Producer and import prices', keys: ['producer & import prices yoy'], marks: [[-5, 15], [-2, 35], [3, 65], [5, 85]] },
      rise(), growth(),
      { id: 'pmi', name: 'Manufacturing PMI', keys: ['procure.ch manufacturing pmi'], marks: [[43, 15], [48, 35], [58, 65], [63, 85]] },
    ],
    shocks: [
      { up: true, what: 'The franc falls and imports get dearer', watch: 'EUR/CHF, producer and import prices' },
      { up: true, what: 'Inflation reaches 2% or more', watch: 'CPI' },
      { up: true, what: 'An energy shock in Europe', watch: 'Producer and import prices, CPI' },
      { up: false, what: 'Investors flee into the franc and it jumps', watch: 'EUR/CHF. The bank can also go below zero or buy foreign currency' },
      { up: false, what: 'Prices start to fall', watch: 'CPI below zero' },
      { up: false, what: 'Exports slump', watch: 'KOF, manufacturing PMI, GDP' },
    ],
  },
};
