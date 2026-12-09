/** The "conditions" that can be applied on area 2 (or MB) before Models 7-10 are used.
 *  Only the conditions the course owner has supplied are listed here; the rest are added as they arrive. */
export interface SbtCondition {
  id: string;
  number: number;
  title: string;
  appliesTo: string;
  bullishImage: string;
  bearishImage: string;
}

export const SBT_CONDITIONS_TOTAL = 5;

export const SBT_CONDITIONS: SbtCondition[] = [
  {
    id: 'COND-1-MITIGATED',
    number: 1,
    title: 'When PD Array is already Mitigated',
    appliesTo: 'Models 7 to 10',
    bullishImage: '/SBT/conditions/mitigated-bullish.png',
    bearishImage: '/SBT/conditions/mitigated-bearish.png',
  },
];
