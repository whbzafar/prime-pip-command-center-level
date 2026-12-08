export interface BriefInput { regime: "positive" | "negative" | "neutral"; uncertain?: boolean; flip: number | null; flipStatus?: "found" | "multiple" | "none"; callWall: number | null; putWall: number | null; maxPain: number | null; expectedMove: { pct: number; dte: number } | null }

/** Explains only numbers the engine already validated. No model, no invention. */
export interface GexBrief { en: string[]; ur: string[] }
export function briefOf(g: BriefInput, unit: string, shown: (n: number | null) => number | null, status: string): GexBrief {
  const f = (n: number | null) => { const v = shown(n); return v === null || !Number.isFinite(v) ? "n/a" : v >= 1000 ? v.toFixed(0) : v.toFixed(2); };
  const en: string[] = [], ur: string[] = [];
  const stable = !g.uncertain;
  const rEn = g.regime === "positive" ? "positive gamma: dealers' hedging tends to calm moves and keep price in a range" : g.regime === "negative" ? "negative gamma: dealers' hedging tends to amplify moves, so breakouts can run" : "close to neutral gamma: no strong hedging effect either way";
  const rUr = g.regime === "positive" ? "مثبت گیما: ڈیلرز کی ہیجنگ عموماً حرکت کو پرسکون اور رینج میں رکھتی ہے" : g.regime === "negative" ? "منفی گیما: ڈیلرز کی ہیجنگ حرکت کو بڑھاتی ہے، اس لیے بریک آؤٹ تیز ہو سکتے ہیں" : "تقریباً نیوٹرل گیما: ہیجنگ کا کوئی مضبوط اثر نہیں";
  en.push(`Data status: ${status} (about 15 minutes delayed, not real time).`); ur.push(`ڈیٹا کی حالت: ${status} (تقریباً 15 منٹ کی تاخیر، ریئل ٹائم نہیں)۔`);
  en.push(stable ? `Regime: ${rEn}.` : `Regime: unstable. Total gamma changes sign within 1% of price, so treat the regime as uncertain.`); ur.push(stable ? `ریجیم: ${rUr}۔` : `ریجیم: غیر مستحکم۔ کل گیما قیمت کے 1% کے اندر سائن بدلتا ہے، اس لیے اسے غیر یقینی سمجھیں۔`);
  if (g.flipStatus === "none" || g.flip === null) { en.push("No gamma flip level was found within 15% of price."); ur.push("قیمت کے 15% کے اندر کوئی گیما فلپ لیول نہیں ملا۔"); }
  else { en.push(`Gamma flip ${f(g.flip)} ${unit}${g.flipStatus === "multiple" ? " (several crossings exist; this is the nearest)" : ""}: above it hedging tends to stabilise, below it to amplify.`); ur.push(`گیما فلپ ${f(g.flip)} ${unit}${g.flipStatus === "multiple" ? " (کئی کراسنگ ہیں؛ یہ سب سے قریب ہے)" : ""}: اس کے اوپر ہیجنگ استحکام لاتی ہے، نیچے حرکت بڑھاتی ہے۔`); }
  if (g.callWall !== null) { en.push(`Call wall ${f(g.callWall)}: heaviest call gamma above price, a common resistance area.`); ur.push(`کال وال ${f(g.callWall)}: قیمت کے اوپر سب سے زیادہ کال گیما، اکثر مزاحمت کا علاقہ۔`); }
  if (g.putWall !== null) { en.push(`Put wall ${f(g.putWall)}: heaviest put gamma below price, a common support area.`); ur.push(`پٹ وال ${f(g.putWall)}: قیمت کے نیچے سب سے زیادہ پٹ گیما، اکثر سپورٹ کا علاقہ۔`); }
  if (g.maxPain !== null) { en.push(`Max Pain ${f(g.maxPain)} (all expiries combined).`); ur.push(`میکس پین ${f(g.maxPain)} (تمام ایکسپائریز ملا کر)۔`); }
  if (g.expectedMove) { const p = (g.expectedMove.pct * 100).toFixed(2); en.push(`Options imply about ±${p}% by the next expiry (${g.expectedMove.dte} days).`); ur.push(`آپشنز اگلی ایکسپائری (${g.expectedMove.dte} دن) تک تقریباً ±${p}% حرکت ظاہر کرتے ہیں۔`); }
  en.push("Open interest cannot show who is long or short, so signs follow the standard dealer assumption: an estimate, not observed positioning. A level is a place to watch, not an entry."); ur.push("اوپن انٹرسٹ یہ نہیں بتاتا کہ کون لانگ یا شارٹ ہے، اس لیے سائن معیاری ڈیلر مفروضے پر ہیں: یہ اندازہ ہے، اصل پوزیشننگ نہیں۔ لیول دیکھنے کی جگہ ہے، انٹری نہیں۔");
  return { en, ur };
}
