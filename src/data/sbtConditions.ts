/** The "conditions" that can be applied on area 2 (or MB) before Models 7-10 are used.
 *  Only the conditions the course owner has supplied are listed here; the rest are added as they arrive. */
export interface SbtConditionVariation {
  id: string;
  label: string;
  bullishImage: string;
  bearishImage: string;
}

export interface SbtCondition {
  id: string;
  number: number;
  title: string;
  appliesTo: string;
  variations: SbtConditionVariation[];
}

export const SBT_CONDITIONS_TOTAL = 5;

const P = '/SBT/conditions/';
const V = '?v=20261221c'; // bump when a picture is replaced so browsers fetch the new one

export const SBT_CONDITIONS: SbtCondition[] = [
  {
    id: 'COND-1-MITIGATED',
    number: 1,
    title: 'When PD Array is already Mitigated',
    appliesTo: 'Models 7 to 10',
    variations: [
      { id: 'COND-1-V1', label: 'Variation 1', bullishImage: `${P}mitigated-bullish.webp${V}`, bearishImage: `${P}mitigated-bearish.webp${V}` },
      { id: 'COND-1-L1', label: 'Variation 2 (Level 1)', bullishImage: `${P}mitigated-l1-bullish.webp${V}`, bearishImage: `${P}mitigated-l1-bearish.webp${V}` },
    ],
  },
  {
    id: 'COND-2-STRUCTURE-OVERLAP',
    number: 2,
    title: 'Structure Level Overlap (Buy Structure Level)',
    appliesTo: 'Models 7 to 10',
    variations: [
      { id: 'COND-2-L1', label: 'Level 1 overlap', bullishImage: `${P}overlap-l2-bullish.webp${V}`, bearishImage: `${P}overlap-l2-bearish.webp${V}` },
      { id: 'COND-2-L2', label: 'Level 2 overlap', bullishImage: `${P}overlap-l1-bullish.webp${V}`, bearishImage: `${P}overlap-l1-bearish.webp${V}` },
    ],
  },
  {
    id: 'COND-3-NO-PD-ARRAY',
    number: 3,
    title: "When there isn't any PD Array",
    appliesTo: 'Models 7 to 10',
    variations: [
      { id: 'COND-3', label: 'No PD Array', bullishImage: `${P}no-pd-bullish.webp${V}`, bearishImage: `${P}no-pd-bearish.webp${V}` },
    ],
  },
  {
    id: 'COND-4-FAILURE-SWING',
    number: 4,
    title: 'When market has reached the target of 3 (Failure Swing)',
    appliesTo: 'Models 7 to 10',
    variations: [
      { id: 'COND-4', label: 'Failure swing', bullishImage: `${P}failure-swing-bullish.webp${V}`, bearishImage: `${P}failure-swing-bearish.webp${V}` },
    ],
  },
  {
    id: 'COND-5-UNMITIGATED-RETRACE',
    number: 5,
    title: 'When market retrace back from Unmitigated OB/SnD',
    appliesTo: 'Models 7 to 10',
    variations: [
      { id: 'COND-5', label: 'Retrace from unmitigated OB/SnD', bullishImage: `${P}unmitigated-retrace-bullish.webp${V}`, bearishImage: `${P}unmitigated-retrace-bearish.webp${V}` },
    ],
  },
];
