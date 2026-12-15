/**
 * ACCOUNT COMMAND CENTER — the top of the main dashboard.
 *
 * Adapts to the account chosen at setup:
 *  - Funded / prop evaluation: phase, profit target progress, daily + overall drawdown buffers,
 *    minimum trading days, and the exact risk for the NEXT trade so the evaluation is passed
 *    without breaking a rule.
 *  - Demo: practice under prop-firm style rules, with the same per-trade risk coaching.
 *  - Personal: capital-preservation view with per-trade risk guidance.
 */
import React, { useState } from 'react';
import type { AccountSettings, Trade, UserAccount } from '../../types';
import { evaluateFundedAccountRisk, isFundedAccount } from '../../utils/fundedRiskEngine';
import { formatCurrency } from '../../utils/currencyFormatter';

import {PlanFields,objectiveError,type Objectives} from './PlanFields';
import type {NextTradeReadiness} from '../../utils/readinessEngine';
import {getKarachiDate} from '../../utils/time';

interface Props {
  readiness: NextTradeReadiness;
  onUpdateAccount?: (a:AccountSettings)=>void;
  account: AccountSettings | null;
  trades: Trade[];
  currentUser?: UserAccount | null;
  onOpenNewTrade: () => void;
  onOpenAccountModal?: () => void;
  onNavigateToTab: (tab: string) => void;
}

type Kind = 'FUNDED' | 'DEMO' | 'PERSONAL';
const kindOf = (a: AccountSettings): Kind => {
  if (a.accountCategory==='FUNDED') return 'FUNDED';
  if (isFundedAccount(a)) return 'FUNDED';
  const t = `${a.accountType || ''} ${a.accountCategory || ''} ${a.accountKind || ''}`.toUpperCase();
  if (a.isDemo || t.includes('DEMO')) return 'DEMO';
  return 'PERSONAL';
};
const clamp = (v: number) => Math.max(0, Math.min(100, v));

const Bar: React.FC<{ value: number; tone: 'cyan' | 'emerald' | 'amber' | 'rose' }> = ({ value, tone }) => {
  const g = { cyan: 'from-cyan-400 to-blue-500', emerald: 'from-emerald-400 to-teal-500', amber: 'from-amber-400 to-orange-500', rose: 'from-rose-500 to-red-500' }[tone];
  return <div className="h-2 rounded-full bg-slate-800/80 overflow-hidden"><div className={`h-full rounded-full bg-gradient-to-r ${g} transition-all duration-700`} style={{ width: `${clamp(value)}%` }} /></div>;
};

const Stat: React.FC<{ label: string; value: string; tone?: string }> = ({ label, value, tone = 'text-slate-50' }) => (
  <div className="min-w-0">
    <div className="text-[9.5px] uppercase tracking-[0.16em] text-slate-500">{label}</div>
    <div className={`text-[16px] sm:text-[18px] font-bold font-mono-code truncate ${tone}`}>{value}</div>
  </div>
);


export function AccountCommandCenter({account,trades,readiness:r,onOpenAccountModal,onOpenNewTrade,onNavigateToTab,onUpdateAccount}:Props) {
  const [draft,setDraft]=useState<Objectives|null>(null);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  if(!account) return <button onClick={onOpenAccountModal}>Set up account</button>;
  const kind=kindOf(account);
  const money=(v:number)=>formatCurrency(v,account.currency);
  const own=trades.filter(t=>t.accountId?t.accountId===account.id:account.id==='acc-default');
  const f=kind==='FUNDED'?evaluateFundedAccountRisk(account,own):null;
  const today=getKarachiDate();
  const closed=own.filter(t=>t.status!=='OPEN' && t.date<=today && (!f ||
    ((!account.phaseStartedOn||t.date>=account.phaseStartedOn)&&(!account.phaseDeadline||t.date<=account.phaseDeadline))));
  const count=closed.length;
  const days=new Set(closed.map(t=>t.date)).size;
  const required=f?account.minimumPhaseTrades??0:account.practiceTrades??20;
  const minDays=f?.config.minimumTradingDays??0;
  const target=f?(f.activeProfitTargetDollars?f.passingBalanceTarget:undefined):account.targetBalance;
  const gap=target==null?0:Math.max(0,target-r.accountBalance);
  const demo=kind==='DEMO';
  const breached=!!f && (f.isDailyDrawdownBreached||f.isOverallDrawdownBreached);
  const expired=!!f && !!account.phaseDeadline && today>account.phaseDeadline;
  const lossLeft=Math.max(0,r.dailyLossLimitDollars-r.dailyLossDollars);
  const overall=f?.remainingOverallDrawdown??account.initialBalance*(account.maxDrawdownPercent??5)/100-r.currentDrawdownDollars;
  const dailyLeft=Math.min(lossLeft,r.remainingDailyRiskDollars);
  const stopped=r.status==='RED';
  const caution=stopped||r.status==='YELLOW'||dailyLeft<=r.maxRiskPerTradeDollars||r.tradesRemainingToday<=1;
  const goal=demo?count+' / '+required+' closed trades':f&&!f.activeProfitTargetDollars?'Protect equity':target?money(target):'Set a target';
  const progress=demo?100*count/Math.max(1,required):f?f.profitProgressPercent:
    target && target>account.initialBalance?100*(r.accountBalance-account.initialBalance)/(target-account.initialBalance):0;
  const outcome=breached?'Drawdown limit breached. Pause and check the firm’s account status.':
    expired?'Deadline passed. Verify the evaluation outcome with the firm.':
    f?.isTargetPassed?count<required||days<minDays?'Profit target reached. Activity requirements remain.':'Target and activity minima met. Confirm all remaining rules with the firm.':
    demo?count>=required?'Practice goal met. Review your rule violations and drawdown.':'Journal each practice setup and review whether you followed your rules.':
    f&&!f.activeProfitTargetDollars?'Monitor the loss floor and holding rules.':
    target?gap?money(gap)+' remaining. Stay within your limits even when behind schedule.':'Balance goal reached. Review your plan before increasing exposure.':'Set a target above your starting balance to track progress.';
  return <section className="rounded-2xl border border-slate-700 bg-slate-900/90 p-4 sm:p-5 space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold tracking-widest text-cyan-300">{kind} · {f?.phaseLabel||account.broker}</p>
      <h2 className="text-xl font-semibold text-white">{account.accountName}</h2></div>
      <div className="flex gap-3 text-xs text-cyan-200">
        <button onClick={onOpenAccountModal}>Switch account</button>
        {onUpdateAccount&&<button onClick={()=>{setError('');setDraft(draft?null:{targetBalance:account.targetBalance,practiceTrades:account.practiceTrades,evaluationFee:account.evaluationFee,minimumPhaseTrades:account.minimumPhaseTrades,phaseStartedOn:account.phaseStartedOn,phaseDeadline:account.phaseDeadline})}}>{draft?'Cancel':'Edit goal'}</button>}
      </div>
    </header>
    {draft&&<form className="space-y-3" onSubmit={async e=>{
      e.preventDefault();
      const issue=objectiveError(kind,draft,account.initialBalance);
      if(issue)return setError(issue);
      setSaving(true);
      try {await onUpdateAccount?.({...account,...draft,updatedAt:new Date().toISOString()});setDraft(null)}
      catch{setError('Could not save. Please retry.')}finally{setSaving(false)}
    }}><PlanFields kind={kind} value={draft} change={setDraft}/>{error&&<p role="alert" className="text-rose-300">{error}</p>}
    <button disabled={saving} className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950">Save goal</button></form>}
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Current balance" value={money(r.accountBalance)}/>
      <Stat label={demo?'Practice objective':'Target balance'} value={goal} tone="text-cyan-300"/>
      <Stat label="Daily loss room" value={money(lossLeft)}/>
      <Stat label="Overall loss room" value={money(Math.max(0,overall))}/>
    </div>
    {(demo||target!=null)&&<Bar value={progress} tone={breached?'rose':'cyan'}/>}
    <p className="text-sm text-slate-200">{outcome}</p>
    {f&&<div className="grid gap-2 rounded-xl bg-slate-950/70 p-3 text-xs text-slate-300 sm:grid-cols-2">
      <span>{f.firmName} · {f.drawdownTypeLabel}</span>
      <span>Evaluation fee · {account.evaluationFee==null?'Unset':money(account.evaluationFee)}</span>
      <span>Closed trades · {count} {required?' / '+required+' minimum':''}</span>
      <span>Trading days · {days} {minDays?' / '+minDays+' minimum':''}</span>
      <span>Journal window · {account.phaseStartedOn||'First record'} → {account.phaseDeadline||'No deadline'} (PKT)</span>
      <span>Daily reset · {f.config.dailyResetTime} {f.config.dailyResetTimezone}</span>
      <span>Phase 1 · {f.config.profitTargets?.phase1TargetPercent??'—'}% · Phase 2 · {f.config.profitTargets?.phase2TargetPercent??'—'}%</span>
      <span>{[f.config.newsRestriction&&'News restricted',f.config.weekendHoldingRestriction&&'Weekend restricted',f.config.overnightHoldingRestriction&&'Overnight restricted',f.config.consistencyRule].filter(Boolean).join(' · ')||'Verify additional firm rules'}</span>
    </div>}
    <div role="status" className={'rounded-xl border p-3 text-sm '+(stopped?'border-rose-400/50 bg-rose-950/40 text-rose-200':caution?'border-amber-400/50 text-amber-200':'border-emerald-400/30 text-emerald-200')}>
      <strong>{stopped?r.headline:caution?'Review remaining limits':'Within plan'}</strong>
      <p className="mt-1">Next risk cap {money(r.recommendedRiskDollars)} · Daily risk remaining {money(r.remainingDailyRiskDollars)} · Trades today {r.tradesToday}/{r.maxDailyTrades}</p>
      <p className="mt-1 text-xs">{stopped?'Pause new positions. Review the risk plan and any phase requirements.':'Check your stop distance and open exposure before sizing. Planned risk and realized loss are tracked separately.'}</p>
    </div>
    <div className="flex flex-wrap items-center gap-4 text-xs text-cyan-200">
      <button onClick={()=>onNavigateToTab('RISK')}>Risk plan →</button>
      <button onClick={()=>onNavigateToTab('LOT_SIZE')}>Lot size</button>
      <button className="ml-auto rounded-lg bg-cyan-300 px-4 py-2 font-semibold text-slate-950" onClick={onOpenNewTrade}>Log trade</button>
    </div>
  </section>
}
export default AccountCommandCenter;
