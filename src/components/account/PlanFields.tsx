import React from 'react';
import type {AccountSettings} from '../../types';

export type Objectives = Pick<AccountSettings,'targetBalance'|'practiceTrades'|'evaluationFee'|'minimumPhaseTrades'|'phaseStartedOn'|'phaseDeadline'>;
type Kind = 'DEMO'|'PERSONAL'|'FUNDED';
export function objectiveError(kind:Kind, o:Objectives, start:number) {
  if (kind==='PERSONAL' && o.targetBalance!=null && !(o.targetBalance>start && Number.isFinite(o.targetBalance))) return 'Set a target above starting capital.';
  if (kind==='DEMO' && o.practiceTrades!=null && (!Number.isSafeInteger(o.practiceTrades)||o.practiceTrades<1)) return 'Enter a positive whole practice count.';
  if (kind==='FUNDED') {
    if (o.evaluationFee!=null && (!Number.isFinite(o.evaluationFee)||o.evaluationFee<0)) return 'Enter a non-negative fee.';
    if (o.minimumPhaseTrades!=null && (!Number.isSafeInteger(o.minimumPhaseTrades)||o.minimumPhaseTrades<0)) return 'Enter a whole trade minimum.';
    if (o.phaseDeadline && o.phaseStartedOn && o.phaseDeadline<o.phaseStartedOn) return 'The deadline must follow the start date.';
  }
  return '';
}
export function PlanFields({kind,value,change}:{kind:Kind;value:Objectives;change:(v:Objectives)=>void}) {
  const field=(key:keyof Objectives,label:string, type='number')=><label className="grid gap-1 text-xs text-slate-300">{label}
    <input className="min-w-0 w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-white" type={type} min={type==='number'?0:undefined} step="any" value={value[key]??''}
      onChange={e=>change({...value,[key]:e.target.value===''?undefined:type==='number'?Number(e.target.value):e.target.value})}/></label>;
  return <div className="grid gap-3 sm:grid-cols-2">
    {kind==='PERSONAL'?field('targetBalance','Target balance · account currency'):kind==='DEMO'?field('practiceTrades','Practice goal · closed trades (default 20)'):<>
      {field('evaluationFee','Evaluation fee · account currency')}
      {field('minimumPhaseTrades','Minimum closed trades this phase')}
      {field('phaseStartedOn','Phase start · optional','date')}
      {field('phaseDeadline','Phase deadline · optional, PKT','date')}
    </>}
  </div>;
}
