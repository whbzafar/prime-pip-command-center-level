const fields = [
  [
    'Science',
    'measurement uncertainty',
    'repeatability across three independent observations',
    'a blinded experiment log',
  ],
  ['Business', 'customer friction', 'completion rate and cost per completed task', 'a funnel simulator'],
  [
    'Trading',
    'market regimes',
    'out-of-sample drawdown and expectancy after costs',
    'a historical replay tool with time-separated training and holdout data, no live orders',
  ],
  ['Education', 'skill transfer', 'delayed recall on unseen examples', 'a quiz with spaced practice'],
  ['Software', 'response time', '95th percentile latency and failures', 'a reproducible performance harness'],
  [
    'Games',
    'player agency',
    'time to first meaningful choice and level completion',
    'an original playable level with telemetry',
  ],
  ['3D design', 'geometry complexity', 'visual fidelity and triangle count', 'a rotatable model comparison'],
  ['Motion', 'story pacing', 'viewer recall and playback smoothness', 'a timed storyboard'],
  [
    'Audio',
    'speech clarity',
    'word recognition under background noise',
    'a listening test with alternating clips',
  ],
  [
    'Engineering',
    'resource efficiency',
    'energy per successful cycle and failure rate',
    'a parameterized simulator',
  ],
];
const methods = [
  ['Inversion', 'Reverse the usual sequence. Start with the outcome and reconstruct the minimum inputs.'],
  ['Feedback', 'Adjust one parameter after each observation, with a hard limit on each change.'],
  ['Compression', 'Remove half the steps and restore only the steps that measurably improve results.'],
  ['Analogy', 'Borrow a mechanism from another field and identify which assumptions fail to transfer.'],
  ['Stress test', 'Reproduce a rare failure, then add a fallback and replay the same case.'],
  ['Personalization', 'Compare a fixed setting against a setting adapted to the last three observations.'],
  ['Modularity', 'Split the hardest step into interchangeable parts and replace one part at a time.'],
  ['Prediction', 'Predict the next bottleneck from past observations and compare with a reactive baseline.'],
  ['Accessibility', 'Replace one visual or manual input with a second interaction mode.'],
  [
    'Trade-offs',
    'Build a low-cost and a high-fidelity variant. Find the point where extra cost stops helping.',
  ],
];
export const profiles = fields.flatMap(([field], f) =>
  methods.map(([method], m) => ({ id: f * 10 + m, field, method })),
);
export function experiment(goal: string, id: number) {
  if (
    !Number.isInteger(id) ||
    !profiles[id] ||
    typeof goal !== 'string' ||
    goal.trim().length < 4 ||
    goal.length > 800
  )
    throw Error('Choose a profile and enter a goal of 4 to 800 characters.');
  const [field, focus, metric, prototype] = fields[Math.floor(id / 10)];
  const [method, approach] = methods[id % 10];
  return {
    field,
    method,
    goal: goal.trim(),
    hypothesis: 'Can we improve ' + focus + ' for “' + goal.trim() + '”? ' + approach,
    steps: [
      'Document the current baseline and choose a success threshold for ' + metric + '.',
      'Build ' + prototype + '. ' + approach,
      'Test both versions on identical inputs. Repeat on unseen cases. Record ' + metric + '.',
      'Reject the idea if the gain disappears on fresh cases or a safety constraint fails. Record what changed.',
    ],
    metric,
    prototype,
  };
}

export function localChallenge(plan: ReturnType<typeof experiment>) {
  const test = plan.field === 'Trading'
    ? 'Freeze the rules before replay. Compare unseen periods in trending and ranging markets, include spreads and slippage, and reject results that rely on future prices.'
    : plan.field === 'Education'
      ? 'Compare two groups with similar prior knowledge. Give both the same time, then test new examples after a delay without hints.'
      : 'Randomize the order of the baseline and prototype. Hold the inputs and testing conditions constant and repeat on unseen examples.';
  return [
    'Local checklist · AI review unavailable. Retry when connected.',
    plan.method + ' test for “' + plan.goal + '”',
    '1. Set a baseline and a minimum improvement for ' + plan.metric + '.',
    '2. ' + test,
    '3. Reject the hypothesis if the improvement disappears on the new cases. Record failures in the notebook.',
  ].join('\n');
}
