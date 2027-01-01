import type { CategoryBrief } from './briefs';

/**
 * Explanations of the admin's own pages, for Prime's answers to the admin. Loaded for the admin only, never shown or searched for members.
 * path: the names to press inside the category. The texts follow what the pages themselves say; change them together.
 */
export const ADMIN_BRIEFS: Record<string, { path: string[]; brief: CategoryBrief }> = {
  'FUNDAMENTAL_INDICATORS/AUDIT': { path: ['Fundamentals', 'Data Audit'], brief: {
    name: ['Data Audit', 'ڈیٹا آڈٹ'],
    what: ['It shows what every score is built from: for each asset the score, the confidence, and how many of its indicators are live, stale or missing.', 'یہ دکھاتا ہے کہ ہر اسکور کس چیز سے بنا ہے: ہر اثاثے کا اسکور، اعتماد، اور اس کے کتنے انڈیکیٹر لائیو، پرانے یا غائب ہیں۔'],
    how: [
      ['Live means released inside its normal cycle. Stale means too old: it is left out of the score. Missing means there is no usable observation.', 'لائیو کا مطلب اپنے معمول کے وقت میں جاری ہوا۔ پرانا (stale) اسکور سے نکال دیا جاتا ہے۔ غائب (missing) کا مطلب کوئی قابلِ استعمال ڈیٹا نہیں۔'],
      ['“Currency parity” shows one indicator for all eight currencies, so you see that each is treated the same way.', '“Currency parity” ایک انڈیکیٹر آٹھوں کرنسیوں کے لیے دکھاتا ہے، تاکہ پتا چلے کہ سب کے ساتھ ایک جیسا سلوک ہوتا ہے۔'],
      ['Type a symbol in the search box, or switch on “Gaps only” to see only assets where something is missing or old.', 'سرچ میں علامت لکھیں، یا “Gaps only” آن کریں تاکہ صرف وہ اثاثے نظر آئیں جن میں کچھ کم یا پرانا ہے۔'],
      ['The last column names each gap with its date. Press the round arrow to check again; it also refreshes by itself every two minutes.', 'آخری خانہ ہر کمی کا نام اور تاریخ بتاتا ہے۔ دوبارہ چیک کرنے کے لیے گول تیر دبائیں؛ یہ ہر دو منٹ بعد خود بھی تازہ ہوتا ہے۔'],
    ],
    why: [['You can prove that a score uses real, fresh data.', 'آپ ثابت کر سکتے ہیں کہ اسکور اصل اور تازہ ڈیٹا استعمال کرتا ہے۔'], ['You see at once why an asset has no score.', 'فوراً پتا چل جاتا ہے کہ کسی اثاثے کا اسکور کیوں نہیں ہے۔']],
    note: ['Some paid surveys have a free stand-in, and central-bank gold buying has no free live feed, so it is not scored. Only the admin sees this tab.', 'کچھ ادا شدہ سروے کی جگہ مفت متبادل استعمال ہوتا ہے، اور مرکزی بینکوں کی سونے کی خریداری کا مفت لائیو ڈیٹا نہیں، اس لیے اس کا اسکور نہیں بنتا۔ یہ ٹیب صرف ایڈمن دیکھتا ہے۔'],
  } },
  'FUNDAMENTAL_INDICATORS/SOURCES': { path: ['Fundamentals', 'Sources & Method'], brief: {
    name: ['Sources & Method', 'ذرائع اور طریقہ'],
    what: ['The list of all live data sources with their state, and the exact way a score is calculated.', 'تمام لائیو ڈیٹا ذرائع کی فہرست ان کی حالت کے ساتھ، اور اسکور نکالنے کا مکمل طریقہ۔'],
    how: [
      ['Each source shows its state, the time of the last successful fetch, and the problem if there is one.', 'ہر ذریعے کی حالت، آخری کامیاب اپڈیٹ کا وقت، اور اگر کوئی مسئلہ ہو تو وہ دکھایا جاتا ہے۔'],
      ['One indicator runs from −100 to +100: 45% surprise against the forecast, 30% change from the last value, 25% level, such as the inflation target.', 'ایک انڈیکیٹر −100 سے +100 تک ہوتا ہے: 45% پیش گوئی سے فرق، 30% پچھلی قدر سے تبدیلی، 25% سطح، جیسے افراطِ زر کا ہدف۔'],
      ['Indicators make pillars (monetary policy, inflation, jobs, growth, trade, positioning), and pillars make the score with the weights on each card.', 'انڈیکیٹر مل کر ستون بناتے ہیں (مانیٹری پالیسی، افراطِ زر، روزگار، ترقی، تجارت، پوزیشننگ)، اور ستون کارڈ پر لکھے وزن کے ساتھ اسکور بناتے ہیں۔'],
      ['A pair is base minus quote, divided by two. Old data loses weight, and missing data is left out, never guessed.', 'جوڑے کا اسکور: پہلی کرنسی منفی دوسری، تقسیم دو۔ پرانا ڈیٹا وزن کھو دیتا ہے، اور غائب ڈیٹا نکال دیا جاتا ہے، کبھی اندازہ نہیں لگایا جاتا۔'],
    ],
    why: [['You can explain every number to a student.', 'آپ طالب علم کو ہر نمبر سمجھا سکتے ہیں۔'], ['Confidence below 50% tells you that a reading is only provisional.', '50% سے کم اعتماد کا مطلب ہے کہ نتیجہ ابھی عارضی ہے۔']],
    note: ['Bullish % shows the balance of evidence, not the chance that price rises. Members see two small games in this tab instead.', 'بلش فیصد ثبوتوں کا توازن ہے، قیمت بڑھنے کا امکان نہیں۔ ممبرز کو اس ٹیب میں دو چھوٹی گیمز نظر آتی ہیں۔'],
  } },
  'ADMIN/members': { path: ['Members & logins'], brief: {
    name: ['Members & logins', 'ممبرز اور لاگ اِن'],
    what: ['All member accounts: who has access, until when, and what each one has paid for.', 'تمام ممبر اکاؤنٹ: کس کو رسائی ہے، کب تک، اور کس نے کس چیز کی ادائیگی کی ہے۔'],
    how: [['Search for a member to see or change his access.', 'ممبر کو تلاش کریں اور اس کی رسائی دیکھیں یا بدلیں۔'], ['“Create customer” makes a new account and writes a ready WhatsApp message with the login.', '“Create customer” نیا اکاؤنٹ بناتا ہے اور لاگ اِن کے ساتھ تیار واٹس ایپ پیغام لکھ دیتا ہے۔']],
    why: [['Access is given and ended in one place.', 'رسائی ایک ہی جگہ سے دی اور ختم کی جاتی ہے۔']], note: ['Prime explains this page, but he never changes an account or a password.', 'پرائم یہ صفحہ سمجھاتا ہے، لیکن کبھی کوئی اکاؤنٹ یا پاس ورڈ نہیں بدلتا۔'],
  } },
  'ADMIN/login-security': { path: ['Login security'], brief: {
    name: ['Login security', 'لاگ اِن سیکیورٹی'],
    what: ['Who signed in, when, from which city and device, with a map and a warning for unusual sign-ins.', 'کس نے، کب، کس شہر اور ڈیوائس سے لاگ اِن کیا، نقشے اور غیر معمولی لاگ اِن کی وارننگ کے ساتھ۔'],
    how: [['Select a name to see his recent sign-ins on the map.', 'نام چنیں اور نقشے پر اس کے حالیہ لاگ اِن دیکھیں۔'], ['Press “Send warning” to show that member a security message.', '“Send warning” دبائیں تو اس ممبر کو سیکیورٹی پیغام دکھایا جاتا ہے۔']],
    why: [['You notice a shared account early.', 'مشترکہ اکاؤنٹ جلد پکڑا جاتا ہے۔']], note: ['The place comes from the internet address and names the network’s city, not a home.', 'جگہ انٹرنیٹ ایڈریس سے نکلتی ہے اور نیٹ ورک کا شہر بتاتی ہے، گھر نہیں۔'],
  } },
  'ADMIN/whatsapp': { path: ['WhatsApp'], brief: {
    name: ['WhatsApp setup alerts', 'واٹس ایپ سیٹ اپ الرٹس'],
    what: ['Sends confirmed H1 and M5 entries with the SBT chart, stop loss, target and 1:2 position to the WhatsApp numbers you choose.', 'تصدیق شدہ H1 اور M5 انٹریز SBT چارٹ، اسٹاپ لاس، ٹارگٹ اور 1:2 پوزیشن کے ساتھ آپ کے چنے ہوئے واٹس ایپ نمبروں پر بھیجتا ہے۔'],
    how: [['Press “Link WhatsApp” once and scan the code with the phone that sends the alerts.', 'ایک بار “Link WhatsApp” دبائیں اور الرٹ بھیجنے والے فون سے کوڈ اسکین کریں۔'], ['Send yourself a test setup, then choose the markets and the recipients.', 'خود کو ایک ٹیسٹ سیٹ اپ بھیجیں، پھر مارکیٹس اور وصول کنندگان چنیں۔']],
    why: [['Students hear about a setup at once, also away from the terminal.', 'طلبہ کو سیٹ اپ کا فوراً پتا چلتا ہے، ٹرمینل سے دور بھی۔']],
  } },
  'ADMIN/partners': { path: ['Partners'], brief: {
    name: ['Partners', 'پارٹنرز'],
    what: ['The partner program: who applied through a partner’s link, which fees came in, and what you owe each partner.', 'پارٹنر پروگرام: کس نے پارٹنر کے لنک سے درخواست دی، کون سی فیس آئی، اور ہر پارٹنر کو کتنا دینا ہے۔'],
    how: [['Press “Fee received” or “Reject” for each application.', 'ہر درخواست کے لیے “Fee received” یا “Reject” دبائیں۔'], ['Press “Mark $ paid” after you have paid a partner.', 'پارٹنر کو ادائیگی کے بعد “Mark $ paid” دبائیں۔']], why: [['You always know what is due to whom.', 'ہمیشہ معلوم رہتا ہے کہ کس کا کتنا باقی ہے۔']],
  } },
  'ADMIN/insights': { path: ['Bot reservations & feedback'], brief: {
    name: ['Bot reservations & feedback', 'بوٹ ریزرویشن اور رائے'],
    what: ['Reservations for the SBT bot, reviews, what users say is missing, automatic error reports and the most used sections of the last 60 days.', 'SBT بوٹ کی ریزرویشن، ریویوز، صارفین کے مطابق کیا کم ہے، خودکار ایرر رپورٹس اور پچھلے 60 دن کے سب سے زیادہ استعمال ہونے والے حصے۔'],
    how: [['Read the errors first: they show on whose screen something went wrong, and how often.', 'پہلے ایررز پڑھیں: یہ بتاتے ہیں کہ کس اسکرین پر کیا غلط ہوا اور کتنی بار۔'], ['Look at the most used sections to see what students value.', 'سب سے زیادہ استعمال ہونے والے حصے دیکھیں تاکہ پتا چلے طلبہ کو کیا پسند ہے۔']], why: [['You improve what students really use.', 'آپ وہی بہتر کرتے ہیں جو طلبہ واقعی استعمال کرتے ہیں۔']],
  } },
};
