import { agentApi } from './agentCloud';
import { terminalAction } from './primeUiCommands';
import { openPrimeTab, drawOnPrimeCanvas } from './primeTerminalActions';
import type { PrimeIntent, StudioRequest } from './primeIntent';
import { findCategory } from './primeGuide';

export function showWorkspace(request: StudioRequest) {
  window.dispatchEvent(new CustomEvent('ppfx-prime-workspace',{detail:request}));
}
export const research = (kind: 'compare'|'models', symbol:string) =>
  agentApi('/workspace/research',{kind,symbol});

export function reportText(data:any): string {
  if (data.models) {
    const rows = data.models.slice(0,16).map((m:any) => {
      const suffix = data.feed ? ' · ' + m.targets + ' target first, ' + m.stops + ' stop first, ' +
        (m.ambiguous+m.unresolved) + ' inconclusive' : '';
      return m.name + ' × ' + m.occurrences + suffix;
    });
    return [(data.feed || 'All tracked markets') + ' · H1 · ' + data.signals + ' retained signals',
      data.stale && 'This market snapshot is stale.', ...rows, data.method,
      !data.feed && 'Choose a pair in Research to check outcomes.'].filter(Boolean).join('\n');
  }
  return [data.feed + ' · ' + data.count + ' closed H1 candles',
    ...data.candidates.map((c:any)=> c.rule.name + ' · ' + c.stats.trades + ' training trades · ' + (c.stats.avgR ?? '—') + 'R average'),
    data.selected ? 'Held-out test of ' + data.selected.name + ' · ' + data.holdout.trades + ' trades · ' + (data.holdout.avgR ?? '—') + 'R average' : 'No candidate reached 20 training trades.',
    data.method].join('\n');
}

export function openSimpleCategory(question: string) {
  const m = /^(?:please )?(?:open|go to|take me to)\s+(?:the )?([a-z -]{3,36})[.!]?$/i.exec(question.trim());
  if (!m || /\b(with|on|and|then|my|in|for|at)\b/i.test(m[1])) return null;
  const id = findCategory(m[1]);
  if (!id) return null;
  return () => openPrimeTab(id) ? 'Opened ' + m[1] + '.' : 'That category is unavailable on this account.';
}

export async function executePrimeIntent(intent: PrimeIntent, question: string, owner: boolean) {
  switch(intent.kind) {
    case 'blocked': return 'I can add to your work or show a preview. I cannot delete categories, clear charts or erase saved work.';
    case 'workspace':
      if (intent.request.page === 'members' && !owner) return 'Only administrators can view the active member directory. Ask about your own plan or SBT access.';
      showWorkspace(intent.request);
      return 'Opened ' + ({members:'the private member directory',teach:'screen teaching',courses:'your course library',create:'Motion Studio',research:'Research'} as Record<string,string>)[intent.request.page] + '.';
    case 'access': {
      const {plan,features,staff} = await agentApi('/catalog');
      return [plan.status + ' · SBT access ' + plan.sbt,
        plan.expiryDate && 'Ends ' + new Date(plan.expiryDate).toLocaleString(),
        [...features,...(staff||[])].map((f:any)=>f.name).join(' · ')].filter(Boolean).join('\n\n');
    }
    case 'canvas': {
      const result = await drawOnPrimeCanvas(intent.shape,intent.text);
      return 'added' in result ? 'Added an editable ' + intent.shape + ' to Freehand Canvas.' : result.error;
    }
    case 'chart': {
      const result = await terminalAction({ ...intent, target:'PRO_TRADING', indicator_name:intent.library });
      return result.error || result.done;
    }
    case 'compare':
    case 'models': return reportText(await research(intent.kind, intent.symbol));
    case 'video': {
      const result = await agentApi('/workspace/video',{url:intent.url,question:question.replace(intent.url,'').trim()});
      return result.uri + '\n\n' + result.answer;
    }
  }
}
