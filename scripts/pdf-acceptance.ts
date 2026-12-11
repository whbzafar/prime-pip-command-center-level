// Generates the multilingual acceptance PDF through the real engine and prints the evidence. Run: npx tsx scripts/pdf-acceptance.ts <outdir>
import fs from 'fs'; import path from 'path';
import { generateDocument } from '../server/agent/core/documents';
import { pdfHealth } from '../server/agent/core/pdfEngine';
const out = process.argv[2] || '/tmp/pdf-acc'; fs.mkdirSync(out, { recursive: true });
const urPara = 'سونے کی قیمت آج امریکی ڈالر کے مقابلے میں مستحکم رہی۔ تاجروں کو چاہیے کہ ہر ٹریڈ میں اپنے اکاؤنٹ کا صرف ایک فیصد خطرہ مول لیں اور اسٹاپ لاس پہلے لگائیں۔ مارکیٹ ڈھانچے کی تبدیلی کے بعد ہی داخل ہوں۔';
const sections: any[] = [
  { heading: 'خلاصہ — Executive Summary', paragraphs: [urPara, 'Gold (XAUUSD) held above the daily support while the dollar index eased. Risk 1% per trade; the stop is placed before the entry.', 'آج XAUUSD نے $2,650.50 کی سپورٹ برقرار رکھی اور €1,250 کے برابر رقم پر ٹریڈ کا حجم 0.5 lot رہا، جبکہ RSI 58.3 پر تھا۔'] , bullets: ['لیکویڈیٹی سویپ کا انتظار کریں (wait for the liquidity sweep)', 'Order Block اور Fair Value Gap کی نشاندہی کریں', 'Risk:Reward کم از کم 1:2 ہونا چاہیے'] },
  { heading: 'Price levels / قیمت کی سطحیں', table: { headers: ['Level / سطح', 'Price / قیمت', 'Note / نوٹ'], rows: [['Support / سپورٹ', '$2,650.50', 'Daily — روزانہ'], ['Resistance / مزاحمت', '$2,712.00', 'Weekly — ہفتہ وار'], ['Pivot / پیوٹ', '£2,680.25', 'پاکستانی روپے ₨ 745,000'], ['Stop Loss', '2,640.00', 'ایک فیصد خطرہ']] } },
  { heading: 'عربی نص — Arabic sample', paragraphs: ['ارتفع سعر الذهب اليوم مقابل الدولار الأمريكي وبقي فوق مستوى الدعم الرئيسي. يجب على المتداولين إدارة المخاطر بعناية.', 'The previous paragraph is Modern Standard Arabic rendered with Noto Naskh Arabic.'] },
  { heading: 'Trading terminology', paragraphs: ['Break of Structure (BOS), Change of Character (CHoCH), Order Block (OB), Fair Value Gap (FVG), Premium/Discount, Inducement, Liquidity Sweep, Mitigation.', 'اصطلاحات: بریک آف سٹرکچر، آرڈر بلاک، لیکویڈیٹی، سلپ ایج، اسپریڈ، مارجن کال۔'] },
];
for (let i = 1; i <= 6; i++) sections.push({ heading: `باب ${i} — Chapter ${i}`, paragraphs: [urPara + ' ' + urPara, 'This is an English paragraph used to push the document across several pages, mixed with اردو الفاظ inside the sentence, then back to English with numbers 1,234.56 and 98.7%.'], table: { headers: ['#', 'نام / Name', 'قدر / Value'], rows: [[1, 'ایک', 12.5], [2, 'دو / Two', '3,400'], [3, 'تین', '−0.75%']] } });
const g = await generateDocument({ title: 'ٹریڈنگ رپورٹ — Trading Report (Urdu/English)', subtitle: 'Multilingual PDF acceptance test · XAUUSD', author: 'PrimePip Agent', sections }, 'pdf');
fs.writeFileSync(path.join(out, 'acceptance.pdf'), g.data);
console.log(JSON.stringify({ name: g.name, bytes: g.data.length, engine: g.engine, warnings: g.warnings, checks: g.checks, health: pdfHealth() }, null, 1));
