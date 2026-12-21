import type { TfSection } from './sbtTimeframe';

/** Risk Management / Trade Management notes, transcribed from the course board. */
export const SBT_RISK_SECTIONS: TfSection[] = [
  {
    id: 'trade-management',
    tag: 'SECTION 1',
    title: 'Trade Management: the 6 parts',
    tone: 'teal',
    blocks: [
      {
        numbered: true,
        points: ['SL placement', 'Lot size', 'Risk to reward ratio', 'Breakeven', 'Partial closing', 'Trade style'],
        note: 'The sections below cover SL placement, risk and reward, breakeven and partial closing. Lot size and trade style will be added as they are taught.',
      },
    ],
  },
  {
    id: 'sl-placement',
    tag: 'SECTION 2',
    title: 'SL placement',
    tone: 'rose',
    blocks: [
      {
        points: [
          'Place the stop loss above or below the nearest PD array (mitigated or unmitigated).',
          'If there is no PD array present, we can switch one degree lower.',
        ],
      },
      { heading: 'Number of pips of stop loss', note: 'The board leaves this blank ("No of pips Stop loss ="). To be filled in later.' },
    ],
  },
  {
    id: 'risk-rules',
    tag: 'SECTION 3',
    title: 'Risk rules (non-negotiable)',
    tone: 'amber',
    blocks: [
      { heading: 'Maximum allowed risk per trade: 0.5% - 2%', note: 'Non negotiable.' },
      { heading: 'Risk to reward ratio: 1 : 2', note: 'Non negotiable.' },
    ],
  },
  {
    id: 'expectations',
    tag: 'SECTION 4',
    title: 'Expectations',
    tone: 'sky',
    blocks: [
      { heading: 'Win rate: 50% - 60%' },
      { heading: 'Trade frequency: 1 - 2 trades a day' },
    ],
  },
  {
    id: 'be-partial',
    tag: 'SECTION 5',
    title: 'Breakeven and partial closing',
    tone: 'violet',
    blocks: [
      { heading: 'Breakeven', points: ['Move the trade to breakeven when an obstacle (a hurdle) appears. That is the point at which you set the trade to breakeven.'] },
      {
        heading: 'Partial closing',
        points: [
          'Take a partial close when an obstacle appears.',
          'Close the position entirely once your target is hit.',
        ],
      },
      {
        heading: 'At 1 : 2 risk to reward',
        points: ['If you are achieving a 1 : 2 risk to reward ratio, book the entire profit.'],
      },
    ],
  },
];
