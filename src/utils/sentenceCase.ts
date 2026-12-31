/**
 * Many labels are typed in capital letters ("DAILY LOSS LIMIT"). The build writes them in sentence case ("Daily loss limit"), so the terminal reads calmly
 * without anybody having to rewrite hundreds of pages, and new pages follow by themselves. Abbreviations, codes and names keep their own spelling.
 */
const KEEP = new Set(('SBT PDF AI SL TP BE USD EUR GBP JPY AUD CAD CHF NZD CNY PKR INR AED SAR XAU XAG WTI BTC ETH XRP SOL USC USDT USDC XAUUSD XAGUSD EURUSD GBPUSD USDJPY AUDUSD USDCAD USDCHF NZDUSD BTCUSDT ETHUSDT BTCUSD ETHUSD USOIL UKOIL NATGAS ' +
  'DXY VIX SPX NDX NAS DJI GER FTSE AAPL PSX KSE NSE BSE COT CFTC GEX FX CFD ETF IPO GDP CPI PPI PCE PMI NFP FOMC ECB BOE BOJ RBA SNB FRED SEC EIA HTF LTF MTF RR ICT FVG OB BOS SMC SMT MSS CHOCH VSA OTE POI EMA SMA RSI MACD VWAP ATR ADR OHLC HOD LOD PNL ROI KPI ' +
  'FOMO DEFCON CBT ACT ADHD HRV UTC GMT EST PKT NY UK US EU UAE AM PM CSV JSON XML XLSX ZIP PFX PNG JPG JPEG SVG HTML CSS API URL ID IP OTP PIN QR SMS PWA HD DVD GPS RAM CPU GPU OK FAQ TV PC DM CEO DNA HUD LAB2 NASA ESA ISS MT KYC AML CRT KVDB DB SQL IV PV RPM BPM HZ TLT GLD').split(' '));
const NAMES: Record<string, string> = {
  TRADINGVIEW: 'TradingView', PRIMEPIPFX: 'PrimePipFX', PRIMEPIPSFX: 'PrimePipsFX', PRIMEPIP: 'PrimePip', PRIMPIPFX: 'PrimePipFX', WHATSAPP: 'WhatsApp', YOUTUBE: 'YouTube', TELEGRAM: 'Telegram', TIKTOK: 'TikTok', GOOGLE: 'Google', GITHUB: 'GitHub', MYFXBOOK: 'Myfxbook', DUKASCOPY: 'Dukascopy', METATRADER: 'MetaTrader', JAVASCRIPT: 'JavaScript', EXCEL: 'Excel', NASDAQ: 'Nasdaq',
  WAHAB: 'Wahab', ZAFAR: 'Zafar', LONDON: 'London', YORK: 'York', TOKYO: 'Tokyo', SYDNEY: 'Sydney', KARACHI: 'Karachi', PAKISTAN: 'Pakistan', INDIA: 'India', ASIA: 'Asia', ASIAN: 'Asian', EUROPE: 'Europe', AMERICA: 'America', JAPANESE: 'Japanese', ISLAMIC: 'Islamic', FED: 'Fed', FIBONACCI: 'Fibonacci', FIB: 'Fib', HANAFI: 'Hanafi', "SHAFI'I": "Shafi'i", MALIKI: 'Maliki', HANBALI: 'Hanbali',
  OAUTH: 'OAuth', MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', MONDAY: 'Monday', TUESDAY: 'Tuesday', WEDNESDAY: 'Wednesday', THURSDAY: 'Thursday', FRIDAY: 'Friday', SATURDAY: 'Saturday', SUNDAY: 'Sunday', JANUARY: 'January', FEBRUARY: 'February', OCTOBER: 'October', NOVEMBER: 'November', DECEMBER: 'December', I: 'I', "I'M": "I'm", "I'LL": "I'll", "I'VE": "I've", PRIME: 'Prime', USDTS: 'USDTs', PDFS: 'PDFs',
};
const PHRASES: [RegExp, string][] = [[/\bnew york\b/gi, 'New York'], [/\bus dollar\b/gi, 'US dollar'], [/\bprime pip\b/gi, 'Prime Pip'], [/\bp&l\b/gi, 'P&L'], [/\bq&a\b/gi, 'Q&A'], [/\br:r\b/gi, 'R:R'], [/\bgoogle drive\b/gi, 'Google Drive'], [/\bcommand center\b/gi, 'Command Center'], [/\bpro sbt\b/g, 'Pro SBT']];

/** True for a label that shouts: at least four letters, all capitals, and at least one ordinary word. */
export function shouts(text: string): boolean {
  const letters = text.replace(/&[a-z]+;/g, '').replace(/[^A-Za-z]/g, ''); if (letters.length < 4 || letters !== letters.toUpperCase()) return false;
  return (text.match(/[A-Z][A-Z'’]*/g) ?? []).some((w) => w.length >= 3 && !KEEP.has(w));
}
/** `start` is false for a piece that continues a sentence, for example after a number or a bold word. */
export function sentenceCase(text: string, start = true): string {
  if (!shouts(text)) return text;
  const entity: string[] = []; let up = start;
  const held = text.replace(/&[a-zA-Z#0-9]+;/g, (e) => { entity.push(e); return `\u0000${entity.length - 1}\u0000`; });
  let out = held.replace(/\u0000\d+\u0000|[A-Z][A-Z0-9'’]*|[0-9][A-Z0-9]*|[.!?•|·—–:(\[\n]|[^\sA-Z0-9.!?•|·—–:(\[\n]+|\s+/g, (w) => {
    if (/^\s+$/.test(w) || w[0] === '\u0000') return w;
    if (/^[.!?•|·—–:(\[\n]$/.test(w)) { if (/[.!?•|·]/.test(w)) up = true; return w; }
    if (/^[0-9]/.test(w)) { up = false; return /^\d+(ST|ND|RD|TH)$/.test(w) ? w.toLowerCase() : w; }
    if (!/^[A-Z]/.test(w)) return w;
    const first = up; up = false;
    if (KEEP.has(w) || /\d/.test(w)) return w; if (NAMES[w]) return NAMES[w];
    const low = w.toLowerCase(); return first ? low[0].toUpperCase() + low.slice(1) : low;
  });
  for (const [re, to] of PHRASES) out = out.replace(re, to);
  return out.replace(/\u0000(\d+)\u0000/g, (_, n) => entity[Number(n)]);
}
