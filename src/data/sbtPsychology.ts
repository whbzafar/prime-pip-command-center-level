import type { TfSection } from './sbtTimeframe';

/** Pro-Level Psychology notes. Written up from the course board; the original board images are shown below the notes. */
const P = '/SBT/psychology/';
const V = '?v=20261221a';

export const SBT_PSYCHOLOGY_BOARDS: { src: string; caption: string }[] = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
  src: `${P}board-${n}.webp${V}`,
  caption: `Original board ${n} of 7`,
}));

export const SBT_PSYCHOLOGY_SECTIONS: TfSection[] = [
  {
    id: 'big-picture',
    tag: 'SECTION 1',
    title: 'The big picture: what matters in your journey',
    tone: 'teal',
    blocks: [
      {
        heading: 'How much each part contributes',
        points: ['Strategy: 20%', 'Risk management: 30% - 40%', 'Trading psychology: 40% - 50%'],
      },
      { heading: 'The market does not defeat the trader. The trader defeats themselves.' },
      {
        heading: 'What is trading psychology?',
        intro: 'The mental and emotional framework that governs how a trader thinks, feels, reacts and behaves in the market.',
        note: 'We understand it by dividing it into four parts: (1) the nature of the market, (2) the emotional cycle, (3) the core emotions that destroy a trader, (4) cognitive biases and mental traps.',
      },
    ],
  },
  {
    id: 'announcement',
    tag: 'SECTION 2',
    title: 'Big announcement: risk, reward and win rate',
    tone: 'rose',
    blocks: [
      {
        points: [
          'Risk to reward: 1 : 2.',
          'Risk 0.5% - 1% per trade.',
          'Do not focus on win rate. SMC can give a very good win rate of about 60%.',
          'On average, hedge funds trade with a win rate of roughly 30% - 50% (average about 50%).',
        ],
      },
    ],
  },
  {
    id: 'nature',
    tag: 'PART 1',
    title: 'The nature of the financial market',
    tone: 'sky',
    blocks: [
      {
        heading: 'The market is uncertain',
        points: [
          'This is true for every market: crypto, forex, stocks, indices.',
          'Nobody knows what the next candle or the next move will be.',
        ],
      },
      {
        heading: 'Build a probabilistic mindset',
        points: ['Base it on technical analysis and fundamental analysis, and think in probabilities, not certainties.'],
      },
      {
        heading: 'Emotional triggering (examples)',
        points: [
          'I get scared before taking a trade.',
          'You start getting profit, then fear that it might reverse, so you quickly want to cut.',
          'My breakeven may not be reached.',
          'Do not let my SL get hit here.',
        ],
      },
      {
        heading: 'Why this happens: it is natural',
        intro: 'Brain, then a part of the brain, then a hormone is released, then you feel the effect:',
        points: ['Happy', 'Sadness', 'Fear', 'Greedy', 'Rich', 'Poor'],
      },
      {
        heading: 'The phases of a trade (the learning loop)',
        numbered: true,
        points: [
          'You make a mistake.',
          'Watch the video again and make notes.',
          'Another mistake: watch the video again and make notes again.',
          'Eventually: no mistake.',
          'But again a loss. Accept the loss.',
        ],
        note: 'The market is uncertain, and that is natural. More times than not the TP is hit, but sometimes it is not, and that is normal.',
      },
      {
        heading: 'Reality',
        points: ['Do not chase excitement. Trading is boring. If you feel excitement, you are doing something wrong.'],
      },
    ],
  },
  {
    id: 'cycle',
    tag: 'PART 2',
    title: 'The emotional cycle',
    tone: 'violet',
    blocks: [
      {
        heading: 'The 9 stages, in order',
        numbered: true,
        points: [
          'Excitement: for example, the first time you learn a strategy and everything works in the market.',
          'Optimism: "Finally, if I get my hands on something, I will make a profit." A positive mindset, profit becomes more and more.',
          'Overconfidence: when profit comes we think the market is not doing well now, and "I will make up all the losses I made in a year within a month." We take a big lot to recover quickly.',
          'Euphoria: a high level of overconfidence. You are out of control, trading bigger and bigger lots, but you do not know that one mistake can finish your whole career. Like driving a car so fast that it goes out of control, with no idea what happens next.',
          'Anxiety: you have suffered so much that you have become anxious or depressed.',
          'Fear: because of the same anxiety and loss, you start to feel afraid. You see a good trade, but you are afraid and do not press the button.',
          'Panic: you start placing wrong trades, forget the entire method, and are so afraid that you place every trade wrong.',
          'Revenge: in trying to recover the reversal loss, you start taking even more wrong trades.',
          'Burnout: account wash (the account is wiped out).',
        ],
      },
    ],
  },
  {
    id: 'core',
    tag: 'PART 3',
    title: 'Core emotions that destroy a trader',
    tone: 'amber',
    blocks: [
      {
        heading: '1. Fear',
        intro: 'Fear is responsible for the release of the stress hormones adrenaline and cortisol.',
        points: [
          'Fear of losing: "I won\'t lose anywhere."',
          'FOMO (fear of missing out): "I won\'t stay anywhere, I won\'t leave the market."',
          'Fear of being wrong: you are afraid of being wrong, lest I be wrong.',
        ],
      },
      {
        heading: 'Fear: results and effects',
        numbered: true,
        points: [
          'Early exit: because of all these fears, you exit before the TP is hit.',
          'Skipping good trades: you do not take good trades, lest you lose.',
          'Hesitation: before taking a trade there is a hesitation about whether to take it or not. A fear has arisen and you cannot decide what to do.',
        ],
      },
      {
        heading: 'Fear: how to fix it',
        points: ['Predefined risk.', 'Accept the nature of the market.', 'Accept the loss before you enter the trade.'],
        note: 'Big announcement: you should take enough risk that your heart is at peace, so that even if you lose, you have no problem.',
      },
      {
        heading: '2. Greed',
        points: ['Big lot size', 'Removing the SL', 'Never booking partial profit', 'Overnight success (expecting it)'],
      },
      {
        heading: 'Greed: how to fix it',
        points: ['Fix the RR.', 'Partial closing.', 'Risk management discipline.', 'Breakeven.'],
      },
      {
        heading: '3. Hope',
        points: [
          'A professional trader acts; an amateur trader hopes.',
          'Hope is not a strategy. It is a pathway toward loss.',
        ],
      },
    ],
  },
  {
    id: 'biases',
    tag: 'PART 4',
    title: 'Cognitive biases and mental traps',
    tone: 'rose',
    blocks: [
      {
        heading: 'A. Confirmation bias',
        points: [
          'You have already made up your mind to buy or sell, and then you look for a reason that confirms it, hoping to find confirmation even though reality is different. You are not thinking neutrally.',
          'Loss trap: when a trade gets stuck, you keep looking at it to console yourself that the market may have taken it from here, when the market has to go in its own direction.',
        ],
        note: 'Fix: before taking a trade, think about whether you have already made up your mind.',
      },
      {
        heading: 'B. Loss aversion bias',
        points: [
          'It is in human nature that a person cannot bear loss: he feels much more sorrow when he loses than happiness when he gains.',
          'Effect: letting losers run (you do not cut the loss because it has become too great), and cutting winners early.',
        ],
        note: 'Fix: rule-based exit.',
      },
      {
        heading: 'C. Recency bias',
        points: ['After every trade ends (an SL or a TP), you start deciding the next trade from it: "it looked like that, so I should not take it now." The market does not know your last trade. You have to follow the rules, not decide each next trade from the last.'],
        note: 'Fix: treat each trade independently.',
      },
      {
        heading: 'D. Overconfidence bias',
        points: ['The whole week was a massive profit, and then just one day wiped out the whole week.'],
        note: 'Fix: fix the risk per trade.',
      },
      {
        heading: 'E. Sunk cost fallacy (time, money, effort invested)',
        points: ['You were waiting a long time to take the trade, but the trade changed direction. You know the direction has changed, yet you still buy.'],
        note: 'Fix: judge the trade only on what the market is doing currently.',
      },
      {
        heading: 'F. Outcome bias',
        points: ['Judging a trade by its outcome. Many traders make the mistake of adding a bad trade to their rules and regulations because it turned into a profit.'],
      },
      { heading: 'G. Availability bias', points: ['Use data, not memory.'] },
      {
        heading: 'H. Herd mentality',
        points: ['You have joined groups of different people, some saying buy and some saying sell, so you cannot make an individual decision.'],
      },
      { heading: 'I. Illusion of control', points: ['Taking a wrong trade and then praying for it to come back.'] },
    ],
  },
  {
    id: 'mindset',
    tag: 'SECTION 7',
    title: 'The mindset of a good professional trader',
    tone: 'teal',
    blocks: [
      {
        heading: '1. Think in probability',
        points: ['Fix the risk percentage.', 'Fix the RR ratio.', 'Win rate: 60% minimum (as written on the board).'],
      },
      {
        heading: '2. Detachment of mindset',
        intro: 'There are two ways to think:',
        points: ['How much will I make?', 'Did I follow the rules perfectly? (This is the right question.)'],
      },
      { heading: '3. Process over outcome', points: ['Rule following', 'Risk control', 'Discipline'] },
      {
        heading: 'Trade plan',
        points: ['Pair', 'SBT rules', 'RR', 'Risk', 'Daily trades: 1 to 3'],
      },
      {
        heading: 'Journal',
        intro: 'Record for every trade:',
        points: ['Date', 'Pair', 'Reason', 'Before (chart)', 'After (chart)', 'Result', 'Comment / mistake'],
      },
      { heading: 'The market rewards discipline, patience and emotional control. It does not reward intelligence.' },
    ],
  },
  {
    id: 'final',
    tag: 'SECTION 8',
    title: 'Most important announcement, and the next plan',
    tone: 'amber',
    blocks: [
      {
        heading: 'Most important announcement ever',
        points: [
          'Risk 0.5% - 1% per trade.',
          'Risk to reward ratio 1 : 2.',
          'Win rate does not matter.',
          'SLs are a part of the game. They are normal.',
          'It will take time. There is no overnight success.',
        ],
      },
      {
        heading: 'Method and journal',
        points: [
          'The method should be written down.',
          'A journal is mandatory.',
          'Each week, look at your journal and compare your trades with your written method.',
        ],
      },
      {
        heading: 'Next plan',
        numbered: true,
        points: [
          'Watch all the recorded lectures.',
          'Print out all the method rules and keep them on your desk.',
          'Make a trade journal.',
          'Open a demo account with 1000 USD and take 100 trades while keeping the journal.',
        ],
      },
    ],
  },
];
