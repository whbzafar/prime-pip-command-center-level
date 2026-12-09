/** Use cases of the SBT fib/targets toolkit, as supplied by the course owner. Only supplied details are listed. */
export const SBT_USE_CASES_OVERVIEW_IMAGE = '/SBT/use-cases/overview.png';

export interface SbtUseCaseDirection { image: string; rules: string[] }
export interface SbtUseCase {
  id: string;
  number: number;
  title: string;
  /** Sub-items that are named in the overview but whose details have not been supplied yet. */
  subItems?: string[];
  bullish?: SbtUseCaseDirection;
  bearish?: SbtUseCaseDirection;
}

export const SBT_USE_CASES: SbtUseCase[] = [
  {
    id: 'UC-1-TARGETS',
    number: 1,
    title: 'Finding Targets',
    bullish: {
      image: '/SBT/use-cases/finding-targets-bullish.png',
      rules: [
        'We will apply fib from the area of 3, till the low that has just formed (High to low).',
        'Target range will be 141-161 (Safe target), and 200 as extended target.',
      ],
    },
    bearish: {
      image: '/SBT/use-cases/finding-targets-bearish.png',
      rules: [
        'From area of 3, till the high that has just formed (Low to High).',
        'Target range will be 141-161 (safe target), 200 as extended target.',
      ],
    },
  },
  {
    id: 'UC-2-RETRACEMENTS',
    number: 2,
    title: 'Retracements',
    subItems: ['Shallow retracements', 'Deep Retracements', 'Anticipating reversals', 'Finding major correction'],
  },
];
