/** Pro Time Frame notes (multiple timeframe analysis) for the SBT models. Transcribed from the course board. */
const P = '/SBT/timeframe/';
const V = '?v=20261221a';

export interface TfBlock {
  heading?: string;
  intro?: string;
  points?: string[];
  numbered?: boolean;
  note?: string;
}
export interface TfSection {
  id: string;
  tag: string;
  title: string;
  tone: 'teal' | 'amber' | 'violet' | 'rose' | 'sky';
  blocks: TfBlock[];
  images?: { src: string; alt: string; caption: string }[];
}

export const SBT_TIMEFRAME_SECTIONS: TfSection[] = [
  {
    id: 'mta-rules',
    tag: 'SECTION 1',
    title: 'Multiple Timeframe Analysis (MTA): the 5 rules',
    tone: 'teal',
    blocks: [
      {
        numbered: true,
        points: [
          'Always start marking structure from the Weekly / Daily (W/D). Mark the unmitigated order blocks (OBs).',
          'Mark the current structure on H4 and H1.',
          'H1 acts as our primary timeframe.',
          'Keep following H1 for as long as price does not interact with the higher timeframes (H4, D1, W).',
          'When two timeframes point in opposite directions, give priority to the higher timeframe. It is ideally better to ignore the smaller timeframe.',
        ],
      },
    ],
  },
  {
    id: 'mta-map',
    tag: 'SECTION 2',
    title: 'Which timeframe does what',
    tone: 'sky',
    blocks: [
      {
        heading: 'Higher timeframes: H4, D1, W',
        points: ['Used for the big picture and the key areas (unmitigated OBs). They take priority whenever they disagree with a lower timeframe.'],
      },
      { heading: 'Primary timeframe: H1', points: ['Our working timeframe for structure and entries, as long as price is not at a higher-timeframe area.'] },
      {
        heading: 'Lower timeframes: M30, M15, M5, M3, M1',
        points: ['Written on the board as "Ignore / ideally tradeable". How to trade each smaller timeframe is still to be covered.'],
        note: 'This is introductory, beginner-level material and will be expanded as the course continues.',
      },
      {
        heading: 'Combinations to evaluate (there are many more)',
        points: [
          'H4, D1 and W alone',
          'H1 and H4 in the same direction',
          'H1 and H4 in opposite directions',
          'H1 and H4 the same, D1 opposite',
          'H1, H4 and D1 all opposite',
          'H1, H4 and D1 aligned, but Weekly opposite',
        ],
        note: 'In every case the higher timeframe wins when timeframes conflict (rule 5).',
      },
    ],
  },
  {
    id: 'mta-dw',
    tag: 'SECTION 3',
    title: 'When price reaches a Daily / Weekly area',
    tone: 'amber',
    blocks: [
      {
        intro: 'Once we reach Daily / Weekly areas:',
        numbered: true,
        points: [
          'Stop following H1 if it is against the direction of the D/W.',
          'Wait for the H1 structure to shift in the direction of the D/W.',
        ],
      },
    ],
  },
  {
    id: 'h4-same',
    tag: 'SECTION 4A',
    title: 'H4 timeframe: H1 and H4 in the SAME direction',
    tone: 'violet',
    blocks: [
      {
        points: [
          'If the market comes to an H4 level before testing H1, we can trade at the H4 level.',
          'Wait for the M1, M3 or M5 structure to shift in the direction of H4, or trade a directional 1-2-3 instead.',
        ],
        note: 'When H1 and H4 are aligned, use the smaller timeframes named above (M1, M3, M5).',
      },
    ],
    images: [
      {
        src: `${P}h4-same-direction.webp${V}`,
        alt: 'H4 and H1 in the same direction: bullish example (blue) and bearish example (red)',
        caption: 'Left: bullish case. Right: bearish case. Price reaches the H4 level, then the lower structure (black) shifts in the H4 direction.',
      },
    ],
  },
  {
    id: 'h4-opposite',
    tag: 'SECTION 4B',
    title: 'H4 timeframe: H1 and H4 in OPPOSITE directions',
    tone: 'rose',
    blocks: [
      {
        points: [
          'Look for the trade on the M5 timeframe, once a complete shift has occurred.',
          'Example shown: H4 is bullish while H1 is bearish. Price drops into the H4 bullish area, so the higher timeframe (H4) has priority over H1 here.',
        ],
        note: 'More detail on the other smaller timeframes will be added later.',
      },
    ],
    images: [
      {
        src: `${P}h4-opposite-direction.webp${V}`,
        alt: 'H1 bearish while H4 bullish: price reaches the H4 bullish zone',
        caption: 'H1 bearish (top line) while H4 is bullish (blue zone). Price comes into the H4 bullish zone.',
      },
    ],
  },
  {
    id: 'tf-tradeoffs',
    tag: 'SECTION 5',
    title: 'Higher timeframes vs smaller timeframes',
    tone: 'teal',
    blocks: [
      {
        heading: 'Higher timeframe: benefits',
        points: ['Smooth entries', 'Fewer breakeven trades', 'Less volatility', 'Clean setups'],
      },
      {
        heading: 'Higher timeframe: drawbacks',
        points: ['The stop loss is bigger', 'The RR is not that attractive', 'Smaller lot size', 'Fewer trades'],
        note: 'Plus: mental peace.',
      },
      {
        heading: 'Small timeframes: benefits',
        points: ['Small stop loss', 'Higher RR', 'Bigger lot size', 'More trade setups'],
      },
      {
        heading: 'Small timeframes: drawbacks',
        points: ['Too many breakevens', 'Too much volatility', 'Less accuracy', 'Less mental peace'],
      },
    ],
    images: [
      {
        src: `${P}small-vs-higher-timeframe.webp${V}`,
        alt: 'Entry refined by dropping from a higher timeframe to M1, M3, M5, M15, M30',
        caption: 'Mark the level on the higher timeframe, then drop through M30, M15, M5, M3, M1 to refine the entry.',
      },
    ],
  },
  {
    id: 'directional',
    tag: 'SECTION 6',
    title: 'Directional structure rules',
    tone: 'amber',
    blocks: [
      {
        numbered: true,
        points: [
          'Directional structure can be used to follow the impulse as normal structure.',
          'We still follow all the rules of the SBT models and the timeframes while trading directional structure.',
          'When we see a MsS inside directional structure, we stay biased in the direction of the external structure.',
          'When we see a minor directional structure, we start using it to take entries and forget the previous directional structure.',
          'For the start of directional structure we do not necessarily need a retracement criterion in the direction of the main structure.',
        ],
      },
    ],
  },
];
