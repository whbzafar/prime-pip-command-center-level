import { Trade, AccountSettings, EmotionState, TradeIntention } from '../types';
import { getKarachiDate, getKarachiEpoch } from './time';
import { evaluateFundedAccountRisk, isFundedAccount } from './fundedRiskEngine';

export type ReadinessStatus = 'GREEN' | 'YELLOW' | 'RED';

export interface TradeReadinessScoreBreakdown {
  riskAvailabilityScore: number; // max 20
  disciplineScore: number; // max 20
  psychologyScore: number; // max 20
  tradeLimitScore: number; // max 20
  strategyConfirmationScore: number; // max 20
  totalScore: number; // 0 to 100
  status:
    | 'READY TO TRADE ACCORDING TO YOUR CURRENT PLAN'
    | 'CAUTION - ELEVATED VIGILANCE'
    | 'NOT RECOMMENDED ACCORDING TO YOUR CURRENT RISK RULES';
}

export interface NextTradeReadiness {
  status: ReadinessStatus;
  headline: string;
  reasons: string[];
  recommendation: string;
  tradesToday: number;
  maxDailyTrades: number;
  tradesRemainingToday: number;
  dailyRiskUsed: number;
  dailyRiskLimitDollars: number;
  remainingDailyRiskDollars: number;
  dailyLossDollars: number;
  dailyLossLimitDollars: number;
  consecutiveLosses: number;
  maxConsecutiveLosses: number;
  accountBalance: number;
  currentDrawdownPercent: number;
  currentDrawdownDollars: number;
  dailyRiskUsedPercent: number;
  dailyRiskRemainingPercent: number;
  maxRiskPerTradePercent: number;
  maxRiskPerTradeDollars: number;
  recommendedRiskDollars: number;
  recommendedRiskPercent: number;
  riskStatus: 'WITHIN PLAN' | 'LIMIT REACHED';
  isTradeLimitReached: boolean;
  isDailyLossLimitReached: boolean;
  isConsecutiveLossReached: boolean;
  recentEmotion: EmotionState | null;
  ruleViolationsToday: number;
  isAdaptiveRiskActive: boolean;
  adaptiveRecommendedRiskPercent: number;
  adaptiveRiskGuidance: string;
  lastLoggedTrade?: Trade | null;
  nextTradeProgressionGuidance: string;
  readinessScore: TradeReadinessScoreBreakdown;
}

export function calculateNextTradeReadiness(
  trades: Trade[],
  account: AccountSettings,
  currentEmotion?: EmotionState,
  currentIntention?: TradeIntention
): NextTradeReadiness {
  const pakistanTodayStr = getKarachiDate();
  trades = trades.filter(t => !t.accountId || t.accountId === account.id);
  const funded = isFundedAccount(account) ? evaluateFundedAccountRisk(account, trades) : null;
  const balance = Math.max(0, account.currentBalance ?? account.initialBalance);
  const capital = Math.min(balance, account.currentEquity ?? balance);
  const initialBal = Math.max(1, account.initialBalance);

  // Drawdown calculations
  const currentDrawdownDollars = Math.max(0, initialBal - capital);
  const currentDrawdownPercent = Number(((currentDrawdownDollars / initialBal) * 100).toFixed(2));
  const maxDrawdownLimit = account.maxDrawdownPercent ?? 5.0;

  // Filter trades for today (Pakistan Time)
  const tradesTodayList = trades.filter((t) => t.date === pakistanTodayStr);
  const tradesToday = tradesTodayList.length;
  const maxDailyTrades = account.maxDailyTrades ?? 2;
  const tradesRemainingToday = Math.max(0, maxDailyTrades - tradesToday);

  // Loss and planned exposure are different budgets. A winning trade does not refund risk.
  const dailyLossLimitPct = account.maxDailyLossPercent ?? account.dailyMaxLossPercent ?? 2;
  const dailyLossLimitDollars = funded?.dailyDrawdownLimitDollars ?? initialBal * dailyLossLimitPct / 100;
  const dailyPnl = tradesTodayList.reduce((sum,t) => t.status === 'OPEN' ? sum : sum + (t.profitLoss ?? 0),0);
  const dailyLossDollars = funded ? Math.max(0,dailyLossLimitDollars-funded.remainingDailyDrawdown)
    : Math.max(0, balance-capital-dailyPnl);
  const isDailyLossLimitReached = dailyLossDollars >= dailyLossLimitDollars || !!funded?.isDailyDrawdownBreached;
  const maxDailyRiskPct = account.maxDailyRiskPercent ?? dailyLossLimitPct;
  const dailyRiskLimitDollars = Math.max(0,initialBal * maxDailyRiskPct / 100);
  const dailyRiskUsed = tradesTodayList.reduce((sum,t) => sum + Math.max(0,t.riskAmount ?? initialBal*(t.riskPercent ?? 0)/100),0);
  const remainingDailyRiskDollars = Math.max(0, dailyRiskLimitDollars - dailyRiskUsed);
  const dailyRiskUsedPercent = Number((dailyRiskUsed / initialBal * 100).toFixed(2));
  const dailyRiskRemainingPercent = Number((remainingDailyRiskDollars / initialBal * 100).toFixed(2));
  const maxRiskPerTradePct = Math.max(0, Math.min(account.maxRiskPerTradePercent ?? 1, account.targetRiskPerTradePercent ?? Infinity));
  const maxRiskPerTradeDollars = balance * maxRiskPerTradePct / 100;
  const overallRoom = funded?.remainingOverallDrawdown ?? initialBal * maxDrawdownLimit / 100 - currentDrawdownDollars;

  // Consecutive losses calculation
  const sorted = [...trades].sort(
    (a, b) => getKarachiEpoch(b.date, b.time) - getKarachiEpoch(a.date, a.time)
  );
  let consecutiveLosses = 0;
  for (const t of sorted) {
    if (t.status === 'OPEN') continue;
    if (t.profitLoss < 0) {
      consecutiveLosses++;
    } else {
      break;
    }
  }

  const maxConsecutiveLosses = account.maxConsecutiveLosses || 2;
  const isConsecutiveLossReached = consecutiveLosses >= maxConsecutiveLosses;
  const isTradeLimitReached = tradesToday >= maxDailyTrades;

  // Rule violations today
  const ruleViolationsToday = tradesTodayList.filter(
    (t) => t.ruleViolation === 'MAJOR' || t.ruleViolation === 'MINOR'
  ).length;

  // Most recent trade's emotion or the current session emotion
  const lastTrade = sorted[0];
  const recentEmotion = currentEmotion || lastTrade?.preEmotion || null;

  // Determine readiness status & factual reasons (Items 10, 11)
  const reasons: string[] = [];
  let status: ReadinessStatus = 'GREEN';
  let headline = 'ALLOWED BY YOUR CURRENT TRADING RULES';
  let recommendation =
    'Follow your trading plan, execute your entry checklist, and strictly honor your stop loss.';

  // Check RED conditions (Hard boundaries)
  if (isTradeLimitReached) {
    status = 'RED';
    headline = 'DAILY TRADE LIMIT REACHED';
    reasons.push(
      `You have completed ${tradesToday} of ${maxDailyTrades} maximum allowed trades for today.`
    );
    recommendation = `STOP TRADING: Daily trade limit reached (${tradesToday}/${maxDailyTrades}). Review your trades and preserve capital until tomorrow.`;
  }

  if (isDailyLossLimitReached) {
    status = 'RED';
    headline = 'DAILY LOSS LIMIT REACHED';
    reasons.push(
      `Realized loss today is -$${dailyLossDollars.toLocaleString()} against your maximum threshold of -$${dailyLossLimitDollars.toLocaleString()}.`
    );
    recommendation =
      'NOT RECOMMENDED: Daily loss limit reached. Step away from the screens to protect account equity.';
  }

  if (isConsecutiveLossReached) {
    status = 'RED';
    headline = 'CONSECUTIVE LOSS LIMIT REACHED';
    reasons.push(
      `You have logged ${consecutiveLosses} consecutive losses (your configured limit is ${maxConsecutiveLosses}).`
    );
    recommendation = `STOP TRADING: Circuit breaker triggered after ${consecutiveLosses} consecutive losses. Avoid revenge trading and review setups tomorrow.`;
  }

  if (
    currentIntention === 'REVENGE' ||
    currentIntention === 'FOMO' ||
    currentIntention === 'IMPULSIVE'
  ) {
    status = 'RED';
    headline = 'HIGH-RISK INTENTION DETECTED';
    reasons.push(
      `Trade intention marked as ${currentIntention}. Impulsive or revenge executions violate core discipline.`
    );
    recommendation =
      'HALT EXECUTION: Never enter a trade based on FOMO or revenge. Reset emotionally and wait for a valid, planned setup.';
  }

  // Check YELLOW conditions (Cautions) if not already RED
  if (status !== 'RED') {
    if (tradesRemainingToday === 1 && tradesToday > 0) {
      status = 'YELLOW';
      headline = 'CAUTION - REVIEW YOUR PLAN';
      reasons.push(
        `Trade 1 of ${maxDailyTrades} completed. You have exactly 1 trade execution remaining today.`
      );
      recommendation =
        'Be extremely selective. Only enter an A+ grade setup that strictly complies with all criteria.';
    }

    if (consecutiveLosses === 1 && maxConsecutiveLosses > 1) {
      status = 'YELLOW';
      headline = 'CAUTION - REVIEW YOUR PLAN';
      reasons.push(
        'Previous trade closed at a loss. Ensure this trade is fully planned and not an impulsive reaction.'
      );
      recommendation =
        'Verify that your risk does not exceed 1% and take a pause before pulling the trigger.';
    }

    if (
      recentEmotion &&
      ['FEARFUL', 'ANGRY', 'GREEDY', 'STRESSED', 'TIRED'].includes(recentEmotion)
    ) {
      status = 'YELLOW';
      headline = 'CAUTION - ELEVATED EMOTIONAL STATE';
      reasons.push(`Current psychological check-in is logged as ${recentEmotion}.`);
      recommendation =
        'REDUCE RISK: Psychological state is elevated. Consider trading at 0.5% risk or stepping away.';
    }

    if (ruleViolationsToday > 0) {
      status = 'YELLOW';
      headline = 'CAUTION - RULE VIOLATION LOGGED TODAY';
      reasons.push(`${ruleViolationsToday} rule breach(es) detected in today\'s sessions.`);
      recommendation = 'Re-read your trading rules before placing any new order.';
    }

    if (currentDrawdownPercent >= maxDrawdownLimit * 0.75) {
      status = 'YELLOW';
      headline = 'CAUTION - DRAWDOWN APPROACHING GUARDRAIL';
      reasons.push(
        `Current drawdown is ${currentDrawdownPercent}% (${(
          (currentDrawdownPercent / maxDrawdownLimit) *
          100
        ).toFixed(0)}% of your ${maxDrawdownLimit}% limit).`
      );
      recommendation =
        'DEFENSIVE POSTURE: Approaching maximum allowable drawdown. Reduce trade risk to protect capital.';
    }
  }

  // ---------------------------------------------------------------------------
  // ADAPTIVE RISK GUIDANCE (Item 13)
  // Recommends reducing risk under specific pressure conditions or after a win/loss
  // ---------------------------------------------------------------------------
  let isAdaptiveRiskActive = false;
  let adaptiveRecommendedRiskPercent = maxRiskPerTradePct;
  let adaptiveRiskGuidance = `Risk allocation standard: ${maxRiskPerTradePct}% of account equity.`;

  if (consecutiveLosses >= 2 && status !== 'RED') {
    isAdaptiveRiskActive = true;
    adaptiveRecommendedRiskPercent = Number(Math.min(0.5, maxRiskPerTradePct * 0.5).toFixed(2));
    adaptiveRiskGuidance = `RISK CAUTION: You have experienced ${consecutiveLosses} consecutive losses. Your current rules allow another trade, so scale down to ${adaptiveRecommendedRiskPercent}% on your next trade.`;
  } else if (consecutiveLosses === 1 && status !== 'RED') {
    isAdaptiveRiskActive = true;
    adaptiveRecommendedRiskPercent = Number(Math.min(0.5, maxRiskPerTradePct * 0.6).toFixed(2));
    adaptiveRiskGuidance = `POST-LOSS ADJUSTMENT: Since your last trade (${lastTrade?.instrument || 'previous setup'}) closed in a loss (-$${Math.abs(lastTrade?.profitLoss || 0).toLocaleString()}), take your next trade at ${adaptiveRecommendedRiskPercent}% risk to protect your equity buffer.`;
  } else if (currentDrawdownPercent >= maxDrawdownLimit * 0.75 && status !== 'RED') {
    isAdaptiveRiskActive = true;
    adaptiveRecommendedRiskPercent = Number(Math.min(0.5, maxRiskPerTradePct * 0.5).toFixed(2));
    adaptiveRiskGuidance = `DRAWDOWN CAUTION: Drawdown is at ${currentDrawdownPercent}%. Reduce risk to ${adaptiveRecommendedRiskPercent}% to protect account equity.`;
  } else if (ruleViolationsToday >= 1 && status !== 'RED') {
    isAdaptiveRiskActive = true;
    adaptiveRecommendedRiskPercent = Number(Math.min(0.5, maxRiskPerTradePct * 0.75).toFixed(2));
    adaptiveRiskGuidance = `DISCIPLINE CAUTION: Rule breach logged today. Consider sizing down to ${adaptiveRecommendedRiskPercent}% until execution discipline stabilizes.`;
  } else if (lastTrade && lastTrade.status !== 'OPEN' && lastTrade.profitLoss > 0 && status !== 'RED') {
    adaptiveRiskGuidance = `POST-WIN GUIDANCE: You secured +$${Math.round(lastTrade.profitLoss).toLocaleString()} on ${lastTrade.instrument} (${lastTrade.direction}). Lock in your gains and take your next trade at ${adaptiveRecommendedRiskPercent}% risk ($${Math.round((balance * adaptiveRecommendedRiskPercent) / 100).toLocaleString()}) — do not oversize.`;
  }

  // Base recommended risk dollars
  let recommendedRiskDollars = (balance * adaptiveRecommendedRiskPercent) / 100;
  let recommendedRiskPercent = adaptiveRecommendedRiskPercent;

  if (status === 'RED') {
    recommendedRiskDollars = 0;
    recommendedRiskPercent = 0;
  } else {
    recommendedRiskDollars = Math.min(recommendedRiskDollars, remainingDailyRiskDollars);
    recommendedRiskPercent = Number(((recommendedRiskDollars / Math.max(1,balance)) * 100).toFixed(2));
  }

  // If account is a Funded Account, synchronize with the Funded Account Risk Engine
  if (funded && status !== 'RED') {
    const fundedEval = funded;
    if (fundedEval.verdict === 'STOP_TRADING' || fundedEval.verdict === 'TARGET_PASSED') {
      status = 'RED';
      headline = fundedEval.verdictBadge;
      recommendation = fundedEval.shouldTakeTradeQuestionAnswer;
      recommendedRiskDollars = 0;
      recommendedRiskPercent = 0;
      if (fundedEval.reasons.length > 0) {
        reasons.unshift(...fundedEval.reasons);
      }
    } else if (fundedEval.verdict === 'REDUCE_RISK') {
      if (status === 'GREEN') status = 'YELLOW';
      headline = fundedEval.verdictBadge;
      recommendation = fundedEval.shouldTakeTradeQuestionAnswer;
      recommendedRiskDollars = Math.min(recommendedRiskDollars, fundedEval.recommendedRiskDollars);
      recommendedRiskPercent = Number(((recommendedRiskDollars / Math.max(1,balance)) * 100).toFixed(2));
      isAdaptiveRiskActive = true;
      adaptiveRecommendedRiskPercent = recommendedRiskPercent;
      adaptiveRiskGuidance = fundedEval.nextTradeRiskQuestionAnswer;
      if (fundedEval.reasons.length > 0) {
        reasons.unshift(...fundedEval.reasons);
      }
    } else {
      recommendedRiskDollars = Math.min(recommendedRiskDollars, fundedEval.recommendedRiskDollars);
      recommendedRiskPercent = Number(((recommendedRiskDollars / Math.max(1,balance)) * 100).toFixed(2));
      adaptiveRiskGuidance = fundedEval.nextTradeRiskQuestionAnswer;
    }
  }

  const available = Math.min(recommendedRiskDollars, maxRiskPerTradeDollars, dailyLossLimitDollars - dailyLossDollars, overallRoom, remainingDailyRiskDollars);
  recommendedRiskDollars = status === 'RED' || !Number.isFinite(available) ? 0 : Math.max(0,Math.floor(available*100+1e-8)/100);
  recommendedRiskPercent = balance ? Number((recommendedRiskDollars*100/balance).toFixed(3)) : 0;
  if (recommendedRiskDollars === 0 || capital <= 0 || (funded && ((account.phaseStartedOn && account.phaseStartedOn > pakistanTodayStr) || (account.phaseDeadline && account.phaseDeadline < pakistanTodayStr)))) {
    if (status !== 'RED') {
      headline = capital <= 0 || overallRoom <= 0 ? 'ACCOUNT LOSS LIMIT REACHED' :
        remainingDailyRiskDollars <= 0 ? 'DAILY RISK BUDGET USED' :
        funded && account.phaseStartedOn && account.phaseStartedOn > pakistanTodayStr ? 'PHASE HAS NOT STARTED' :
        funded && account.phaseDeadline && account.phaseDeadline < pakistanTodayStr ? 'PHASE DEADLINE PASSED' : 'NO RISK AVAILABLE';
      recommendation = 'Pause and review this account’s limits before opening another position.';
      reasons.unshift(headline);
    }
    status = 'RED';
    recommendedRiskDollars = recommendedRiskPercent = 0;
  }
  adaptiveRecommendedRiskPercent = recommendedRiskPercent;
  adaptiveRiskGuidance = status === 'RED' ? recommendation : 'Remaining limits cap this setup at ' + recommendedRiskDollars.toFixed(2) + ' ' + account.currency + '.';
  const nextTradeProgressionGuidance =
    status === 'RED'
      ? `HALT NEXT TRADE (0.00% RISK): ${recommendation}`
      : lastTrade && lastTrade.status !== 'OPEN' && lastTrade.profitLoss < 0
      ? `Since you incurred a loss of -$${Math.abs(Math.round(lastTrade.profitLoss)).toLocaleString()} (${lastTrade.riskPercent || 1}% risk, ${lastTrade.lotSize} Lots) on ${lastTrade.instrument} ${lastTrade.direction}, take your NEXT trade at ${recommendedRiskPercent}% ($${Math.round(recommendedRiskDollars).toLocaleString()} max risk) to protect capital and recover methodically.`
      : lastTrade && lastTrade.status !== 'OPEN' && lastTrade.profitLoss > 0
      ? `Since you secured a win of +$${Math.round(lastTrade.profitLoss).toLocaleString()} (+${lastTrade.rMultiple}R, ${lastTrade.lotSize} Lots) on ${lastTrade.instrument} ${lastTrade.direction}, protect your realized profit cushion and take your NEXT trade at ${recommendedRiskPercent}% ($${Math.round(recommendedRiskDollars).toLocaleString()} risk).`
      : lastTrade && lastTrade.status === 'OPEN'
      ? `Active Open Position: ${lastTrade.instrument} ${lastTrade.direction} (${lastTrade.lotSize} Lots • Risk ${lastTrade.riskPercent || 1}% / -$${Math.round(lastTrade.riskAmount || 0).toLocaleString()}). For any additional setup, keep risk within ${recommendedRiskPercent}% ($${Math.round(recommendedRiskDollars).toLocaleString()}).`
      : `Based on your General Account Settings ($${Math.round(balance).toLocaleString()} balance, ${maxRiskPerTradePct}% max risk rule), take your NEXT trade at ${recommendedRiskPercent}% ($${Math.round(recommendedRiskDollars).toLocaleString()} max risk).`;

  const riskStatus =
    status === 'RED' || remainingDailyRiskDollars <= 0 ? 'LIMIT REACHED' : 'WITHIN PLAN';

  // ---------------------------------------------------------------------------
  // TRADE READINESS SCORE (Item 14) (0 - 100)
  // 5 Components: Risk Availability, Discipline, Psychology, Trade Limit, Strategy Confirmation
  // ---------------------------------------------------------------------------
  // 1. Risk Availability (0 to 20)
  let riskAvailabilityScore = 20;
  if (remainingDailyRiskDollars <= 0 || status === 'RED') {
    riskAvailabilityScore = 0;
  } else if (remainingDailyRiskDollars < maxRiskPerTradeDollars) {
    riskAvailabilityScore = 10;
  } else if (isAdaptiveRiskActive) {
    riskAvailabilityScore = 15;
  }

  // 2. Trade Limit (0 to 20)
  let tradeLimitScore = 20;
  if (tradesToday >= maxDailyTrades) {
    tradeLimitScore = 0;
  } else if (tradesRemainingToday === 1) {
    tradeLimitScore = 14;
  }

  // 3. Discipline / Rules (0 to 20)
  let disciplineScore = 20;
  if (ruleViolationsToday >= 2) {
    disciplineScore = 4;
  } else if (ruleViolationsToday === 1) {
    disciplineScore = 10;
  } else if (lastTrade && lastTrade.ruleViolation && lastTrade.ruleViolation !== 'NONE') {
    disciplineScore = 14;
  }

  // 4. Psychology (0 to 20)
  let psychologyScore = 15;
  if (recentEmotion === 'CALM' || recentEmotion === 'CONFIDENT') {
    psychologyScore = 20;
  } else if (recentEmotion === 'NEUTRAL' || !recentEmotion) {
    psychologyScore = 16;
  } else if (['FEARFUL', 'GREEDY', 'STRESSED'].includes(recentEmotion)) {
    psychologyScore = 8;
  } else if (['ANGRY', 'TIRED', 'IMPULSIVE'].includes(recentEmotion)) {
    psychologyScore = 4;
  }

  // 5. Strategy Confirmation (0 to 20)
  let strategyConfirmationScore = 18;
  if (currentIntention === 'PLANNED') {
    strategyConfirmationScore = 20;
  } else if (currentIntention === 'REVENGE' || currentIntention === 'FOMO' || currentIntention === 'IMPULSIVE') {
    strategyConfirmationScore = 0;
  }

  const totalScore = Math.min(
    100,
    riskAvailabilityScore + tradeLimitScore + disciplineScore + psychologyScore + strategyConfirmationScore
  );

  let readinessScoreStatus:
    | 'READY TO TRADE ACCORDING TO YOUR CURRENT PLAN'
    | 'CAUTION - ELEVATED VIGILANCE'
    | 'NOT RECOMMENDED ACCORDING TO YOUR CURRENT RISK RULES' =
    'READY TO TRADE ACCORDING TO YOUR CURRENT PLAN';

  if (status === 'RED' || totalScore < 60) {
    readinessScoreStatus = 'NOT RECOMMENDED ACCORDING TO YOUR CURRENT RISK RULES';
  } else if (status === 'YELLOW' || totalScore < 80) {
    readinessScoreStatus = 'CAUTION - ELEVATED VIGILANCE';
  }

  const readinessScore: TradeReadinessScoreBreakdown = {
    riskAvailabilityScore,
    disciplineScore,
    psychologyScore,
    tradeLimitScore,
    strategyConfirmationScore,
    totalScore,
    status: readinessScoreStatus,
  };

  return {
    status,
    headline,
    reasons:
      reasons.length > 0
        ? reasons
        : ['All discipline, risk, and session parameters are within optimal limits.'],
    recommendation,
    tradesToday,
    maxDailyTrades,
    tradesRemainingToday,
    dailyRiskUsed,
    dailyRiskLimitDollars,
    remainingDailyRiskDollars,
    dailyLossDollars,
    dailyLossLimitDollars,
    consecutiveLosses,
    maxConsecutiveLosses,
    accountBalance: balance,
    currentDrawdownPercent,
    currentDrawdownDollars,
    dailyRiskUsedPercent,
    dailyRiskRemainingPercent,
    maxRiskPerTradePercent: maxRiskPerTradePct,
    maxRiskPerTradeDollars,
    recommendedRiskDollars: Number(recommendedRiskDollars.toFixed(2)),
    recommendedRiskPercent,
    riskStatus,
    isTradeLimitReached,
    isDailyLossLimitReached,
    isConsecutiveLossReached,
    recentEmotion,
    ruleViolationsToday,
    isAdaptiveRiskActive,
    adaptiveRecommendedRiskPercent,
    adaptiveRiskGuidance,
    lastLoggedTrade: lastTrade || null,
    nextTradeProgressionGuidance,
    readinessScore,
  };
}

// Calculate Trade Quality Score (0 to 100) strictly from input parameters
export function calculateTradeQualityScore(params: {
  htfAlignment: boolean | string;
  entryModel: string;
  riskRewardRatio: number;
  riskPercent: number;
  maxAllowedRiskPercent: number;
  preEmotion: EmotionState;
  followedPlan?: boolean;
}): {
  htfAlignmentScore: number;
  entryModelScore: number;
  riskRewardScore: number;
  riskComplianceScore: number;
  psychologyScore: number;
  totalQuality: number;
} {
  // 1. HTF Alignment (0 to 20)
  const isHtfAligned =
    typeof params.htfAlignment === 'boolean'
      ? params.htfAlignment
      : ['ALIGNED', 'BULLISH', 'BEARISH', 'TRENDING', 'STRONG'].includes(
          String(params.htfAlignment).toUpperCase()
        );
  const htfAlignmentScore = isHtfAligned ? 20 : 5;

  // 2. Entry Model (0 to 20)
  const entryModelScore = params.entryModel && params.entryModel !== 'None' ? 20 : 5;

  // 3. Risk-to-Reward (0 to 20)
  let riskRewardScore = 5;
  if (params.riskRewardRatio >= 3.0) {
    riskRewardScore = 20;
  } else if (params.riskRewardRatio >= 2.0) {
    riskRewardScore = 17;
  } else if (params.riskRewardRatio >= 1.5) {
    riskRewardScore = 14;
  } else if (params.riskRewardRatio >= 1.0) {
    riskRewardScore = 10;
  }

  // 4. Risk Limit Compliance (0 to 20)
  let riskComplianceScore = 20;
  if (params.riskPercent > params.maxAllowedRiskPercent * 1.5) {
    riskComplianceScore = 0;
  } else if (params.riskPercent > params.maxAllowedRiskPercent) {
    riskComplianceScore = 8;
  } else if (params.riskPercent <= params.maxAllowedRiskPercent) {
    riskComplianceScore = 20;
  }

  // 5. Psychology Score (0 to 20)
  let psychologyScore = 15;
  if (['CALM', 'CONFIDENT'].includes(params.preEmotion)) {
    psychologyScore = 20;
  } else if (params.preEmotion === 'NEUTRAL') {
    psychologyScore = 16;
  } else if (['FEARFUL', 'GREEDY', 'STRESSED'].includes(params.preEmotion)) {
    psychologyScore = 8;
  } else if (['ANGRY', 'TIRED'].includes(params.preEmotion)) {
    psychologyScore = 4;
  }

  const totalQuality = Math.min(
    100,
    htfAlignmentScore + entryModelScore + riskRewardScore + riskComplianceScore + psychologyScore
  );

  return {
    htfAlignmentScore,
    entryModelScore,
    riskRewardScore,
    riskComplianceScore,
    psychologyScore,
    totalQuality,
  };
}
