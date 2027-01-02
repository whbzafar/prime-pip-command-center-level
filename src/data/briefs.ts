/**
 * The Brief of every category and every tool inside a category, in simple English and simple Urdu: what it is for, how to use it, what you gain.
 * Keys: the category id, or "CATEGORY/TOOL" for a tool inside it. briefs.test.ts fails when a category or tool has no Brief, so a new one can never be forgotten.
 */
import { groupTitle } from '../components/fundamentalAnalysis/marketGroups';

export type Two = readonly [en: string, ur: string];
export interface CategoryBrief { name: Two; what: Two; how: Two[]; why: Two[]; note?: Two }

const DESK: Record<string, CategoryBrief> = {
  DASHBOARD: {
    name: ['Dashboard', 'ڈیش بورڈ'],
    what: ['Your start page. It shows your account, your risk for today and how well you are trading, all on one screen.', 'یہ آپ کا پہلا صفحہ ہے۔ یہاں آپ کا اکاؤنٹ، آج کا رسک اور آپ کی ٹریڈنگ کی کارکردگی ایک ہی جگہ نظر آتی ہے۔'],
    how: [
      ['Look at “Next trade readiness” first. It tells you if you should trade now or wait.', 'سب سے پہلے “Next trade readiness” دیکھیں۔ یہ بتاتا ہے کہ ابھی ٹریڈ کرنی چاہیے یا انتظار۔'],
      ['Press “Log trade” to save a trade, or “Lot size” to work out the right size.', 'ٹریڈ محفوظ کرنے کے لیے “Log trade” دبائیں، یا درست سائز جاننے کے لیے “Lot size”۔'],
      ['Press “Switch account” if you use more than one account.', 'اگر آپ کے ایک سے زیادہ اکاؤنٹ ہیں تو “Switch account” دبائیں۔'],
      ['Open your scores (risk, psychology, discipline) to see why they went up or down.', 'اپنے اسکور (رسک، نفسیات، نظم و ضبط) کھول کر دیکھیں کہ وہ کیوں بڑھے یا کم ہوئے۔'],
    ],
    why: [['You see in ten seconds if today is a good day to trade.', 'دس سیکنڈ میں پتا چل جاتا ہے کہ آج ٹریڈ کرنا ٹھیک ہے یا نہیں۔'], ['You notice early when you are taking too much risk.', 'اگر رسک زیادہ ہو رہا ہو تو آپ کو وقت پر پتا چل جاتا ہے۔']],
  },
  PRE_TRADE_PLAN: {
    name: ['Pre-Trade Plan', 'ٹریڈ سے پہلے کا پلان'],
    what: ['A checklist in three phases that you finish before you open a trade.', 'تین مرحلوں کی چیک لسٹ جو آپ ٹریڈ کھولنے سے پہلے مکمل کرتے ہیں۔'],
    how: [
      ['Phase 1: check the news and the COT report, then your time frames and the five conditions.', 'پہلا مرحلہ: خبریں اور COT رپورٹ دیکھیں، پھر ٹائم فریم اور پانچ شرطیں چیک کریں۔'],
      ['Phase 2: set your stop loss, lot size and reward. The reward should be at least twice the risk.', 'دوسرا مرحلہ: اسٹاپ لاس، لاٹ سائز اور منافع طے کریں۔ منافع رسک سے کم از کم دگنا ہو۔'],
      ['Phase 3: write the trade into your journal.', 'تیسرا مرحلہ: ٹریڈ کو اپنے جرنل میں لکھیں۔'],
      ['If one step is not ready, do not take the trade.', 'اگر کوئی ایک قدم بھی پورا نہ ہو تو ٹریڈ نہ لیں۔'],
    ],
    why: [['It stops trades that come from excitement and not from a plan.', 'یہ جذبات میں لی گئی ٹریڈ سے روکتا ہے۔'], ['Every trade starts with a clear stop loss and size.', 'ہر ٹریڈ واضح اسٹاپ لاس اور سائز کے ساتھ شروع ہوتی ہے۔']],
  },
  LOT_SIZE: {
    name: ['Lot Size Calculator', 'لاٹ سائز کیلکولیٹر'],
    what: ['It tells you how big your position should be, so a loss never costs more than you decided.', 'یہ بتاتا ہے کہ آپ کی پوزیشن کتنی بڑی ہو، تاکہ نقصان آپ کی طے کی ہوئی رقم سے زیادہ نہ ہو۔'],
    how: [
      ['Choose the market and your risk: 0.25%, 0.5%, 1% or 2%.', 'مارکیٹ اور اپنا رسک چنیں: 0.25، 0.5، 1 یا 2 فیصد۔'],
      ['Enter the stop loss in pips, or enter your entry price and stop price.', 'اسٹاپ لاس پپس میں لکھیں، یا انٹری اور اسٹاپ کی قیمت لکھیں۔'],
      ['Press “Calculate lot size” and use that number in your broker app.', '“Calculate lot size” دبائیں اور وہی نمبر اپنے بروکر میں استعمال کریں۔'],
      ['With “Manual lot size checker” you see the risk of a size you already have in mind.', '“Manual lot size checker” سے آپ اپنے سوچے ہوئے سائز کا رسک دیکھ سکتے ہیں۔'],
    ],
    why: [['No guessing: the size is calculated.', 'کوئی اندازہ نہیں، سائز حساب سے نکلتا ہے۔'], ['One bad trade cannot destroy your account.', 'ایک خراب ٹریڈ آپ کا اکاؤنٹ ختم نہیں کر سکتی۔']],
  },
  RISK: {
    name: ['Risk Management', 'رسک مینجمنٹ'],
    what: ['The rules that protect your money: risk per trade, loss limit per day and when to stop.', 'وہ اصول جو آپ کے پیسے کی حفاظت کرتے ہیں: ہر ٹریڈ کا رسک، دن کے نقصان کی حد، اور کب رکنا ہے۔'],
    how: [
      ['Read the eight short rules from top to bottom once.', 'آٹھ چھوٹے اصول ایک بار اوپر سے نیچے تک پڑھیں۔'],
      ['Add your own rules with “Add custom rule”.', '“Add custom rule” سے اپنے اصول شامل کریں۔'],
      ['Press “Size this risk” to go straight to the Lot Size Calculator.', '“Size this risk” دبائیں تو سیدھا لاٹ سائز کیلکولیٹر کھل جاتا ہے۔'],
    ],
    why: [['You stay in the game even after a losing week.', 'نقصان والے ہفتے کے بعد بھی آپ مارکیٹ میں رہتے ہیں۔'], ['It helps you keep the rules of a funded account.', 'فنڈڈ اکاؤنٹ کے اصول پورے کرنے میں مدد ملتی ہے۔']],
  },
  JOURNAL: {
    name: ['Trade Journal', 'ٹریڈ جرنل'],
    what: ['Your trading diary. Every trade is saved with its picture, result and reason.', 'آپ کی ٹریڈنگ ڈائری۔ ہر ٹریڈ تصویر، نتیجے اور وجہ کے ساتھ محفوظ ہوتی ہے۔'],
    how: [
      ['Press “Record new trade”, or upload a chart picture and let the form fill itself.', '“Record new trade” دبائیں، یا چارٹ کی تصویر ڈالیں تاکہ فارم خود بھر جائے۔'],
      ['Write how you felt and which mistake you made, if any.', 'لکھیں کہ آپ کیسا محسوس کر رہے تھے اور کوئی غلطی ہوئی تو کون سی۔'],
      ['Open “Win/loss diagnostic” to see which mistakes cost you the most.', '“Win/loss diagnostic” کھولیں اور دیکھیں کون سی غلطی سب سے مہنگی پڑی۔'],
    ],
    why: [['You learn from your own trades, not from guesses.', 'آپ اندازوں سے نہیں بلکہ اپنی ٹریڈز سے سیکھتے ہیں۔'], ['After 20 trades you clearly see what works for you.', 'بیس ٹریڈز کے بعد صاف نظر آتا ہے کہ آپ کے لیے کیا کام کرتا ہے۔']],
  },
  COMPOUNDING: {
    name: ['Compounding Tools', 'کمپاؤنڈنگ ٹولز'],
    what: ['It shows how an account could grow if you add small gains step by step.', 'یہ دکھاتا ہے کہ چھوٹے چھوٹے منافع جمع ہونے سے اکاؤنٹ کتنا بڑھ سکتا ہے۔'],
    how: [
      ['Enter your balance, your currency and a realistic gain per day, week or month.', 'اپنا بیلنس، کرنسی اور روزانہ، ہفتہ وار یا ماہانہ مناسب منافع لکھیں۔'],
      ['Choose how long: one week up to twelve months.', 'مدت چنیں: ایک ہفتے سے بارہ مہینے تک۔'],
      ['Open “Real data comparison” to compare the plan with your real trades.', '“Real data comparison” کھول کر پلان کا اپنی اصل ٹریڈز سے موازنہ کریں۔'],
    ],
    why: [['You see that patience brings more than one big risky trade.', 'آپ دیکھتے ہیں کہ صبر ایک بڑی خطرناک ٹریڈ سے بہتر ہے۔'], ['You set targets that you can really reach.', 'آپ ایسے ہدف بناتے ہیں جو واقعی حاصل ہو سکیں۔']],
    note: ['This is a calculation, not a promise of profit.', 'یہ صرف حساب ہے، منافع کا وعدہ نہیں۔'],
  },
};

const MARKETS: Record<string, CategoryBrief> = {
  FUNDAMENTAL_INDICATORS: {
    name: ['Fundamental Indicators', 'فنڈامینٹل انڈیکیٹرز'],
    what: ['It reads the economy for you and says how strong or weak each currency, gold, shares and crypto are.', 'یہ معیشت کو آپ کے لیے پڑھتا ہے اور بتاتا ہے کہ ہر کرنسی، گولڈ، شیئرز اور کرپٹو کتنے مضبوط یا کمزور ہیں۔'],
    how: [
      ['Choose one of the seven boxes at the top, for example Fundamentals, COT report or Market Explorer.', 'اوپر سات خانوں میں سے ایک چنیں، مثلاً Fundamentals، COT رپورٹ یا Market Explorer۔'],
      ['A score above zero means bullish, below zero means bearish. Near zero means no clear direction.', 'زیرو سے اوپر اسکور تیزی، زیرو سے نیچے مندی ہے۔ زیرو کے قریب کوئی واضح سمت نہیں۔'],
      ['Press “Brief” next to a market to read the reasons in English or Urdu.', 'کسی مارکیٹ کے ساتھ “Brief” دبائیں اور وجہ انگریزی یا اردو میں پڑھیں۔'],
    ],
    why: [['You trade with the strong side, not against it.', 'آپ مضبوط طرف کے ساتھ ٹریڈ کرتے ہیں، اس کے خلاف نہیں۔'], ['You save hours of reading reports.', 'گھنٹوں رپورٹیں پڑھنے کا وقت بچتا ہے۔']],
    note: ['A score is an estimate from real data. It does not guarantee the next move.', 'اسکور اصل ڈیٹا سے نکلا اندازہ ہے، اگلی حرکت کی ضمانت نہیں۔'],
  },
  'FUNDAMENTAL_INDICATORS/ANALYSIS': {
    name: ['Fundamentals', 'فنڈامینٹلز'],
    what: ['One score per market, made from interest rates, inflation, jobs, growth and other real figures.', 'ہر مارکیٹ کا ایک اسکور، جو شرح سود، مہنگائی، نوکریوں، ترقی اور دوسرے اصل اعداد سے بنتا ہے۔'],
    how: [
      ['Choose a group: Forex, Commodities, Indices, Stocks, Crypto and more.', 'گروپ چنیں: فاریکس، کموڈیٹیز، انڈیکس، اسٹاکس، کرپٹو وغیرہ۔'],
      ['Press a market to see which facts push it up and which push it down.', 'مارکیٹ پر دبائیں اور دیکھیں کون سی باتیں اسے اوپر اور کون سی نیچے لے جا رہی ہیں۔'],
      ['Open “Top bullish / bearish” to see the strongest and weakest markets at once.', '“Top bullish / bearish” کھولیں تو سب سے مضبوط اور کمزور مارکیٹ ایک ساتھ نظر آتی ہیں۔'],
    ],
    why: [['You find the strongest currency against the weakest one.', 'آپ سب سے مضبوط کرنسی کو سب سے کمزور کے مقابلے میں ڈھونڈ لیتے ہیں۔'], ['Every score shows its reasons and its source.', 'ہر اسکور اپنی وجہ اور ذریعہ دکھاتا ہے۔']],
  },
  'FUNDAMENTAL_INDICATORS/SEVERITY_REPORT': {
    name: ['CFTC COT report', 'COT رپورٹ'],
    what: ['The official weekly report of the US authority CFTC. It shows if big funds are buying or selling.', 'امریکی ادارے CFTC کی ہفتہ وار سرکاری رپورٹ۔ یہ دکھاتی ہے کہ بڑے فنڈز خرید رہے ہیں یا بیچ رہے ہیں۔'],
    how: [
      ['Choose currencies, commodities, indices, bonds or crypto.', 'کرنسی، کموڈیٹیز، انڈیکس، بانڈز یا کرپٹو چنیں۔'],
      ['Look at the net position: positive means more buyers, negative means more sellers.', 'نیٹ پوزیشن دیکھیں: مثبت یعنی خریدار زیادہ، منفی یعنی بیچنے والے زیادہ۔'],
      ['Compare this week with last week to see if they are adding or leaving.', 'اس ہفتے کا پچھلے ہفتے سے موازنہ کریں کہ وہ بڑھا رہے ہیں یا نکل رہے ہیں۔'],
    ],
    why: [['You know on which side the big money stands.', 'آپ جانتے ہیں کہ بڑا پیسہ کس طرف ہے۔'], ['Extreme positions warn you of a possible turn.', 'حد سے زیادہ پوزیشن ممکنہ موڑ کی خبر دیتی ہے۔']],
    note: ['The report comes out every Friday and shows the state of the Tuesday before.', 'رپورٹ ہر جمعہ آتی ہے اور اس سے پہلے منگل کی صورتحال دکھاتی ہے۔'],
  },
  'FUNDAMENTAL_INDICATORS/SENTIMENT': {
    name: ['Trader sentiment', 'ٹریڈرز کا رجحان'],
    what: ['It shows how many normal traders are buying and how many are selling right now.', 'یہ دکھاتا ہے کہ اس وقت کتنے عام ٹریڈر خرید رہے ہیں اور کتنے بیچ رہے ہیں۔'],
    how: [
      ['Choose a group, then sort by “Most one-sided”.', 'گروپ چنیں، پھر “Most one-sided” سے ترتیب دیں۔'],
      ['When 70% or more stand on one side, be careful on that side.', 'جب 70 فیصد یا زیادہ لوگ ایک طرف ہوں تو اس طرف احتیاط کریں۔'],
    ],
    why: [['The crowd is often wrong at turning points. You see that early.', 'موڑ پر ہجوم اکثر غلط ہوتا ہے۔ آپ کو یہ پہلے نظر آ جاتا ہے۔'], ['It confirms or questions your own idea.', 'یہ آپ کے اپنے خیال کی تصدیق کرتا ہے یا اس پر سوال اٹھاتا ہے۔']],
  },
  'FUNDAMENTAL_INDICATORS/GEX': {
    name: ['GEX Radar', 'GEX ریڈار'],
    what: ['It shows price levels where big options dealers must buy or sell. Price often slows down or speeds up there.', 'یہ وہ قیمتیں دکھاتا ہے جہاں آپشنز کے بڑے ڈیلرز کو خریدنا یا بیچنا پڑتا ہے۔ وہاں قیمت اکثر سست یا تیز ہو جاتی ہے۔'],
    how: [
      ['Choose “Beginner” and press “Take the tour” the first time.', 'پہلی بار “Beginner” چنیں اور “Take the tour” دبائیں۔'],
      ['Choose a market such as gold, S&P 500 or EUR/USD.', 'گولڈ، S&P 500 یا EUR/USD جیسی مارکیٹ چنیں۔'],
      ['Copy the levels with “Copy levels” and mark them in your chart.', '“Copy levels” سے لیول کاپی کریں اور اپنے چارٹ پر لگائیں۔'],
    ],
    why: [['You know where price may stop or break out.', 'آپ جانتے ہیں کہ قیمت کہاں رک سکتی ہے یا ٹوٹ سکتی ہے۔'], ['You see if the market is calm or nervous.', 'آپ دیکھتے ہیں کہ مارکیٹ پرسکون ہے یا گھبرائی ہوئی۔']],
  },
  'FUNDAMENTAL_INDICATORS/UNIVERSE': {
    name: ['Financial Universe', 'فنانشل یونیورس'],
    what: ['A map of all markets. Bullish, bearish and neutral ones are shown together.', 'تمام مارکیٹس کا نقشہ۔ تیزی، مندی اور غیر جانبدار مارکیٹ ایک ساتھ نظر آتی ہیں۔'],
    how: [
      ['Choose “Pairs” or “Single assets”.', '“Pairs” یا “Single assets” چنیں۔'],
      ['Press “Bullish”, “Bearish” or “Neutral” to see only that side.', 'صرف ایک طرف دیکھنے کے لیے “Bullish”، “Bearish” یا “Neutral” دبائیں۔'],
      ['Press a market to open its details.', 'تفصیل کے لیے مارکیٹ پر دبائیں۔'],
    ],
    why: [['You get an overview of the whole market in one look.', 'ایک نظر میں پوری مارکیٹ کا جائزہ مل جاتا ہے۔'], ['You find ideas you would have missed.', 'ایسے مواقع ملتے ہیں جو آپ سے رہ جاتے۔']],
  },
  'FUNDAMENTAL_INDICATORS/SCENARIO': {
    name: ['Scenario Lab', 'سیناریو لیب'],
    what: ['Interest rates and yields of eight central banks: today’s rate, the next meeting and the history.', 'آٹھ مرکزی بینکوں کی شرح سود اور ییلڈز: آج کی شرح، اگلی میٹنگ اور پرانی تاریخ۔'],
    how: [
      ['Press a currency to open its central bank.', 'کسی کرنسی پر دبائیں تو اس کا مرکزی بینک کھل جاتا ہے۔'],
      ['Switch between “Policy rates” and “Yields”.', '“Policy rates” اور “Yields” کے درمیان بدلیں۔'],
      ['Read “What moves the policy rate?” and the short Urdu summary.', '“What moves the policy rate?” اور مختصر اردو خلاصہ پڑھیں۔'],
      ['In the box “Before the … rate decision” see every report that comes out before the next decision: the date, how often a year, on which days, and how strongly it counts.', '“Before the … rate decision” والے خانے میں اگلے فیصلے سے پہلے آنے والی ہر رپورٹ دیکھیں: تاریخ، سال میں کتنی بار، کن دنوں میں، اور اس کا اثر کتنا ہے۔'],
      ['Press “Full year” for all twelve months, or “What moves rates” to see which readings push rates up or down, also in extreme cases.', 'پورے بارہ مہینوں کے لیے “Full year” دبائیں۔ “What moves rates” دکھاتا ہے کہ کون سے اعداد شرح کو اوپر یا نیچے دھکیلتے ہیں، شدید صورت میں بھی۔'],
    ],
    why: [['Interest rates move currencies more than anything else. Here you see them all together.', 'شرح سود کرنسیوں کو سب سے زیادہ ہلاتی ہے۔ یہاں سب ایک ساتھ نظر آتی ہیں۔'], ['You are never surprised by a central bank date.', 'مرکزی بینک کی تاریخ آپ کو کبھی اچانک نہیں پکڑتی۔']],
  },
  'FUNDAMENTAL_INDICATORS/EXPLORER': {
    name: ['Market Explorer', 'مارکیٹ ایکسپلورر'],
    what: ['The terminal builds groups by itself, for example all banks, all Pakistani shares or everything moved by the dollar.', 'ٹرمینل خود گروپ بناتا ہے، مثلاً تمام بینک، تمام پاکستانی شیئرز، یا وہ سب جو ڈالر سے چلتے ہیں۔'],
    how: [
      ['Choose a group on the left. The number shows how many markets are in it.', 'بائیں طرف گروپ چنیں۔ نمبر بتاتا ہے کہ اس میں کتنی مارکیٹس ہیں۔'],
      ['The bar shows how many are positive and how many are negative.', 'پٹی دکھاتی ہے کہ کتنی مثبت اور کتنی منفی ہیں۔'],
      ['Search by name or sort by score, then press “Brief” to read the reasons.', 'نام سے تلاش کریں یا اسکور سے ترتیب دیں، پھر وجہ پڑھنے کے لیے “Brief” دبائیں۔'],
    ],
    why: [['You see which sector or region is strong today.', 'آپ دیکھتے ہیں کہ آج کون سا شعبہ یا علاقہ مضبوط ہے۔'], ['New groups appear by themselves when the data allows it, and leave when it gets too old.', 'ڈیٹا ہو تو نئے گروپ خود آ جاتے ہیں، اور ڈیٹا پرانا ہو جائے تو خود ہٹ جاتے ہیں۔']],
  },
  'FUNDAMENTAL_INDICATORS/RANKINGS': {
    name: ['Top bullish / bearish', 'سب سے زیادہ تیزی اور مندی'],
    what: ['All 28 currency pairs in order, from the strongest bullish to the strongest bearish.', 'تمام 28 کرنسی جوڑے ترتیب سے، سب سے زیادہ تیزی سے لے کر سب سے زیادہ مندی تک۔'],
    how: [['Look at the top and the bottom of the list. There the picture is clearest.', 'فہرست کا سب سے اوپر اور سب سے نیچے والا حصہ دیکھیں۔ وہاں تصویر سب سے واضح ہوتی ہے۔'], ['Press a pair for its full analysis, or the chart sign to open its chart.', 'مکمل تجزیے کے لیے جوڑے پر دبائیں، یا چارٹ کے نشان سے چارٹ کھولیں۔']],
    why: [['You find the pairs worth your time in a few seconds.', 'چند سیکنڈ میں پتا چل جاتا ہے کہ کن جوڑوں پر وقت لگانا چاہیے۔']],
  },
  'FUNDAMENTAL_INDICATORS/PAIRS': {
    name: ['Pairs', 'کرنسی جوڑے'],
    what: ['The full comparison of two currencies: which one is stronger and why.', 'دو کرنسیوں کا مکمل موازنہ: کون سی مضبوط ہے اور کیوں۔'],
    how: [['Choose a pair and read the verdict.', 'جوڑا چنیں اور فیصلہ پڑھیں۔'], ['Look at “Event risk”. If big news comes within 24 hours, wait or trade smaller.', '“Event risk” دیکھیں۔ اگر 24 گھنٹے میں بڑی خبر ہے تو انتظار کریں یا چھوٹا سائز لیں۔']],
    why: [['You see both sides and not only the one you like.', 'آپ دونوں طرف دیکھتے ہیں، صرف اپنی پسند کی نہیں۔']],
  },
  'FUNDAMENTAL_INDICATORS/PICKS': {
    name: ['Top picks, long-term', 'لمبی مدت کے بہترین'],
    what: ['Companies with the best business figures for the long term.', 'لمبی مدت کے لیے وہ کمپنیاں جن کے کاروباری اعداد سب سے اچھے ہیں۔'],
    how: [['Read why a company is on the list and compare several.', 'پڑھیں کہ کمپنی فہرست میں کیوں ہے اور کئی کمپنیوں کا موازنہ کریں۔'], ['Save the list with “Download PDF”.', '“Download PDF” سے فہرست محفوظ کریں۔']],
    why: [['A good starting point for your own investment research.', 'سرمایہ کاری کی اپنی تحقیق کے لیے اچھا آغاز۔']],
    note: ['Good business figures are not a price forecast and not personal advice.', 'اچھے کاروباری اعداد قیمت کی پیش گوئی یا ذاتی مشورہ نہیں ہیں۔'],
  },
  'FUNDAMENTAL_INDICATORS/INDIA': {
    name: ['Indian market', 'بھارتی مارکیٹ'],
    what: ['The Indian stock market: indices, fear gauge, economy and companies.', 'بھارتی اسٹاک مارکیٹ: انڈیکس، ڈر کا پیمانہ، معیشت اور کمپنیاں۔'],
    how: [['Look at the indices and the fear gauge first.', 'پہلے انڈیکس اور ڈر کا پیمانہ دیکھیں۔'], ['Tap a company to see the figures that matter for its business, in simple words.', 'کمپنی پر دبائیں اور اس کے کاروبار کے اہم اعداد آسان الفاظ میں دیکھیں۔']],
    why: [['You understand a large neighbouring market in one place.', 'ایک بڑی پڑوسی مارکیٹ ایک ہی جگہ سمجھ آ جاتی ہے۔']],
    note: ['Prices can be delayed.', 'قیمتیں کچھ تاخیر سے آ سکتی ہیں۔'],
  },
  'FUNDAMENTAL_INDICATORS/PKNEWS': {
    name: ['Pakistan news', 'پاکستان کی خبریں'],
    what: ['Live news about the Pakistani market and economy.', 'پاکستانی مارکیٹ اور معیشت کی لائیو خبریں۔'],
    how: [['Choose a topic at the top.', 'اوپر سے موضوع چنیں۔'], ['Press a story to read it at the original newspaper.', 'خبر پر دبائیں اور اصل اخبار میں پڑھیں۔']],
    why: [['You follow local news without opening many websites.', 'بہت سی ویب سائٹس کھولے بغیر مقامی خبریں مل جاتی ہیں۔']],
  },
  'FUNDAMENTAL_INDICATORS/CORRELATIONS': {
    name: ['Correlations', 'باہمی تعلق'],
    what: ['It shows which markets move together and which move against each other.', 'یہ دکھاتا ہے کہ کون سی مارکیٹس ایک ساتھ چلتی ہیں اور کون سی الٹی سمت میں۔'],
    how: [['Near +1 means they move together. Near −1 means opposite. Near 0 means no link.', '+1 کے قریب: ایک ساتھ چلتی ہیں۔ −1 کے قریب: الٹی چلتی ہیں۔ 0 کے قریب: کوئی تعلق نہیں۔'], ['Compare 30 days with 90 days to see if the link is changing.', '30 دن کا 90 دن سے موازنہ کریں کہ تعلق بدل رہا ہے یا نہیں۔']],
    why: [['You do not take the same risk twice, for example with EUR/USD and GBP/USD.', 'آپ ایک ہی رسک دو بار نہیں لیتے، مثلاً EUR/USD اور GBP/USD میں۔']],
  },
  'FUNDAMENTAL_INDICATORS/JOBS': {
    name: ['Update jobs', 'خودکار اپ ڈیٹس'],
    what: ['It shows which data the terminal updates by itself and when it last did so.', 'یہ دکھاتا ہے کہ ٹرمینل کون سا ڈیٹا خود اپ ڈیٹ کرتا ہے اور آخری بار کب کیا۔'],
    how: [['Look at the time of the last update of each job.', 'ہر کام کی آخری اپ ڈیٹ کا وقت دیکھیں۔'], ['If one is late, the values of that source are older.', 'اگر کوئی دیر سے ہے تو اس ذریعے کے اعداد پرانے ہیں۔']],
    why: [['You always know how fresh the figures are.', 'آپ کو ہمیشہ پتا ہوتا ہے کہ اعداد کتنے تازہ ہیں۔']],
  },
  FUNDAMENTAL_CALENDAR: {
    name: ['Live News Calendar', 'لائیو نیوز کیلنڈر'],
    what: ['All important economic news with its time, forecast and result, in your own time zone.', 'تمام اہم معاشی خبریں، ان کا وقت، اندازہ اور نتیجہ، آپ کے اپنے وقت کے مطابق۔'],
    how: [
      ['Choose Today, Tomorrow, This week, Next week or a month.', 'آج، کل، یہ ہفتہ، اگلا ہفتہ یا مہینہ چنیں۔'],
      ['Press “High” to see only the news that really moves the market.', 'صرف بڑی خبریں دیکھنے کے لیے “High” دبائیں۔'],
      ['Compare “Actual” with “Forecast”. A big difference moves the price.', '“Actual” کا “Forecast” سے موازنہ کریں۔ بڑا فرق قیمت کو ہلاتا ہے۔'],
      ['Open “Breaking News” for headlines of the moment.', 'تازہ خبروں کے لیے “Breaking News” کھولیں۔'],
    ],
    why: [['You do not open a trade one minute before big news.', 'آپ بڑی خبر سے ایک منٹ پہلے ٹریڈ نہیں کھولتے۔'], ['You understand why the price suddenly moved.', 'آپ سمجھتے ہیں کہ قیمت اچانک کیوں ہلی۔']],
  },
  PRO_TRADING: {
    name: ['Premium TradingView', 'پریمیم ٹریڈنگ ویو'],
    what: ['Your main chart: live prices, drawing tools, indicators and the SBT model on one screen.', 'آپ کا مرکزی چارٹ: لائیو قیمتیں، ڈرائنگ ٹولز، انڈیکیٹرز اور SBT ماڈل ایک ہی اسکرین پر۔'],
    how: [
      ['Choose a market from the list, for example gold.', 'فہرست سے مارکیٹ چنیں، مثلاً گولڈ۔'],
      ['Use “Pro Chart” for the terminal’s own chart or “TradingView” for the original chart.', 'ٹرمینل کے اپنے چارٹ کے لیے “Pro Chart”، یا اصل چارٹ کے لیے “TradingView” استعمال کریں۔'],
      ['Draw with the tools on the left. Press full screen for more room.', 'بائیں طرف کے ٹولز سے ڈرا کریں۔ زیادہ جگہ کے لیے فل اسکرین کریں۔'],
      ['The numbers next to the pairs are the fundamental scores.', 'جوڑوں کے ساتھ لکھے نمبر فنڈامینٹل اسکور ہیں۔'],
      ['SBT shows its last levels at once. “Updating to the live candle” means the newest candle is being added.', 'SBT اپنے آخری لیولز فوراً دکھاتا ہے۔ “Updating to the live candle” کا مطلب ہے کہ تازہ کینڈل شامل ہو رہی ہے۔'],
    ],
    why: [['Chart, model and fundamentals are together. You do not need five windows.', 'چارٹ، ماڈل اور فنڈامینٹل ایک ساتھ ہیں۔ پانچ ونڈوز کی ضرورت نہیں۔'], ['Your drawings stay saved.', 'آپ کی ڈرائنگ محفوظ رہتی ہے۔']],
  },
  CHART_ANALYSIS: {
    name: ['Unlimited Chart Analysis', 'ان لمیٹڈ چارٹ اینالیسس'],
    what: ['Several live charts next to each other, without a limit on pairs or indicators.', 'ایک ساتھ کئی لائیو چارٹس، جوڑوں یا انڈیکیٹرز کی کوئی حد نہیں۔'],
    how: [
      ['Choose how many charts you want: 1, 2, 3, 4, 6 or 8.', 'چنیں کہ کتنے چارٹس چاہئیں: 1، 2، 3، 4، 6 یا 8۔'],
      ['Turn on “Sync symbol” to see one market in many time frames.', 'ایک مارکیٹ کئی ٹائم فریم میں دیکھنے کے لیے “Sync symbol” آن کریں۔'],
      ['“Multi-timeframe” opens 15 minutes, 1 hour, 4 hours and daily with one press.', '“Multi-timeframe” ایک بٹن سے 15 منٹ، 1 گھنٹہ، 4 گھنٹے اور روزانہ کھول دیتا ہے۔'],
    ],
    why: [['You see the big picture and the entry at the same time.', 'بڑی تصویر اور انٹری ایک ساتھ نظر آتی ہے۔'], ['You compare gold, dollar and yields side by side.', 'گولڈ، ڈالر اور ییلڈز کا ساتھ ساتھ موازنہ کر سکتے ہیں۔']],
  },
  BACKTESTING: {
    name: ['Backtesting', 'بیک ٹیسٹنگ'],
    what: ['Practise on old charts. The candles appear one by one, as if it were live.', 'پرانے چارٹ پر مشق کریں۔ کینڈلز ایک ایک کر کے آتی ہیں جیسے لائیو ہو۔'],
    how: [
      ['Choose the market and time frame, then press “Start replay” and pick a day.', 'مارکیٹ اور ٹائم فریم چنیں، پھر “Start replay” دبا کر دن چنیں۔'],
      ['Move forward candle by candle. Press “Buy” or “Sell” when your setup appears.', 'ایک ایک کینڈل آگے بڑھائیں۔ سیٹ اپ آئے تو “Buy” یا “Sell” دبائیں۔'],
      ['Turn on “Funded challenge” to practise with the rules of a prop firm.', 'پراپ فرم کے اصولوں کے ساتھ مشق کے لیے “Funded challenge” آن کریں۔'],
      ['Save your trades with “Export trades”.', '“Export trades” سے اپنی ٹریڈز محفوظ کریں۔'],
    ],
    why: [['You gain months of experience in a few evenings, without losing money.', 'پیسہ کھوئے بغیر چند شاموں میں مہینوں کا تجربہ ملتا ہے۔'], ['You find out if your strategy really works.', 'پتا چلتا ہے کہ آپ کی حکمت عملی واقعی کام کرتی ہے یا نہیں۔']],
  },
  FREEHAND_WORKSPACE: {
    name: ['Freehand Canvas', 'فری ہینڈ کینوس'],
    what: ['A free drawing board. Sketch your setup, or mark a chart picture.', 'آزاد ڈرائنگ بورڈ۔ اپنا سیٹ اپ بنائیں یا چارٹ کی تصویر پر نشان لگائیں۔'],
    how: [
      ['Press “Upload” to open a chart picture, or start on the empty board.', 'چارٹ کی تصویر کھولنے کے لیے “Upload” دبائیں، یا خالی بورڈ پر شروع کریں۔'],
      ['Use Pencil, Text, Rectangle or Fib Retracement from the bar.', 'پٹی سے Pencil، Text، Rectangle یا Fib Retracement استعمال کریں۔'],
      ['Keep the picture with “Save” or “Download”.', 'تصویر رکھنے کے لیے “Save” یا “Download” دبائیں۔'],
    ],
    why: [['What you draw yourself, you understand better.', 'جو آپ خود بناتے ہیں وہ بہتر سمجھ آتا ہے۔'], ['You can explain a setup to a friend or student with one picture.', 'ایک تصویر سے دوست یا طالب علم کو سیٹ اپ سمجھا سکتے ہیں۔']],
  },
  META5_PREMIUM: {
    name: ['MT5', 'ایم ٹی 5'],
    what: ['MetaTrader inside the terminal. Open a demo, or sign in to a supported MT4 server.', 'ٹرمینل کے اندر میٹا ٹریڈر۔ ڈیمو کھولیں یا MT4 کے سرور میں لاگ اِن کریں۔'],
    how: [
      ['Press “MT5 demo” to practise with play money.', 'فرضی پیسوں سے مشق کے لیے “MT5 demo” دبائیں۔'],
      ['Press “MT4” if your broker uses MT4.', 'اگر آپ کا بروکر MT4 استعمال کرتا ہے تو “MT4” دبائیں۔'],
      ['Press “Help” if the sign-in does not work.', 'لاگ اِن نہ ہو تو “Help” دبائیں۔'],
    ],
    why: [['You plan and trade in the same place.', 'پلان اور ٹریڈ ایک ہی جگہ ہوتی ہے۔'], ['Beginners learn MetaTrader without any risk.', 'نئے لوگ بغیر رسک کے میٹا ٹریڈر سیکھ لیتے ہیں۔']],
  },
};

const RESEARCH: Record<string, CategoryBrief> = {
  MARKET_LAB: {
    name: ['Market Lab', 'مارکیٹ لیب'],
    what: ['Tools with real market data. Each one answers one simple question before you trade.', 'اصل مارکیٹ ڈیٹا کے ٹولز۔ ہر ٹول ٹریڈ سے پہلے ایک آسان سوال کا جواب دیتا ہے۔'],
    how: [
      ['Choose a tool at the top. Under its name you see the question it answers.', 'اوپر سے ٹول چنیں۔ اس کے نام کے نیچے وہ سوال لکھا ہے جس کا وہ جواب دیتا ہے۔'],
      ['Each tool has its own Brief button with a short explanation.', 'ہر ٹول کا اپنا “Brief” بٹن ہے جس میں مختصر وضاحت ہے۔'],
      ['At the bottom you always see the source and when the data was collected.', 'نیچے ہمیشہ ذریعہ اور ڈیٹا لینے کا وقت لکھا ہوتا ہے۔'],
    ],
    why: [['Professional tools that normally cost money, free inside your terminal.', 'پروفیشنل ٹولز جو عام طور پر پیسوں سے ملتے ہیں، یہاں مفت ہیں۔'], ['If a source does not answer, the tool says so. It never shows invented numbers.', 'اگر ذریعہ جواب نہ دے تو ٹول صاف بتا دیتا ہے۔ یہ کبھی فرضی نمبر نہیں دکھاتا۔']],
  },
  'MARKET_LAB/auto': {
    name: ['Built for today', 'آج کے لیے بنے ٹولز'],
    what: ['Tools the terminal builds by itself. It checks the fresh data every ten minutes and shows only answers that are complete.', 'وہ ٹولز جو ٹرمینل خود بناتا ہے۔ یہ ہر دس منٹ بعد تازہ ڈیٹا دیکھتا ہے اور صرف مکمل جواب دکھاتا ہے۔'],
    how: [
      ['Choose a question on the left, for example “Gold check” or “Fear or calm”.', 'بائیں طرف سوال چنیں، مثلاً “Gold check” یا “Fear or calm”۔'],
      ['Each tool has its own Brief, its source and the date of its data.', 'ہر ٹول کا اپنا Brief، ذریعہ اور ڈیٹا کی تاریخ ہے۔'],
      ['Come back later: tools appear when new data arrives and leave when it gets too old.', 'بعد میں دوبارہ دیکھیں: نیا ڈیٹا آئے تو ٹول آ جاتا ہے، پرانا ہو جائے تو ہٹ جاتا ہے۔'],
    ],
    why: [['You get the answer to today’s questions without searching.', 'آج کے سوالوں کا جواب بغیر ڈھونڈے مل جاتا ہے۔'], ['Nothing old and nothing invented is shown.', 'نہ پرانا ڈیٹا دکھایا جاتا ہے نہ فرضی۔']],
  },
  'MARKET_LAB/surprise': {
    name: ['Surprise index', 'سرپرائز انڈیکس'],
    what: ['It shows whose economic news was better or worse than experts expected.', 'یہ دکھاتا ہے کہ کس ملک کی معاشی خبریں ماہرین کے اندازے سے بہتر یا بری آئیں۔'],
    how: [
      ['Above zero: the news was better than expected. Below zero: worse.', 'زیرو سے اوپر: خبریں توقع سے بہتر۔ زیرو سے نیچے: توقع سے بری۔'],
      ['Switch between “Growth” and “Inflation”.', '“Growth” اور “Inflation” کے درمیان بدلیں۔'],
      ['Press a currency to see its line over six months and its latest results.', 'کرنسی پر دبائیں اور چھ مہینے کی لائن اور تازہ نتائج دیکھیں۔'],
    ],
    why: [['Currencies with good surprises often stay strong for some time.', 'اچھے سرپرائز والی کرنسی اکثر کچھ وقت مضبوط رہتی ہے۔'], ['You find pairs with a clear difference between the two countries.', 'ایسے جوڑے ملتے ہیں جن میں دونوں ملکوں کا فرق واضح ہو۔']],
  },
  'MARKET_LAB/hours': {
    name: ['Best hours', 'بہترین اوقات'],
    what: ['It shows at which hour gold, silver, oil or an index really moves, in your own time.', 'یہ دکھاتا ہے کہ گولڈ، سلور، تیل یا انڈیکس کس گھنٹے میں واقعی حرکت کرتے ہیں، آپ کے اپنے وقت میں۔'],
    how: [
      ['Choose the market. Tall bars are the lively hours.', 'مارکیٹ چنیں۔ اونچی پٹیاں زیادہ حرکت والے گھنٹے ہیں۔'],
      ['Look at “Used today”: how much of the usual daily move is already done.', '“Used today” دیکھیں: روز کی عام حرکت کا کتنا حصہ پہلے ہی ہو چکا ہے۔'],
      ['Compare the weekdays to see quiet and busy days.', 'ہفتے کے دنوں کا موازنہ کریں کہ کون سا دن سست اور کون سا تیز ہے۔'],
    ],
    why: [['You sit at the chart when it matters, not all day.', 'آپ سارا دن نہیں، صرف ضروری وقت پر چارٹ دیکھتے ہیں۔'], ['You do not enter late, when the day’s move is already over.', 'جب دن کی حرکت ختم ہو چکی ہو تو آپ دیر سے انٹری نہیں لیتے۔']],
  },
  'MARKET_LAB/ratios': {
    name: ['Gold compared', 'گولڈ کا موازنہ'],
    what: ['It shows if gold is expensive or cheap against silver, copper, oil and shares.', 'یہ دکھاتا ہے کہ گولڈ، سلور، کاپر، تیل اور شیئرز کے مقابلے میں مہنگا ہے یا سستا۔'],
    how: [
      ['Choose a comparison, for example “Gold / silver”.', 'موازنہ چنیں، مثلاً “Gold / silver”۔'],
      ['Read “higher than on … % of all days”. Above 90% is unusually high, below 10% unusually low.', '“higher than on … % of all days” پڑھیں۔ 90 فیصد سے اوپر غیر معمولی زیادہ، 10 فیصد سے نیچے غیر معمولی کم ہے۔'],
    ],
    why: [['You see if silver has some catching up to do.', 'پتا چلتا ہے کہ سلور کو ابھی گولڈ کے برابر آنا ہے یا نہیں۔'], ['You feel the mood: fear or confidence.', 'مارکیٹ کا مزاج پتا چلتا ہے: ڈر یا اعتماد۔']],
  },
  'MARKET_LAB/pulse': {
    name: ['US pulse', 'امریکی معیشت کی نبض'],
    what: ['The health of the US economy in a few cards: growth, real yield, money supply, stress and recession risk.', 'چند کارڈز میں امریکی معیشت کی صحت: ترقی، اصل ییلڈ، پیسے کی فراہمی، دباؤ اور کساد بازاری کا خطرہ۔'],
    how: [
      ['Read the short sentence on each card. It says what the number means.', 'ہر کارڈ کا چھوٹا جملہ پڑھیں۔ وہ نمبر کا مطلب بتاتا ہے۔'],
      ['For gold, look at “Real 10-year yield” first: falling helps gold, rising weighs on it.', 'گولڈ کے لیے پہلے “Real 10-year yield” دیکھیں: گرے تو گولڈ کو فائدہ، بڑھے تو نقصان۔'],
      ['The fear curve shows if the market is more nervous now than for later.', 'ڈر کی لائن بتاتی ہے کہ مارکیٹ ابھی زیادہ گھبرائی ہے یا بعد کے لیے۔'],
    ],
    why: [['The dollar and gold follow these figures.', 'ڈالر اور گولڈ انہی اعداد کے پیچھے چلتے ہیں۔'], ['You notice early when trouble builds up.', 'مشکل بڑھ رہی ہو تو پہلے پتا چل جاتا ہے۔']],
  },
  'MARKET_LAB/auctions': {
    name: ['Bond auctions', 'بانڈز کی نیلامی'],
    what: ['It shows how much buyers want US government bonds.', 'یہ دکھاتا ہے کہ خریدار امریکی حکومت کے بانڈز کتنے چاہتے ہیں۔'],
    how: [
      ['Look at “Bids per dollar” and compare it with “Usual”.', '“Bids per dollar” دیکھیں اور “Usual” سے موازنہ کریں۔'],
      ['“Weaker than usual” often pushes yields up. That can press gold down.', '“Weaker than usual” اکثر ییلڈز بڑھاتا ہے، جس سے گولڈ دب سکتا ہے۔'],
      ['Check “Next auctions” and be careful at that time.', '“Next auctions” دیکھیں اور اس وقت احتیاط کریں۔'],
    ],
    why: [['Few traders watch this. You understand moves that surprise others.', 'بہت کم ٹریڈر یہ دیکھتے ہیں۔ آپ وہ حرکت سمجھتے ہیں جو دوسروں کو حیران کرتی ہے۔']],
  },
  'MARKET_LAB/earnings': {
    name: ['Earnings', 'کمپنیوں کے نتائج'],
    what: ['It shows which big companies report soon and who earned more than expected.', 'یہ دکھاتا ہے کہ کون سی بڑی کمپنیاں جلد نتائج دیں گی اور کس نے توقع سے زیادہ کمایا۔'],
    how: [
      ['On the left you see the coming days, on the right the latest results.', 'بائیں طرف آنے والے دن ہیں، دائیں طرف تازہ نتائج۔'],
      ['Press “Over $10 bn” to see only the very big companies.', 'صرف بہت بڑی کمپنیاں دیکھنے کے لیے “Over $10 bn” دبائیں۔'],
      ['Compare the profit per share with the forecast.', 'فی شیئر منافع کا اندازے سے موازنہ کریں۔'],
    ],
    why: [['US100 and US500 often jump on these days. You are prepared.', 'ان دنوں US100 اور US500 اکثر اچھلتے ہیں۔ آپ تیار رہتے ہیں۔'], ['You do not hold a share through its report by accident.', 'آپ غلطی سے نتائج والے دن شیئر پکڑے نہیں رہتے۔']],
  },
  'MARKET_LAB/screener': {
    name: ['Stock screener', 'اسٹاک اسکرینر'],
    what: ['It searches through many companies and shows only those that fit your wishes.', 'یہ بہت سی کمپنیوں میں تلاش کر کے صرف وہ دکھاتا ہے جو آپ کی پسند کے مطابق ہوں۔'],
    how: [
      ['Press a ready search such as “Growing fast”, “Dividends” or “Strong and little debt”.', 'تیار تلاش دبائیں، مثلاً “Growing fast”، “Dividends” یا “Strong and little debt”۔'],
      ['Choose a region and a sector, or set your own limits with “Own limits”.', 'علاقہ اور شعبہ چنیں، یا “Own limits” سے اپنی حدیں خود طے کریں۔'],
      ['Press a column title to sort the list. A dash means the source has no figure.', 'فہرست ترتیب دینے کے لیے کالم کے نام پر دبائیں۔ لکیر کا مطلب ہے کہ ذریعے کے پاس نمبر نہیں۔'],
    ],
    why: [['From hundreds of companies you get a short list in seconds.', 'سینکڑوں کمپنیوں سے چند سیکنڈ میں چھوٹی فہرست مل جاتی ہے۔'], ['You decide with figures and not with rumours.', 'آپ افواہوں سے نہیں، اعداد سے فیصلہ کرتے ہیں۔']],
  },
  RESEARCH: {
    name: ['Academic Research', 'تعلیمی تحقیق'],
    what: ['Search millions of scientific papers about markets, trading and psychology.', 'مارکیٹ، ٹریڈنگ اور نفسیات پر لاکھوں سائنسی تحقیقی مضامین میں تلاش کریں۔'],
    how: [
      ['Write a topic in English, for example “gold price inflation”, and press “Search”.', 'انگریزی میں موضوع لکھیں، مثلاً “gold price inflation”، اور “Search” دبائیں۔'],
      ['Or press one of the ready topics.', 'یا پہلے سے دیے گئے موضوعات میں سے ایک دبائیں۔'],
      ['Read “Abstract / Overview” first. It is the short version of the paper.', 'پہلے “Abstract / Overview” پڑھیں۔ یہ مضمون کا خلاصہ ہے۔'],
    ],
    why: [['You learn what is proven and what is only an opinion.', 'پتا چلتا ہے کہ کیا ثابت ہے اور کیا صرف رائے ہے۔'], ['Useful for your own articles, videos and studies.', 'آپ کے مضامین، ویڈیوز اور پڑھائی کے لیے مفید۔']],
  },
  DAILY_DEV: {
    name: ['Daily Development', 'روزانہ کی بہتری'],
    what: ['Your daily plan as a trader: small habits, reviews and progress.', 'ٹریڈر کے طور پر آپ کا روزانہ کا پلان: چھوٹی عادتیں، جائزہ اور ترقی۔'],
    how: [
      ['Tick the habits of today. Add your own with “Add custom task”.', 'آج کی عادتوں پر نشان لگائیں۔ اپنی عادت “Add custom task” سے شامل کریں۔'],
      ['In the evening write a short “End-of-day review”.', 'شام کو مختصر “End-of-day review” لکھیں۔'],
      ['Start the “10-trade challenge” to practise discipline.', 'نظم و ضبط کی مشق کے لیے “10-trade challenge” شروع کریں۔'],
      ['Once a week open “Weekly audit” and “What to improve next”.', 'ہفتے میں ایک بار “Weekly audit” اور “What to improve next” کھولیں۔'],
    ],
    why: [['Small steps every day make a disciplined trader.', 'روز کے چھوٹے قدم آپ کو منظم ٹریڈر بناتے ہیں۔'], ['You see your progress in black and white.', 'آپ کو اپنی ترقی صاف نظر آتی ہے۔']],
  },
  CALMING_TOOLS: {
    name: ['Trading Tool Suite', 'ٹریڈنگ ٹول سوٹ'],
    what: ['Calming tools for traders: breathing, sounds, focus and a reset after a loss.', 'ٹریڈرز کے لیے سکون کے ٹولز: سانس کی مشق، آوازیں، توجہ اور نقصان کے بعد سنبھلنا۔'],
    how: [
      ['Before trading open “Breathing” for four minutes.', 'ٹریڈنگ سے پہلے چار منٹ کے لیے “Breathing” کھولیں۔'],
      ['After a loss open “Reset Sessions” before you touch the chart again.', 'نقصان کے بعد چارٹ کو ہاتھ لگانے سے پہلے “Reset Sessions” کھولیں۔'],
      ['For quiet work choose “Focus Sanctuary” or a sound.', 'سکون سے کام کے لیے “Focus Sanctuary” یا کوئی آواز چنیں۔'],
    ],
    why: [['A calm mind makes better decisions.', 'پرسکون ذہن بہتر فیصلے کرتا ہے۔'], ['You avoid the revenge trade after a loss.', 'نقصان کے بعد غصے والی ٹریڈ سے بچتے ہیں۔']],
  },
};

const LEARNING: Record<string, CategoryBrief> = {
  SBT_MODELS: {
    name: ['Pro SBT Course', 'پرو SBT کورس'],
    what: ['The complete course of the SBT strategy: ten models, their conditions, Fibonacci, time frames, risk and psychology.', 'SBT حکمت عملی کا مکمل کورس: دس ماڈل، ان کی شرطیں، فیبوناچی، ٹائم فریم، رسک اور نفسیات۔'],
    how: [
      ['Start with “SBT Model Conditions”: the five conditions.', '“SBT Model Conditions” سے شروع کریں: پانچ شرطیں۔'],
      ['Then learn Model 1 to Model 10, one after the other.', 'پھر ماڈل 1 سے ماڈل 10 تک باری باری سیکھیں۔'],
      ['Ask in “SBT Q&A” if something is not clear, and follow “SBT Progress”.', 'کچھ سمجھ نہ آئے تو “SBT Q&A” میں پوچھیں، اور “SBT Progress” دیکھتے رہیں۔'],
    ],
    why: [['You trade with clear rules and not with a feeling.', 'آپ احساس سے نہیں، واضح اصولوں سے ٹریڈ کرتے ہیں۔'], ['Entry, stop and target are explained for every model.', 'ہر ماڈل کی انٹری، اسٹاپ اور ٹارگٹ سمجھائے گئے ہیں۔']],
  },
  PRO_LEARNING: {
    name: ['Pro Trading Learning', 'پرو ٹریڈنگ لرننگ'],
    what: ['Learn trading from zero, step by step, in English or Urdu.', 'ٹریڈنگ بالکل شروع سے، قدم بہ قدم، انگریزی یا اردو میں سیکھیں۔'],
    how: [
      ['Choose English or اردو at the top.', 'اوپر سے English یا اردو چنیں۔'],
      ['Begin with Module 1 and press “Mark as done” after each lesson.', 'ماڈیول 1 سے شروع کریں اور ہر سبق کے بعد “Mark as done” دبائیں۔'],
      ['Later open “Markets”, “Physical gold” or “Institutional trading”.', 'بعد میں “Markets”، “Physical gold” یا “Institutional trading” کھولیں۔'],
      ['“Feelings → Solutions” helps when emotions disturb your trading.', 'جب جذبات تنگ کریں تو “Feelings → Solutions” مدد کرتا ہے۔'],
    ],
    why: [['A beginner always knows what to learn next.', 'نئے طالب علم کو ہمیشہ پتا ہوتا ہے کہ آگے کیا سیکھنا ہے۔'], ['Everything is explained in simple words.', 'سب کچھ آسان الفاظ میں سمجھایا گیا ہے۔']],
  },
  PSYCHOLOGY: {
    name: ['Psychological Center', 'نفسیاتی مرکز'],
    what: ['Help against fear, greed, FOMO, revenge trading and other feelings that cost money.', 'ڈر، لالچ، FOMO، بدلے کی ٹریڈ اور دوسرے جذبات کے خلاف مدد جو پیسے کا نقصان کرتے ہیں۔'],
    how: [
      ['First say how you feel right now.', 'پہلے بتائیں کہ آپ ابھی کیسا محسوس کر رہے ہیں۔'],
      ['Choose your problem from the list, for example “Fear”, and follow the exercise.', 'فہرست سے اپنا مسئلہ چنیں، مثلاً “Fear”، اور مشق کریں۔'],
      ['In a hurry? Press “Calm in 60 seconds”.', 'جلدی ہے؟ “Calm in 60 seconds” دبائیں۔'],
    ],
    why: [['Most losses come from emotions. Here you learn to handle them.', 'زیادہ تر نقصان جذبات سے ہوتا ہے۔ یہاں آپ انہیں سنبھالنا سیکھتے ہیں۔'], ['You notice early when it is better to stop.', 'آپ کو وقت پر پتا چلتا ہے کہ اب رک جانا بہتر ہے۔']],
  },
  MOTIVATION: {
    name: ['Motivation', 'حوصلہ افزائی'],
    what: ['Short videos and speeches that give you strength on difficult days.', 'چھوٹی ویڈیوز اور تقریریں جو مشکل دنوں میں ہمت دیتی ہیں۔'],
    how: [
      ['Choose a mood: Intense, Trader Mind, Nature, Serene and others.', 'موڈ چنیں: Intense، Trader Mind، Nature، Serene وغیرہ۔'],
      ['Press “Watch Reels” for short videos.', 'چھوٹی ویڈیوز کے لیے “Watch Reels” دبائیں۔'],
      ['Save what you like and find it again under “Saved”.', 'جو پسند آئے محفوظ کریں، وہ “Saved” میں ملے گا۔'],
    ],
    why: [['A short break brings back your energy.', 'چھوٹا وقفہ آپ کی توانائی واپس لاتا ہے۔'], ['You see that others also started small.', 'آپ دیکھتے ہیں کہ دوسروں نے بھی چھوٹے سے شروع کیا تھا۔']],
  },
  BOOK_SESSION: {
    name: ['Book a Session', 'سیشن بک کریں'],
    what: ['Book a lesson with the mentor. The first class is free.', 'مینٹور کے ساتھ سبق بک کریں۔ پہلی کلاس مفت ہے۔'],
    how: [
      ['Choose your level: basic, medium or advanced.', 'اپنا لیول چنیں: بنیادی، درمیانہ یا ایڈوانس۔'],
      ['Read what you will learn at that level.', 'پڑھیں کہ اس لیول میں کیا سکھایا جائے گا۔'],
      ['Try the free class, then decide.', 'پہلے مفت کلاس لیں، پھر فیصلہ کریں۔'],
    ],
    why: [['You can ask your own questions.', 'آپ اپنے سوال خود پوچھ سکتے ہیں۔'], ['Mistakes are found faster with a mentor.', 'مینٹور کے ساتھ غلطیاں جلدی پکڑی جاتی ہیں۔']],
  },
};

const MORE: Record<string, CategoryBrief> = {
  'ADMIN/ENGINE': {
    name: ['Pro Evolution Engine', 'پرو ایوولوشن انجن'],
    what: ['It watches the terminal, finds what is missing and builds new tools by itself from real data.', 'یہ ٹرمینل پر نظر رکھتا ہے، کمی ڈھونڈتا ہے اور اصل ڈیٹا سے خود نئے ٹولز بناتا ہے۔'],
    how: [
      ['“Tool builder” shows what was built, what waits and why. You can switch any tool off.', '“Tool builder” دکھاتا ہے کہ کیا بنا، کیا انتظار میں ہے اور کیوں۔ آپ کوئی بھی ٹول بند کر سکتے ہیں۔'],
      ['“Feature check” compares your terminal with the large ones and names the gaps.', '“Feature check” آپ کے ٹرمینل کا بڑے ٹرمینلز سے موازنہ کر کے کمی بتاتا ہے۔'],
      ['“Health” and “Speed” show problems with data and with loading times.', '“Health” اور “Speed” ڈیٹا اور رفتار کے مسئلے دکھاتے ہیں۔'],
      ['Press “Run scan”. The first answer is there at once; each slower check adds its result when it is ready.', '“Run scan” دبائیں۔ پہلا جواب فوراً آ جاتا ہے، باقی جانچیں تیار ہوتے ہی اپنا نتیجہ شامل کرتی ہیں۔'],
    ],
    why: [['Members get new tools without any work from you.', 'آپ کی محنت کے بغیر ممبرز کو نئے ٹولز ملتے ہیں۔'], ['Old data never stays on the page.', 'پرانا ڈیٹا کبھی صفحے پر نہیں رہتا۔']],
    note: ['It builds tables from checked data. It does not write or change the program itself.', 'یہ جانچے ہوئے ڈیٹا سے جدول بناتا ہے۔ یہ خود پروگرام نہیں لکھتا نہ بدلتا ہے۔'],
  },
  COMMUNITY: {
    name: ['Contacts', 'رابطے'],
    what: ['Meet your classmates: chat, make groups, call and share files.', 'اپنے کلاس فیلوز سے ملیں: چیٹ، گروپ، کال اور فائل شیئر کریں۔'],
    how: [
      ['“Hub” shows the posts of everybody.', '“Hub” میں سب کی پوسٹیں نظر آتی ہیں۔'],
      ['Open “Live Chat” to write with all, or “Friends & Groups” for private chats.', 'سب سے بات کے لیے “Live Chat”، نجی بات کے لیے “Friends & Groups” کھولیں۔'],
      ['Never share your password or money details with anybody.', 'اپنا پاس ورڈ یا پیسوں کی تفصیل کبھی کسی کو نہ دیں۔'],
    ],
    why: [['You learn faster together.', 'ساتھ مل کر جلدی سیکھتے ہیں۔'], ['You get answers from people who trade the same strategy.', 'ان لوگوں سے جواب ملتا ہے جو وہی حکمت عملی استعمال کرتے ہیں۔']],
  },
  BLACK_HOLE: {
    name: ['Black Hole', 'بلیک ہول'],
    what: ['A break from the charts: explore space, planets and black holes.', 'چارٹس سے وقفہ: خلا، سیارے اور بلیک ہول دیکھیں۔'],
    how: [
      ['Move the view with your finger or mouse.', 'انگلی یا ماؤس سے منظر گھمائیں۔'],
      ['Open “NASA library” or “Mission feeds” for real pictures.', 'اصل تصاویر کے لیے “NASA library” یا “Mission feeds” کھولیں۔'],
      ['Use “Find a planet” to see where a planet stands today.', '“Find a planet” سے دیکھیں کہ آج کوئی سیارہ کہاں ہے۔'],
    ],
    why: [['Your eyes and your mind can rest.', 'آپ کی آنکھوں اور ذہن کو آرام ملتا ہے۔'], ['You learn something new about science.', 'سائنس کی نئی بات سیکھتے ہیں۔']],
  },
  SETTINGS: {
    name: ['Data Export & Backup', 'ڈیٹا ایکسپورٹ اور بیک اپ'],
    what: ['Save your journal and settings as a file, and bring them back at any time.', 'اپنا جرنل اور سیٹنگز فائل میں محفوظ کریں اور جب چاہیں واپس لائیں۔'],
    how: [
      ['Press export to download the backup file.', 'بیک اپ فائل ڈاؤن لوڈ کرنے کے لیے ایکسپورٹ دبائیں۔'],
      ['On a new device press import and choose that file.', 'نئے موبائل یا کمپیوٹر پر امپورٹ دبا کر وہی فائل چنیں۔'],
      ['Keep the file in a safe place.', 'فائل محفوظ جگہ پر رکھیں۔'],
    ],
    why: [['Your trades are never lost, even if your device breaks.', 'موبائل خراب ہو جائے تب بھی آپ کی ٹریڈز ضائع نہیں ہوتیں۔']],
  },
  PRIME_AGENT: {
    name: ['Prime Agent', 'پرائم ایجنٹ'],
    what: ['Your own assistant. Teach him your setup, let him test it on real history and give him tasks.', 'آپ کا اپنا اسسٹنٹ۔ اسے اپنا سیٹ اپ سکھائیں، اصل تاریخ پر ٹیسٹ کروائیں اور کام دیں۔'],
    how: [
      ['Open “Teaching Studio” to teach by showing your screen.', 'اسکرین دکھا کر سکھانے کے لیے “Teaching Studio” کھولیں۔'],
      ['Test a rule in “Rule lab”.', '“Rule lab” میں کوئی اصول ٹیسٹ کریں۔'],
      ['Give a whole job to “Prime Mission”.', 'پورا کام “Prime Mission” کو دیں۔'],
    ],
    why: [['He remembers what you taught him.', 'جو آپ نے سکھایا وہ یاد رکھتا ہے۔'], ['Routine work is done for you.', 'روز کا کام آپ کے لیے ہو جاتا ہے۔']],
    note: ['Only the owner sees this category.', 'یہ کیٹیگری صرف مالک کو نظر آتی ہے۔'],
  },
  ADMIN: {
    name: ['Admin Panel', 'ایڈمن پینل'],
    what: ['The owner’s control room: members, access, messages, payments and the Pro Evolution Engine.', 'مالک کا کنٹرول روم: ممبرز، رسائی، پیغامات، ادائیگیاں اور پرو ایوولوشن انجن۔'],
    how: [
      ['Open “Members & logins” to give or end access.', 'رسائی دینے یا ختم کرنے کے لیے “Members & logins” کھولیں۔'],
      ['Open “Pro Evolution Command Center” to see what works, what is missing and what was built.', 'کیا چل رہا ہے، کیا کم ہے اور کیا بنا، یہ دیکھنے کے لیے “Pro Evolution Command Center” کھولیں۔'],
      ['Check “Login security” when a member cannot sign in.', 'کوئی ممبر لاگ اِن نہ کر سکے تو “Login security” دیکھیں۔'],
    ],
    why: [['Everything about your members is in one place.', 'ممبرز کی ہر بات ایک جگہ ہے۔'], ['The engine tells you about a problem before a student does.', 'انجن طالب علم سے پہلے آپ کو مسئلہ بتا دیتا ہے۔']],
    note: ['Only the owner sees this category.', 'یہ کیٹیگری صرف مالک کو نظر آتی ہے۔'],
  },
};

export const BRIEFS: Record<string, CategoryBrief> = { ...DESK, ...MARKETS, ...RESEARCH, ...LEARNING, ...MORE };

/** A Brief for a group the terminal made by itself ("Sector · Banks"). Written from the kind of group, so every future group has one too. */
const KINDS: Record<string, { what: (x: string) => Two; why: Two }> = {
  Sector: { what: (x) => [`All companies from the sector “${x}” that have enough fresh data.`, `“${x}” شعبے کی وہ تمام کمپنیاں جن کا تازہ ڈیٹا موجود ہے۔`], why: ['You see if a whole sector is strong, or only one company.', 'پتا چلتا ہے کہ پورا شعبہ مضبوط ہے یا صرف ایک کمپنی۔'] },
  Region: { what: (x) => [`All shares from the region “${x}” that have enough fresh data.`, `“${x}” علاقے کے وہ تمام شیئرز جن کا تازہ ڈیٹا موجود ہے۔`], why: ['You compare one region with another.', 'آپ ایک علاقے کا دوسرے سے موازنہ کر سکتے ہیں۔'] },
  Market: { what: (x) => [`Every market of the kind “${x.toLowerCase()}” that has a fresh score.`, `“${x.toLowerCase()}” قسم کی ہر وہ مارکیٹ جس کا تازہ اسکور موجود ہے۔`], why: ['You see the strongest and weakest of the same kind.', 'ایک ہی قسم میں سب سے مضبوط اور کمزور نظر آتے ہیں۔'] },
  Driver: { what: (x) => [`Markets whose score is moved most by “${x}”.`, `وہ مارکیٹس جن کا اسکور سب سے زیادہ “${x}” سے بدلتا ہے۔`], why: ['When this driver changes, you know at once which markets it touches.', 'جب یہ وجہ بدلے تو فوراً پتا چلتا ہے کہ کن مارکیٹس پر اثر ہوگا۔'] },
  Review: { what: () => ['Markets with strong reasons up and strong reasons down at the same time.', 'وہ مارکیٹس جن میں اوپر اور نیچے دونوں طرف کی مضبوط وجوہات ہیں۔'], why: ['You know where the picture is unclear, so you can stay away or wait.', 'پتا چلتا ہے کہ کہاں تصویر واضح نہیں، تاکہ آپ دور رہیں یا انتظار کریں۔'] },
};
export function groupBrief(id: string): CategoryBrief {
  const [kind, ...rest] = id.split(' · '); const value = groupTitle(rest.join(' · ') || kind); const k = KINDS[kind];
  return {
    name: [value, value],
    what: k ? k.what(value) : [`A group the terminal made by itself: ${value}.`, `ٹرمینل کا خود بنایا ہوا گروپ: ${value}۔`],
    how: [
      ['Scores above zero are bullish, below zero bearish. The list starts with the highest.', 'زیرو سے اوپر اسکور تیزی، نیچے مندی ہے۔ فہرست سب سے اونچے اسکور سے شروع ہوتی ہے۔'],
      ['The coloured bar shows how many are positive and how many are negative.', 'رنگین پٹی دکھاتی ہے کہ کتنے مثبت اور کتنے منفی ہیں۔'],
      ['Press “Brief” next to a name to read why its score is high or low.', 'کسی نام کے ساتھ “Brief” دبائیں اور پڑھیں کہ اس کا اسکور زیادہ یا کم کیوں ہے۔'],
    ],
    why: [k?.why ?? ['You see markets that belong together in one list.', 'ایک جیسی مارکیٹس ایک فہرست میں نظر آتی ہیں۔'], ['The group is rebuilt with every fresh calculation and leaves by itself when its data is too old.', 'گروپ ہر تازہ حساب کے ساتھ نیا بنتا ہے، اور ڈیٹا پرانا ہو جائے تو خود ہٹ جاتا ہے۔']],
  };
}
/** Briefs that came with the tools the terminal has built by itself (key "AUTO/<id>"). */
const made = new Map<string, CategoryBrief>();
export const learnBriefs = (list: { id: string; brief: CategoryBrief }[]) => list.forEach((t) => made.set(`AUTO/${t.id}`, t.brief));
/** Tools the terminal has built by itself, as far as they were loaded. */
export const builtTools = (): [string, CategoryBrief][] => [...made];
export const briefFor = (key: string): CategoryBrief | null => BRIEFS[key] ?? made.get(key) ?? (key.startsWith('GROUP/') ? groupBrief(key.slice(6)) : null);
