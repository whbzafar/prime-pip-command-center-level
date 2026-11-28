import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Languages, ListOrdered } from 'lucide-react';

/* A complete guided tour of the GEX page for students. Every control and every card gets three short parts:
   WHAT it is, WHAT IT IS FOR, HOW TO USE it. English or Urdu with one visible switch. The real numbers on screen are the
   examples, and the matching part of the page lights up while its step is shown. */

export interface TourFacts {
  symbol: string; unit: string; regime: 'positive' | 'negative' | 'neutral'; flip: string; callWall: string; putWall: string; magnet: string; price: string;
  priceVsFlip: 'above' | 'below' | 'unknown';
}
type L = { t: string; what: string | ((f: TourFacts) => string); why: string | ((f: TourFacts) => string); how: string | ((f: TourFacts) => string) };
interface Step { id: string; target?: string; en: L; ur: L; art?: 'hedge' | 'checklist' }

const regimeEn = (f: TourFacts) => (f.regime === 'positive' ? 'positive gamma: expect a calmer market that stays in a range' : f.regime === 'negative' ? 'negative gamma: expect faster moves that can run further than usual' : 'almost neutral: no strong pull either way');
const regimeUr = (f: TourFacts) => (f.regime === 'positive' ? 'مثبت گیما: مارکیٹ پرسکون اور رینج میں رہنے کی توقع' : f.regime === 'negative' ? 'منفی گیما: تیز حرکت اور معمول سے زیادہ دور تک جانے کی توقع' : 'تقریباً نیوٹرل: کسی طرف خاص کھنچاؤ نہیں');
const side = (f: TourFacts, ur: boolean) => (ur ? (f.priceVsFlip === 'above' ? 'اوپر' : f.priceVsFlip === 'below' ? 'نیچے' : 'قریب') : f.priceVsFlip);

const STEPS: Step[] = [
  { id: 'what', en: { t: 'What is GEX?', what: 'GEX means Gamma Exposure. It is a map built from the real options market that shows where the big options sellers (dealers) will have to buy or sell the real asset as price moves.', why: 'It tells you whether today is likely to be calm or wild, and gives you key prices where price often stalls, bounces or speeds up. It is a weather report and a map, not a buy or sell signal.', how: 'Use it before you enter a trade: read the weather, note the key prices, then trade your own strategy around them. This tour explains every part of the page.' },
    ur: { t: 'GEX کیا ہے؟', what: 'GEX کا مطلب گیما ایکسپوژر ہے۔ یہ اصل آپشنز مارکیٹ سے بنا نقشہ ہے جو دکھاتا ہے کہ قیمت چلنے پر بڑی آپشنز بیچنے والی فرمیں (ڈیلرز) کہاں اصل اثاثہ خریدنے یا بیچنے پر مجبور ہوں گی۔', why: 'یہ بتاتا ہے کہ آج مارکیٹ پرسکون ہوگی یا تیز، اور وہ اہم قیمتیں دیتا ہے جہاں قیمت اکثر رکتی، پلٹتی یا تیز ہوتی ہے۔ یہ موسم کی رپورٹ اور نقشہ ہے، خرید یا فروخت کا سگنل نہیں۔', how: 'ٹریڈ لینے سے پہلے استعمال کریں: موسم دیکھیں، اہم قیمتیں نوٹ کریں، پھر اپنی حکمت عملی سے ان کے گرد ٹریڈ کریں۔ یہ ٹور صفحے کے ہر حصے کی وضاحت کرتا ہے۔' } },
  { id: 'hedge', art: 'hedge', en: { t: 'Why prices get pushed', what: 'People buy options. The firms that sell them protect themselves by buying or selling the real asset when price moves. This protection is called hedging.', why: 'When there are lots of options close to the price, that hedging becomes big enough to move the market. That is the whole idea behind GEX.', how: 'Remember two cases. Positive gamma: dealers sell rises and buy falls, so moves are dampened. Negative gamma: dealers buy rises and sell falls, so moves are amplified.' },
    ur: { t: 'قیمت کو دھکا کیوں لگتا ہے', what: 'لوگ آپشنز خریدتے ہیں۔ انہیں بیچنے والی فرمیں قیمت چلنے پر اپنا خطرہ کم کرنے کے لیے اصل اثاثہ خریدتی یا بیچتی ہیں۔ اسے ہیجنگ کہتے ہیں۔', why: 'جب قیمت کے قریب بہت آپشنز ہوں تو یہ ہیجنگ اتنی بڑی ہو جاتی ہے کہ مارکیٹ کو حرکت دے سکتی ہے۔ GEX کا پورا خیال یہی ہے۔', how: 'دو حالتیں یاد رکھیں۔ مثبت گیما: ڈیلرز تیزی میں بیچتے اور گراوٹ میں خریدتے ہیں، اس لیے حرکت دبتی ہے۔ منفی گیما: تیزی میں خریدتے اور گراوٹ میں بیچتے ہیں، اس لیے حرکت بڑھتی ہے۔' } },
  { id: 'markets', target: 'markets', en: { t: 'Choose a market', what: 'The rows of buttons at the top pick which market you are looking at: Indices (S&P 500, Nasdaq-100, Russell 2000), Gold & Silver, Forex (currency ETFs), Commodities, Crypto, ETFs, Sectors and popular Stocks. You can also type any US ticker.', why: 'GEX only exists where options trade. Index options show the whole US stock market, the combined Gold view uses the two biggest gold funds together, and single stocks show company-specific levels. Spot forex pairs have no options book, so the Forex row uses the currency-ETF options (FXE, FXB, FXA, FXY, FXC, FXF) converted to the pair.', how: 'Click a button and the whole page reloads for that market. Hover a button to read its note. Your last choice is remembered. For gold traders, start with "Gold (all gold ETFs)".' },
    ur: { t: 'مارکیٹ منتخب کریں', what: 'اوپر کے بٹنوں کی قطاریں بتاتی ہیں کہ آپ کون سی مارکیٹ دیکھ رہے ہیں: انڈیکسز (S&P 500، نیزڈیک 100، رسل 2000)، گولڈ اور سلور، فاریکس (کرنسی ای ٹی ایفز)، کموڈیٹیز، کرپٹو، ای ٹی ایفز، سیکٹرز اور مشہور اسٹاکس۔ آپ کوئی بھی امریکی ٹکر بھی لکھ سکتے ہیں۔', why: 'GEX وہیں ہوتا ہے جہاں آپشنز ٹریڈ ہوں۔ انڈیکس آپشنز پوری امریکی اسٹاک مارکیٹ دکھاتے ہیں، گولڈ ویو دو بڑے گولڈ فنڈز کو ملاتا ہے، اور انفرادی اسٹاکس کمپنی کے اپنے لیولز دکھاتے ہیں۔ EURUSD جیسے اسپاٹ فاریکس جوڑوں کی آپشنز مارکیٹ نہیں ہوتی، اس لیے فاریکس قطار کرنسی ای ٹی ایف آپشنز (FXE، FXB، FXA، FXY، FXC، FXF) کو جوڑے میں تبدیل کر کے دکھاتی ہے۔', how: 'بٹن دبائیں تو پورا صفحہ اس مارکیٹ کے لیے بدل جاتا ہے۔ نوٹ پڑھنے کے لیے بٹن پر ماؤس رکھیں۔ آپ کا آخری انتخاب یاد رکھا جاتا ہے۔ گولڈ ٹریڈرز "Gold (all gold ETFs)" سے شروع کریں۔' } },
  { id: 'status', target: 'status', en: { t: 'The live status badge', what: 'The small badge says LIVE (US options market open), MARKET CLOSED (showing the last session) or STALE (the source has not answered for a while), plus how long ago the numbers were computed.', why: 'It tells you how fresh the data is. Free options data is about 15 minutes delayed. Nothing is ever invented: if a source fails you see the last real reading, clearly marked.', how: 'Check it before acting. LIVE means the page is refreshing itself on its own. If it says STALE, press Refresh or wait; do not trade levels from an old reading.' },
    ur: { t: 'لائیو اسٹیٹس بیج', what: 'چھوٹا بیج بتاتا ہے: LIVE (امریکی آپشنز مارکیٹ کھلی ہے)، MARKET CLOSED (آخری سیشن دکھایا جا رہا ہے) یا STALE (ذریعہ کچھ دیر سے جواب نہیں دے رہا)، اور یہ بھی کہ نمبر کتنی دیر پہلے نکالے گئے۔', why: 'یہ بتاتا ہے کہ ڈیٹا کتنا تازہ ہے۔ مفت آپشنز ڈیٹا تقریباً 15 منٹ پرانا ہوتا ہے۔ کچھ بھی گھڑا نہیں جاتا: ذریعہ فیل ہو تو آخری اصل ریڈنگ واضح نشان کے ساتھ دکھائی جاتی ہے۔', how: 'عمل سے پہلے دیکھ لیں۔ LIVE کا مطلب ہے صفحہ خود تازہ ہو رہا ہے۔ STALE ہو تو Refresh دبائیں یا انتظار کریں، پرانی ریڈنگ کے لیولز پر ٹریڈ نہ کریں۔' } },
  { id: 'actions', target: 'actions', en: { t: 'The three buttons: Take the tour, Copy levels, Refresh', what: 'Take the tour opens this guide again. Copy levels copies all the key prices and the weather as plain text. Refresh asks for a brand-new reading right now.', why: 'Copy levels saves you typing the levels by hand. Refresh is for when you want the newest numbers before a trade; the page also refreshes itself every couple of minutes.', how: 'Press Copy levels, then paste into your trading journal, a chat or a note and draw the lines on your chart (TradingView, MT5). Press Refresh at most every 30 seconds; it will wait if you press faster.' },
    ur: { t: 'تین بٹن: Take the tour، Copy levels، Refresh', what: 'Take the tour یہ گائیڈ دوبارہ کھولتا ہے۔ Copy levels تمام اہم قیمتیں اور موسم سادہ متن میں کاپی کرتا ہے۔ Refresh ابھی نئی ریڈنگ منگواتا ہے۔', why: 'Copy levels سے لیولز ہاتھ سے لکھنے کی ضرورت نہیں رہتی۔ ٹریڈ سے پہلے تازہ ترین نمبر چاہیے ہوں تو Refresh؛ صفحہ ویسے بھی ہر چند منٹ میں خود تازہ ہوتا ہے۔', how: 'Copy levels دبا کر اپنی ٹریڈ جرنل، چیٹ یا نوٹ میں پیسٹ کریں اور لکیریں اپنے چارٹ (ٹریڈنگ ویو، MT5) پر لگائیں۔ Refresh ہر 30 سیکنڈ میں ایک بار سے زیادہ نہ دبائیں، تیز دبانے پر وہ انتظار کرے گا۔' } },
  { id: 'regime', target: 'regime', en: { t: 'The weather card', what: (f) => `The big card shows the regime (positive, negative or neutral gamma), a one-line summary, and the live price of ${f.symbol}. Right now it is ${regimeEn(f)}.`, why: 'It answers the first question of any trade: will price be dampened or amplified today? Positive means dealers lean against moves; negative means they push along with them.', how: 'Positive: favour range and mean-reversion ideas, expect fades at the walls. Negative: respect momentum, use wider stops and smaller size. Neutral: wait for price to pick a side.' },
    ur: { t: 'موسم کا کارڈ', what: (f) => `بڑا کارڈ ریجیم (مثبت، منفی یا نیوٹرل گیما)، ایک سطری خلاصہ اور ${f.symbol} کی لائیو قیمت دکھاتا ہے۔ ابھی یہ ہے: ${regimeUr(f)}۔`, why: 'یہ ہر ٹریڈ کے پہلے سوال کا جواب دیتا ہے: آج قیمت دبے گی یا بڑھے گی؟ مثبت کا مطلب ڈیلرز حرکت کے خلاف چلتے ہیں، منفی کا مطلب حرکت کے ساتھ۔', how: 'مثبت: رینج اور واپسی والے آئیڈیاز بہتر، دیواروں پر الٹ پلٹ کی توقع۔ منفی: رفتار کی عزت کریں، وسیع سٹاپ اور چھوٹا سائز۔ نیوٹرل: قیمت کے کسی طرف چننے کا انتظار کریں۔' } },
  { id: 'stats', target: 'stats', en: { t: 'The four numbers under it', what: 'Net gamma (per 1% move) is the total hedging pressure in dollars. Put / Call open interest compares how many puts and calls are open (above 1 means more puts). Implied move is how far the options market expects price to travel by the next expiry. Gamma expiring ≤ 2 days is the share of exposure that disappears within two days.', why: 'Together they tell you how strong the effect is, whether traders are leaning bearish or bullish, how big a normal move should be, and how soon the map will change.', how: 'Use implied move as a sanity check for targets and stops: a move far beyond it is unusual. If a large share expires within two days, expect the levels to reset soon, so recheck after expiry.' },
    ur: { t: 'اس کے نیچے چار نمبر', what: 'نیٹ گیما (فی 1% حرکت) ڈالرز میں کل ہیجنگ دباؤ ہے۔ Put / Call اوپن انٹرسٹ بتاتا ہے کتنے پٹ اور کال کھلے ہیں (1 سے اوپر مطلب پٹ زیادہ)۔ امپلائیڈ موو وہ فاصلہ ہے جو آپشنز مارکیٹ اگلی ایکسپائری تک کی توقع کرتی ہے۔ ≤ 2 دن میں ختم ہونے والا گیما وہ حصہ ہے جو دو دن میں غائب ہو جائے گا۔', why: 'مل کر یہ بتاتے ہیں کہ اثر کتنا مضبوط ہے، ٹریڈرز مندی یا تیزی کی طرف جھکے ہیں، عام حرکت کتنی بڑی ہونی چاہیے، اور نقشہ کتنی جلدی بدلے گا۔', how: 'ٹارگٹ اور سٹاپ کے لیے امپلائیڈ موو کو پیمانہ بنائیں: اس سے بہت آگے کی حرکت غیر معمولی ہے۔ اگر بڑا حصہ دو دن میں ختم ہو رہا ہو تو لیولز جلد بدلیں گے، ایکسپائری کے بعد دوبارہ دیکھیں۔' } },
  { id: 'levels', target: 'levels', en: { t: 'The five key-price cards', what: (f) => `Call Wall (${f.callWall}): the strike above price with the most call gamma. Put Wall (${f.putWall}): the strike below price with the most put gamma. Gamma Flip (${f.flip}): the line between calm and wild; price is ${side(f, false)} it now. Gamma Magnet (${f.magnet}): the strike with the largest gamma, which price tends to gravitate towards. Max Pain: the strike where option buyers lose the most at expiry. Each card also shows how far it is from the live price.`, why: 'These are the prices where hedging is strongest, so price often slows, bounces or accelerates there. They are your map of places to watch.', how: 'Copy them to your chart as horizontal lines. Look for your own entry signal (rejection, break and retest, liquidity sweep) near a level, and put the stop just beyond it. Hover a card for a one-line reminder. These are places to watch, never guarantees.' },
    ur: { t: 'پانچ اہم قیمتوں کے کارڈ', what: (f) => `کال وال (${f.callWall}): قیمت کے اوپر وہ سٹرائیک جہاں سب سے زیادہ کال گیما ہے۔ پٹ وال (${f.putWall}): قیمت کے نیچے وہ سٹرائیک جہاں سب سے زیادہ پٹ گیما ہے۔ گیما فلپ (${f.flip}): پرسکون اور تیز مارکیٹ کے درمیان لکیر؛ قیمت ابھی اس سے ${side(f, true)} ہے۔ گیما میگنیٹ (${f.magnet}): سب سے بڑے گیما والا سٹرائیک جس کی طرف قیمت کھنچتی ہے۔ میکس پین: وہ سٹرائیک جہاں ایکسپائری پر آپشن خریداروں کا سب سے زیادہ نقصان ہوتا ہے۔ ہر کارڈ یہ بھی دکھاتا ہے کہ لائیو قیمت سے کتنا دور ہے۔`, why: 'یہ وہ قیمتیں ہیں جہاں ہیجنگ سب سے مضبوط ہے، اس لیے قیمت اکثر وہاں سست پڑتی، پلٹتی یا تیز ہوتی ہے۔ یہ دیکھنے کی جگہوں کا نقشہ ہے۔', how: 'انہیں اپنے چارٹ پر افقی لکیروں کی صورت میں لگائیں۔ لیول کے قریب اپنے اینٹری سگنل (ریجیکشن، بریک اور ری ٹیسٹ، لیکوئیڈیٹی سویپ) کا انتظار کریں اور سٹاپ لیول کے بالکل پار رکھیں۔ یاد دہانی کے لیے کارڈ پر ماؤس رکھیں۔ یہ دیکھنے کی جگہیں ہیں، گارنٹی نہیں۔' } },
  { id: 'profile', target: 'profile', en: { t: 'Gamma profile chart', what: 'A curve showing what the net dealer hedging would be if price moved to each level on the horizontal axis. Above zero (green) is dampening, below zero (red) is amplifying. The white line is the live price, the yellow dashed line is the Gamma Flip where the curve crosses zero.', why: 'It shows how the market would behave if price travels, not just where it is today. A deep red area below price warns of a possible fast drop.', how: 'Look where the curve crosses zero and how steep it is on each side. If price is close to the flip and the red side is steep, be careful with size. Green above and red below means rallies are tamed but falls can accelerate.' },
    ur: { t: 'گیما پروفائل چارٹ', what: 'ایک لکیر جو دکھاتی ہے کہ قیمت افقی محور کی ہر سطح پر پہنچے تو ڈیلرز کا خالص ہیجنگ کیا ہوگا۔ صفر سے اوپر (سبز) دبانے والا، نیچے (سرخ) بڑھانے والا۔ سفید لکیر لائیو قیمت اور پیلی ٹوٹی لکیر گیما فلپ ہے جہاں لکیر صفر کاٹتی ہے۔', why: 'یہ دکھاتا ہے کہ قیمت چلے تو مارکیٹ کیسا برتاؤ کرے گی، صرف آج کی جگہ نہیں۔ قیمت کے نیچے گہرا سرخ حصہ تیز گراوٹ کی وارننگ ہے۔', how: 'دیکھیں لکیر صفر کہاں کاٹتی ہے اور دونوں طرف کتنی ڈھلوانی ہے۔ قیمت فلپ کے قریب ہو اور سرخ طرف ڈھلوان ہو تو سائز میں احتیاط کریں۔ اوپر سبز اور نیچے سرخ کا مطلب ہے تیزی دب جاتی ہے مگر گراوٹ تیز ہو سکتی ہے۔' } },
  { id: 'strikes', target: 'strikes', en: { t: 'Gamma by strike chart', what: 'Each row is one strike price. Green bars to the right are call gamma, red bars to the left are put gamma. The longest bars are the walls and the highlighted row is where price is now.', why: 'It shows exactly where the exposure is piled up, so you can see the walls and any secondary levels, not only the top one.', how: 'Find the longest bars above and below price: those are your targets and your danger zones. Clusters of tall bars close together make a stronger level than one lonely bar.' },
    ur: { t: 'سٹرائیک کے حساب سے گیما چارٹ', what: 'ہر قطار ایک سٹرائیک قیمت ہے۔ دائیں طرف سبز بار کال گیما اور بائیں طرف سرخ بار پٹ گیما ہیں۔ سب سے لمبے بار دیواریں ہیں اور نمایاں قطار وہ ہے جہاں قیمت ابھی ہے۔', why: 'یہ دکھاتا ہے کہ اصل میں گیما کہاں جمع ہے، تاکہ آپ صرف اوپری نہیں بلکہ دوسری دیواریں اور لیولز بھی دیکھ سکیں۔', how: 'قیمت کے اوپر اور نیچے سب سے لمبے بار تلاش کریں: یہی آپ کے ٹارگٹ اور خطرے کے علاقے ہیں۔ قریب قریب کئی لمبے بار اکیلے بار سے مضبوط لیول بناتے ہیں۔' } },
  { id: 'read', target: 'read', en: { t: 'How to read it now', what: 'A short plain-language summary written from today\'s numbers, plus three ready scenarios: price runs into the Call Wall, price falls below the Gamma Flip, price reaches the Put Wall.', why: 'It turns the charts into sentences and if-then plans, so you do not have to work it out yourself.', how: 'Read the bullets, pick the scenario that matches where price is, and use it as a checklist for what to watch next. The wording updates whenever new data arrives.' },
    ur: { t: 'ابھی اسے کیسے پڑھیں', what: 'آج کے نمبروں سے لکھا سادہ زبان کا خلاصہ، اور تین تیار منظرنامے: قیمت کال وال سے ٹکرائے، قیمت گیما فلپ سے نیچے آئے، قیمت پٹ وال پر پہنچے۔', why: 'یہ چارٹس کو جملوں اور اگر-تو منصوبوں میں بدل دیتا ہے تاکہ آپ کو خود حساب نہ لگانا پڑے۔', how: 'نکات پڑھیں، اپنی قیمت کی جگہ سے ملتا منظرنامہ چنیں اور اسے اگلی نگرانی کی چیک لسٹ بنائیں۔ نیا ڈیٹا آنے پر الفاظ خود بدل جاتے ہیں۔' } },
  { id: 'ladder', target: 'ladder', en: { t: 'Live level ladder', what: (f) => `All key levels sorted from high to low with the live price (${f.price}) between them. It refreshes every 20 seconds while the page is open.`, why: 'At a glance you see which level is the nearest above and below, and how far away it is, without looking back at the charts.', how: 'Keep it open next to your chart. The level just above the live price is your next resistance-type area, the level just below is your next support-type area. For gold it is already converted into XAUUSD prices.' },
    ur: { t: 'لائیو لیول سیڑھی', what: (f) => `تمام اہم لیولز اوپر سے نیچے ترتیب میں اور بیچ میں لائیو قیمت (${f.price})۔ صفحہ کھلا ہو تو ہر 20 سیکنڈ میں تازہ ہوتی ہے۔`, why: 'ایک نظر میں نظر آتا ہے کہ اوپر اور نیچے سب سے قریب لیول کون سا ہے اور کتنا دور ہے، چارٹس میں واپس دیکھے بغیر۔', how: 'اسے اپنے چارٹ کے ساتھ کھلا رکھیں۔ لائیو قیمت کے فوراً اوپر والا لیول اگلی مزاحمت جیسا علاقہ ہے اور فوراً نیچے والا اگلی سپورٹ جیسا۔ گولڈ کے لیے یہ پہلے ہی XAUUSD کی قیمتوں میں بدلا جاتا ہے۔' } },
  { id: 'expiry', target: 'expiry', en: { t: 'Gamma by expiry', what: 'One bar per option expiry date showing how much gamma expires on that day (green positive, red negative) and how many days away it is.', why: 'Levels are not permanent. When a big expiry passes, its gamma disappears and the map changes, often on the day after.', how: 'Note any large bar in the next few days. Expect the weather and the levels to change after that date and recheck the page then. The big monthly and quarterly expiries matter most.' },
    ur: { t: 'ایکسپائری کے حساب سے گیما', what: 'ہر آپشن ایکسپائری تاریخ کا ایک بار، جو دکھاتا ہے کہ اس دن کتنا گیما ختم ہو گا (سبز مثبت، سرخ منفی) اور وہ کتنے دن دور ہے۔', why: 'لیولز مستقل نہیں۔ بڑی ایکسپائری گزرنے پر اس کا گیما غائب ہو جاتا ہے اور نقشہ بدل جاتا ہے، اکثر اگلے دن۔', how: 'اگلے چند دنوں میں کوئی بڑا بار ہو تو نوٹ کریں۔ اس تاریخ کے بعد موسم اور لیولز بدلنے کی توقع رکھیں اور تب صفحہ دوبارہ دیکھیں۔ ماہانہ اور سہ ماہی بڑی ایکسپائریاں سب سے اہم ہیں۔' } },
  { id: 'notes', target: 'notes', en: { t: 'The data and honesty box', what: 'At the bottom: which free sources were used (Cboe for index options, Nasdaq for ETFs, stocks and gold funds), when it was computed, how many contracts were priced, the model used, and the limits. A blue note appears if a backup source had to be used.', why: 'You should always know where the numbers come from. This page never uses made-up or simulated data: if a source is down it shows the last real reading or says so.', how: 'Read it once so you know the limits. The "60-second GEX guide" link under it opens a short written summary you can reread any time.' },
    ur: { t: 'ڈیٹا اور ایمانداری کا باکس', what: 'سب سے نیچے: کون سے مفت ذرائع استعمال ہوئے (انڈیکس آپشنز کے لیے Cboe، ای ٹی ایفز، اسٹاکس اور گولڈ فنڈز کے لیے Nasdaq)، کب نکالا گیا، کتنے کنٹریکٹس کی قیمت لگی، کون سا ماڈل استعمال ہوا اور حدود۔ بیک اپ ذریعہ استعمال ہو تو نیلا نوٹ آتا ہے۔', why: 'آپ کو ہمیشہ پتا ہونا چاہیے کہ نمبر کہاں سے آئے۔ یہ صفحہ کبھی گھڑا ہوا یا فرضی ڈیٹا استعمال نہیں کرتا: ذریعہ بند ہو تو آخری اصل ریڈنگ دکھاتا ہے یا صاف بتاتا ہے۔', how: 'ایک بار پڑھ لیں تاکہ حدود معلوم ہوں۔ اس کے نیچے "60-second GEX guide" لنک مختصر تحریری خلاصہ کھولتا ہے جو کسی بھی وقت دوبارہ پڑھ سکتے ہیں۔' } },
  { id: 'trade', art: 'checklist', en: { t: 'Putting it together in a trade', what: 'A simple routine that fits any strategy, including the Prime Pip SBT steps.', why: 'GEX is context. It makes your own entries better by telling you where the market is likely to behave differently.', how: 'Follow the five steps below every session.' },
    ur: { t: 'ٹریڈ میں سب کچھ ملا کر', what: 'ایک سادہ طریقہ جو ہر حکمت عملی کے ساتھ چلتا ہے، پرائم پپ SBT کے مراحل سمیت۔', why: 'GEX ماحول بتاتا ہے۔ یہ بتا کر آپ کی اپنی اینٹریز بہتر کرتا ہے کہ مارکیٹ کہاں مختلف برتاؤ کرے گی۔', how: 'ہر سیشن میں نیچے کے پانچ مراحل پر چلیں۔' } },
  { id: 'limits', en: { t: 'What GEX cannot do', what: 'It is an estimate built from open interest, which does not show who holds which side, so it follows the standard assumption that dealers are long calls and short puts. Data is about 15 minutes delayed. Spot forex has no single options book, so the Forex row uses the currency-ETF options (FXE, FXB, FXA, FXY, FXC, FXF, UUP) converted to the pair; they are thinner than index options.', why: 'Knowing the limits stops you over-trusting it. Gold uses the gold-fund options converted to the live gold price, so a few dollars of difference from your broker is normal.', how: 'Never trade a level alone: wait for your own confirmation and always use a stop loss. This is education, not financial advice. Press "Take the tour" any time to read this again.' },
    ur: { t: 'GEX کیا نہیں کر سکتا', what: 'یہ اوپن انٹرسٹ سے بنا اندازہ ہے جو نہیں بتاتا کہ کون کس طرف ہے، اس لیے معیاری فرض پر چلتا ہے کہ ڈیلرز کال میں لانگ اور پٹ میں شارٹ ہیں۔ ڈیٹا تقریباً 15 منٹ پرانا ہے۔ اسپاٹ فاریکس کی ایک آپشنز مارکیٹ نہیں ہوتی، اس لیے فاریکس قطار کرنسی ای ٹی ایف آپشنز (FXE، FXB، FXA، FXY، FXC، FXF) کو جوڑے میں تبدیل کر کے دکھاتی ہے، جو انڈیکس آپشنز سے کم لیکویڈ ہیں۔', why: 'حدود جاننے سے آپ اس پر حد سے زیادہ بھروسہ نہیں کرتے۔ گولڈ کے لیے گولڈ فنڈ آپشنز لائیو گولڈ قیمت پر منتقل ہوتے ہیں، اس لیے بروکر سے چند ڈالر کا فرق عام ہے۔', how: 'صرف ایک لیول دیکھ کر کبھی ٹریڈ نہ کریں: اپنی تصدیق کا انتظار کریں اور ہمیشہ سٹاپ لاس لگائیں۔ یہ تعلیم ہے، مالی مشورہ نہیں۔ دوبارہ پڑھنے کے لیے کسی بھی وقت "Take the tour" دبائیں۔' } },
];

const CHECK_EN = ['Check the weather card: calm (positive) or wild (negative)?', 'Press "Copy levels" and draw the key prices on your chart.', 'Wait for your own signal near a level: a rejection, a break and retest, a liquidity sweep, or your SBT setup.', 'Place the stop just beyond the level, never in the middle of nowhere.', 'Come back later: levels refresh through the day and reset after expiry.'];
const CHECK_UR = ['موسم کا کارڈ دیکھیں: پرسکون (مثبت) یا تیز (منفی)؟', '"Copy levels" دبائیں اور اہم قیمتیں اپنے چارٹ پر لگائیں۔', 'کسی لیول کے قریب اپنے سگنل کا انتظار کریں: ریجیکشن، بریک اور ری ٹیسٹ، لیکوئیڈیٹی سویپ یا آپ کا SBT سیٹ اپ۔', 'سٹاپ لیول کے بالکل پار رکھیں، بیچ میدان میں نہیں۔', 'بعد میں دوبارہ دیکھیں: لیولز دن بھر اپڈیٹ ہوتے ہیں اور ایکسپائری کے بعد بدل جاتے ہیں۔'];

const LABELS = {
  en: { what: 'What it is', why: 'What it is for', how: 'How to use it', back: 'Back', next: 'Next', done: 'Done', contents: 'Contents', lang: 'Language', close: 'Close tour', hint: 'Tip: arrow keys move between steps, Esc closes.' },
  ur: { what: 'یہ کیا ہے', why: 'یہ کس لیے ہے', how: 'کیسے استعمال کریں', back: 'پیچھے', next: 'آگے', done: 'مکمل', contents: 'فہرست', lang: 'زبان', close: 'ٹور بند کریں', hint: 'اشارہ: تیر والی کیز سے قدم بدلیں، Esc سے بند کریں۔' },
};

const Hedge: React.FC<{ ur: boolean }> = ({ ur }) => (
  <div className="grid grid-cols-2 gap-2 my-2 text-[11px]" aria-hidden>
    {[{ c: 'emerald', up: false, t: ur ? 'مثبت گیما: قیمت اوپر → ڈیلر بیچے' : 'Positive gamma: price up → dealer sells' }, { c: 'rose', up: true, t: ur ? 'منفی گیما: قیمت اوپر → ڈیلر خریدے' : 'Negative gamma: price up → dealer buys' }].map((x) => (
      <div key={x.c} className={`rounded-xl border p-2 text-center ${x.c === 'emerald' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'border-rose-500/40 bg-rose-500/10 text-rose-200'}`}>
        <div className="flex items-center justify-center gap-3 h-9 text-lg font-bold"><span className="text-white/80 gex-bob">▲</span><span className={x.up ? 'gex-bob2' : 'gex-bob3'}>{x.up ? '▲' : '▼'}</span></div>
        <div className="mt-1 leading-snug">{x.t}</div>
      </div>
    ))}
    <style>{`@keyframes gexb{0%,100%{transform:translateY(2px)}50%{transform:translateY(-4px)}}@keyframes gexd{0%,100%{transform:translateY(-3px)}50%{transform:translateY(3px)}}.gex-bob{animation:gexb 1.4s ease-in-out infinite}.gex-bob2{animation:gexb 1.4s ease-in-out infinite}.gex-bob3{animation:gexd 1.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.gex-bob,.gex-bob2,.gex-bob3{animation:none}}`}</style>
  </div>
);

interface Props { facts: TourFacts; onClose: () => void; initialLang?: 'en' | 'ur' }
const GexTour: React.FC<Props> = ({ facts, onClose, initialLang }) => {
  const [i, setI] = useState(0);
  const [menu, setMenu] = useState(false);
  const [lang, setLang] = useState<'en' | 'ur'>(() => initialLang || ((() => { try { return localStorage.getItem('ppfx_gex_tour_lang') === 'ur' ? 'ur' : 'en'; } catch { return 'en'; } })()));
  const step = STEPS[i]; const ur = lang === 'ur'; const txt = ur ? step.ur : step.en; const lb = LABELS[lang];
  const last = i === STEPS.length - 1;
  const items = useMemo(() => (ur ? CHECK_UR : CHECK_EN), [ur]);
  const body = useRef<HTMLDivElement>(null);
  const val = (v: string | ((f: TourFacts) => string)) => (typeof v === 'function' ? v(facts) : v);

  useEffect(() => { try { localStorage.setItem('ppfx_gex_tour_lang', lang); } catch { /* ignore */ } }, [lang]);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); setMenu(false); }, [i]);
  useEffect(() => {
    const el = step.target ? (document.querySelector(`[data-gex="${step.target}"]`) as HTMLElement | null) : null;
    if (!el) return;
    el.style.scrollMarginTop = '70px';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const prev = { outline: el.style.outline, offset: el.style.outlineOffset, shadow: el.style.boxShadow, pos: el.style.position, tr: el.style.transition };
    el.style.outline = '2px solid #22d3ee'; el.style.outlineOffset = '6px'; el.style.boxShadow = '0 0 0 9999px rgba(2,6,23,.55), 0 0 30px rgba(34,211,238,.45)'; el.style.position = el.style.position || 'relative';
    el.style.transition = 'box-shadow .25s, outline-color .25s';
    return () => { el.style.outline = prev.outline; el.style.outlineOffset = prev.offset; el.style.boxShadow = prev.shadow; el.style.position = prev.pos; el.style.transition = prev.tr; };
  }, [step.target, i]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') setI((v) => Math.min(STEPS.length - 1, v + 1)); else if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1)); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const part = (key: 'what' | 'why' | 'how', tone: string) => (
    <div className={`rounded-xl border px-3 py-2 ${tone}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{lb[key]}</div>
      <p className={`mt-0.5 text-slate-100 ${ur ? 'text-[15px] leading-8' : 'text-[13px] leading-relaxed'}`}>{val(txt[key])}</p>
    </div>
  );

  const card = (
    <div role="dialog" aria-modal="false" aria-label="GEX tour" className="fixed inset-x-3 bottom-3 sm:bottom-5 z-[90] mx-auto max-w-2xl" data-testid="gex-tour">
      <div className="rounded-3xl border border-cyan-400/50 bg-slate-950/97 backdrop-blur-xl shadow-2xl shadow-cyan-500/20 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-2" dir="ltr">
          <span className="text-[10px] font-mono-code font-bold tracking-widest text-cyan-300">GEX TOUR · {i + 1}/{STEPS.length}</span>
          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center rounded-lg border border-cyan-500/50 overflow-hidden text-[12px] font-bold" role="group" aria-label={`${LABELS.en.lang} / ${LABELS.ur.lang}`} data-testid="gex-tour-lang">
              <Languages className="w-3.5 h-3.5 mx-1.5 text-cyan-300" />
              <button type="button" aria-pressed={!ur} onClick={() => setLang('en')} className={`px-2.5 py-1 ${!ur ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}>English</button>
              <button type="button" aria-pressed={ur} onClick={() => setLang('ur')} className={`px-2.5 py-1 ${ur ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}>اردو</button>
            </div>
            <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={lb.contents} className="inline-flex items-center gap-1 text-[11px] px-2 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:border-cyan-400"><ListOrdered className="w-3.5 h-3.5" />{lb.contents}</button>
            <button type="button" onClick={onClose} aria-label={lb.close} className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:border-rose-400"><X className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        {menu ? (
          <ol className="max-h-[48vh] overflow-y-auto grid sm:grid-cols-2 gap-1 text-sm" dir={ur ? 'rtl' : 'ltr'}>
            {STEPS.map((s, k) => (
              <li key={s.id}><button type="button" onClick={() => setI(k)} className={`w-full text-start rounded-lg px-2.5 py-1.5 border ${k === i ? 'border-cyan-400 bg-cyan-500/15 text-white' : 'border-slate-800 text-slate-300 hover:border-slate-600'}`}><span className="text-cyan-300 font-mono-code text-[11px]">{k + 1}.</span> {(ur ? s.ur : s.en).t}</button></li>
            ))}
          </ol>
        ) : (
          <div ref={body} className="max-h-[48vh] overflow-y-auto pr-1" dir={ur ? 'rtl' : 'ltr'}>
            <h3 className={`font-bold text-white ${ur ? 'text-xl leading-relaxed' : 'text-base sm:text-lg'}`}>{txt.t}</h3>
            {step.art === 'hedge' && <Hedge ur={ur} />}
            <div className="mt-2 space-y-2">
              {part('what', 'border-sky-500/30 bg-sky-500/10 text-sky-200')}
              {part('why', 'border-violet-500/30 bg-violet-500/10 text-violet-200')}
              {part('how', 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200')}
            </div>
            {step.art === 'checklist' && <ol className={`mt-2 space-y-1.5 ${ur ? 'text-[15px] leading-8' : 'text-sm'} text-slate-200`}>{items.map((x, k) => <li key={k} className="flex gap-2"><span className="shrink-0 grid place-items-center w-5 h-5 rounded-full bg-cyan-500 text-slate-950 text-[11px] font-bold mt-1">{k + 1}</span><span>{x}</span></li>)}</ol>}
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-2" dir="ltr">
          <div className="flex gap-1" aria-hidden>{STEPS.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-5 bg-cyan-400' : 'w-1.5 bg-slate-700'}`} />)}</div>
          <div className="flex gap-2">
            <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 disabled:opacity-30"><ChevronLeft className="w-3.5 h-3.5" />{lb.back}</button>
            <button type="button" onClick={() => (last ? onClose() : setI(i + 1))} className="inline-flex items-center gap-1 text-xs px-3.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400">{last ? lb.done : lb.next}{!last && <ChevronRight className="w-3.5 h-3.5" />}</button>
          </div>
        </div>
        <div className="mt-1.5 text-[10px] text-slate-500 text-center" dir={ur ? 'rtl' : 'ltr'}>{lb.hint}</div>
      </div>
    </div>
  );
  // Rendered on <body>: inside the page an animated ancestor would make "fixed" relative to it and push the card off screen.
  return typeof document !== 'undefined' ? createPortal(card, document.body) : card;
};
export default GexTour;
