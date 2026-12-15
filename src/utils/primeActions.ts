import {openLauncher} from './creatorIntent';
import {studyLines,studyPrompt} from './primeVideo';
import {songs, startMusic, stopMusic} from './primeMusic';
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
  const m = /^(?:(?:please|can you|could you|prime) )*(?:open|go to|take me to|show|navigate to|launch|switch to)\s+(?:the )?([a-z0-9 -]{3,46})[.!?]?$/i.exec(question.trim());
  if (!m || /\b(with|on|and|then|my|in|for|at)\b/i.test(m[1])) return null;
  const target=m[1].toLowerCase().replace(/ (category|tab|section|panel)$/, '');
  const shortcuts:Record<string,string>={settings:'SETTINGS','data export and backup':'SETTINGS','premium trading':'PRO_TRADING','tradingview premium':'PRO_TRADING',mt5:'META5_PREMIUM','metatrader 5':'META5_PREMIUM','contacts':'COMMUNITY',strategies:'STRATEGIES',reports:'REPORTS',goals:'GOALS',improvement:'IMPROVEMENT','ai coach':'AI_COACH',referrals:'REFERRALS',accounts:'ACCOUNTS','pro chart':'PRO_TRADING',subscription:'SUBSCRIPTION','freehand canvas':'FREEHAND_WORKSPACE'};
  const id = Object.hasOwn(shortcuts,target)? shortcuts[target]:findCategory(target);
  if (!id) return null;
  return () => openPrimeTab(id) ? 'Opened ' + m[1] + '.' : 'That category is unavailable on this account.';
}

export async function executePrimeIntent(intent: PrimeIntent, question: string, owner: boolean) {
  switch(intent.kind) {
    case 'private':return 'Admin controls and other people’s account records are outside Prime Agent. You can check your own access under Tools → Your terminal.';
    case 'stop': stopMusic(); window.dispatchEvent(new Event('ppfx-music-stop'));return 'Prime music stopped.';
    case 'play': {
      const playing=startMusic(intent.track);
      showWorkspace({page:'music'});
      return (await playing) ? 'Playing '+songs[intent.track].title+' · original instrumental.' : 'The player is ready. Press Play to start audio on this device.';
    }
    case 'blocked': return 'I can add to your work or show a preview. I cannot delete categories, clear charts or erase saved work.';
    case 'workspace':
      if(intent.request.page==='launch'&&intent.request.query&&openLauncher(intent.request.query))return 'Opened '+intent.request.query+' in a new tab.';
      showWorkspace(intent.request);
      if(intent.request.page==='teach')return intent.request.query==='recap'?'Opened your lesson map with reviewed rules and pending notes.':'Use Teach to study a window, review your current chat or bring in a video. Approve the rules before building.';
      if(intent.request.page==='music'&&intent.request.query)return 'Searching Audius and starting the first public match. Check the player for results.';
      return 'Opened ' + ({car:'3D object studio',music:'the music player',launch:'app shortcuts',projects:'Projects',video:'Video & study apps',access:'your terminal',teach:'screen teaching',courses:'your course library',create:'Motion Studio'} as Record<string,string>)[intent.request.page] + '.';
    case 'access': {
      const {plan,features} = await agentApi('/catalog');
      return [plan.status + ' · SBT access ' + plan.sbt,
        plan.expiryDate && 'Ends ' + new Date(plan.expiryDate).toLocaleString(),
        [...features].map((f:any)=>f.name).join(' · ')].filter(Boolean).join('\n\n');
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
      const cards = /\b(?:flash ?cards?|study cards?|study app)\b/i.test(question);
      const task = question.replace(intent.url,'').trim();
      const result = await agentApi('/workspace/video',{url:intent.url,question:cards?studyPrompt+' Focus: '+task:task});
      if (cards) {
        const lines=studyLines(String(result.answer||''));
        if (lines.length) {
          showWorkspace({page:'video',source:result.uri,cards:lines.join('\n')});
          return 'Prepared '+lines.length+' timestamped study cards. Review them, then select Build study app.';
        }
      }
      return result.uri + '\n\n' + result.answer;
    }
  }
}
