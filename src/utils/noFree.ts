/** The offer is never described as free or at no cost; viewers are sent to the link in the bio instead. Words like “free-flowing” and “timeframe” are kept. */
export const noFree = (t?: string): string => (t || '')
  .replace(/\b(?:bilkul |totally |completely |100% |absolutely )?free(?: of cost| of charge)?\b(?!-)/gi, '')
  .replace(/\b(?:at )?no cost\b/gi, '')
  .replace(/(?:بالکل )?(?:مفت|فری)(?!م)/g, '')
  .replace(/\s{2,}/g, ' ').replace(/\s+([.,!?:۔])/g, '$1').trim();

/** Videos talk about the application, never about prices: any sentence that carries a money figure is dropped. */
const MONEY = /(\$\s?\d|\d\s?(?:usd|dollars?)\b|\bdollars?\b|ڈالر|\bper month\b|\bmonthly (?:fee|payment)\b|\bone[- ]time (?:fee|payment)\b|\bregistration fee\b)/i;
export const noPrice = (t?: string): string => { const x = t || ''; if (!MONEY.test(x)) return x; return x.split(/(?<=[.!?۔])\s+/).filter((q) => !MONEY.test(q)).join(' ').trim(); };
