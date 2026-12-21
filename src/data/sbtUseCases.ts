/** Use cases of the SBT fib/targets toolkit, as supplied by the course owner. Only supplied details are listed. */
export const SBT_USE_CASES_OVERVIEW_IMAGE = '/SBT/use-cases/overview.webp';

export interface SbtUseCaseDirection { image: string; rules: string[] }
export interface SbtUseCase {
  id: string;
  number: number;
  title: string;
  /** Sub-items that are named in the overview but whose details have not been supplied yet. */
  subItems?: string[];
  /** Retracement levels: which fib zone is expected for which kind of move. */
  levels?: { context: string; text: string; zone: string; kind: string }[];
  /** Written walk-through of a scenario (definition, question, rules). */
  frameworks?: { title: string; heading: string; definition: string; question: string; rules: string[]; groups: { label: string; from: number; to: number }[] }[];
  bullish?: SbtUseCaseDirection;
  bearish?: SbtUseCaseDirection;
}

export const SBT_USE_CASES: SbtUseCase[] = [
  {
    id: 'UC-1-TARGETS',
    number: 1,
    title: 'Finding Targets',
    bullish: {
      image: '/SBT/use-cases/finding-targets-bullish.webp',
      rules: [
        'We will apply fib from the area of 3, till the low that has just formed (High to low).',
        'Target range will be 141-161 (Safe target), and 200 as extended target.',
        'All fib extension levels to watch for targets: 1.414, 1.618, 2, 2.414, 3, 3.272, 4, 4.272, 4.618.',
      ],
    },
    bearish: {
      image: '/SBT/use-cases/finding-targets-bearish.webp',
      rules: [
        'From area of 3, till the high that has just formed (Low to High).',
        'Target range will be 141-161 (safe target), 200 as extended target.',
        'All fib extension levels to watch for targets (measured downward): 1.414, 1.618, 2, 2.414, 3, 3.272, 4, 4.272, 4.618.',
      ],
    },
  },
  {
    id: 'UC-2-RETRACEMENTS',
    number: 2,
    title: 'Retracements',
    levels: [
      { context: 'Trend Continuation', text: 'Fib expected retracement wave is usually around 23-38%, 50%', zone: '23-38% (50%)', kind: 'Shallow retracement' },
      { context: 'Trend Reversal', text: 'Expected retracement wave is usually around 50-61.8%, 78.6%', zone: '50-61.8% (78.6%)', kind: 'Deep retracement' },
    ],
    frameworks: [
      {
        title: 'Fibonacci framework of SBT Models',
        heading: 'OverExtended Wave (shallow retracement)',
        definition: 'When both of fib levels (23-38%) are way above (Buy) or below (sell) the structural areas, this impulse will be called overextended wave.',
        question: 'How are we going to trade?',
        rules: [
          'There must be a unmitigated PD array at the fib zone (23-38) in same timeframe.',
          'PD Array (FVG, OB, SND).',
          'If there is no PD Array at fib zone, then we will need either a IDM/SWEEP.',
          'Ideally we will look for a SBT Model at M30, M15 at this fib zone. If not then we can use m5 structure to find a SBT model.',
          'First target will be area of 3.',
        ],
        // Only groups the supplied rules in order; the rule wording itself is unchanged.
        groups: [
          { label: 'Setup conditions', from: 0, to: 3 },
          { label: 'Entry timeframe', from: 3, to: 4 },
          { label: 'Target', from: 4, to: 5 },
        ],
      },
    ],
    subItems: ['Anticipating reversals', 'Finding major correction'],
  },
];
