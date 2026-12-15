import {courseCommand} from './courseMap';
import {creatorIntent} from './creatorIntent';
import { youtubeId } from './primeVideo';

export type Workspace = 'discovery' | 'car' | 'tools' | 'create' | 'teach' | 'courses' | 'music' | 'projects' | 'launch' | 'access' | 'video';
export type StudioRequest = { pen?:import("./lessonInk").Pen; page: Workspace; cards?: string; title?: string; theme?: string; symbol?: string; query?: string; source?: string; html?: string; mode?:'new'|'edit'|'ideas'|'library' };
export type PrimeIntent =
  | { kind: 'workspace'; request: StudioRequest }
  | { kind: 'models' | 'compare'; symbol: string }
  | {kind:'play';track:number}
  | { kind: 'access' | 'blocked' | 'private' | 'stop' }
  | { kind: 'video'; url: string }
  | { kind: 'canvas'; shape: string; text?: string }
  | { kind: 'chart'; symbol: string; indicator?: string; timeframe?: string; level?: number; library?: string };

const asset = /\b(?:(?:EUR|GBP|USD|JPY|AUD|CAD|CHF|NZD|XAU|XAG|BTC|ETH|XRP|SOL)[ /-]?(?:USD[T]?|JPY|EUR|GBP|CAD|CHF|AUD|NZD)|US30|NAS100|SP500|XAUUSD)\b/i;
export function primeIntent(input: string): PrimeIntent | null {
  const t = input.trim();
  if (!t || t.length > 1200) return null;
  if (/^(?:(?:please|can you|could you|prime|i want you to)\s+)*(?:delete|erase|clear|wipe|remove|destroy|drop|uninstall|reset)\b/i.test(t))
    return {kind:'blocked'};
  const url = t.match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,!?)]+$/, '');
  if (url && youtubeId(url) && /\b(?:flash ?cards?|study cards?|study app)\b/i.test(t) && !/\b(?:don't|do not|never|ignore|admin|remove|delete)\b/i.test(t)) return {kind:'video',url};
  const course=courseCommand(t); if(course)return {kind:'workspace',request:course};
  const local=creatorIntent(t,url);
  if(local)return local;
  if(url && youtubeId(url) && !/\b(?:don't|do not|ignore)\b/i.test(t))return {kind:'video',url};
  if (/\b(?:my (?:plan|subscription|features|access)|do i have (?:access to )?sbt|is sbt (?:active|included)|what (?:can i (?:use|access)|features (?:are|do i)))\b/i.test(t) && !/\b(cancel|renew|upgrade|change|buy|price|cost)\b/i.test(t)) return {kind:'access'};
  const symbol = t.match(asset)?.[0].replace(/[ /-]/g,'').toUpperCase() || '';
  if (/\bsbt\b/i.test(t) && /\b(?:frequency|often|statistics|best|wins?|win rate|performance|compare|count|breakdown|rank|research|analy[sz]e|stats)\b/i.test(t)) {
    return {kind:'models',symbol};
  }
  if (/\b(?:compare strategies|test strategies|run (?:strategy |a )?comparison|discover (?:a )?strateg(?:y|ies)|research strategies)\b/i.test(t))
    return symbol ? {kind:'compare', symbol} : null;
  if (!/^(?:(?:please|can you|could you|prime|let['’]s)\s+)*(?:open|show|start|draw|apply|mark|plot|add|create|design|make|build|teach)\b/i.test(t) || /\b(?:except|without|don't|do not|never|instead|delete|clear|remove|sell|buy)\b/i.test(t)) return null;
  if (/\b(?:teach mode|teaching studio|screen lesson|screen teaching)\b/i.test(t)) return {kind:'workspace',request:{page:'teach'}};
  if (/\b(?:course studio|courses|pdf studio)\b/i.test(t)) return {kind:'workspace',request:{page:'courses'}};
  if (/\b(?:motion poster|3d poster|3d intro|animated cover|creative studio|motion studio|3d title|soundscape)\b/i.test(t)) {
    const title = t.match(/["“]([^"”]+)["”]/)?.[1] || t.match(/\b(?:for|called|titled)\s+(.+)$/i)?.[1];
    return {kind:'workspace', request:{page:'create',title:title?.slice(0,60), theme:/sunset|ember|warm/i.test(t)?'Ember':/ocean|aqua|blue/i.test(t)?'Ocean':'Aurora'}};
  }
  const shape = t.match(/\b(arrow|circle|rectangle|line|text)\b/i)?.[1].toLowerCase();
  if (shape && /\b(?:canvas|freehand)\b/i.test(t) && !/\b(?:and|then)\b/i.test(t)) {
    const text = t.match(/["“]([^"”]+)["”]/)?.[1];
    if (shape !== 'text' || text) return {kind:'canvas',shape,text};
  }
  if (!symbol || t.match(new RegExp(asset,'gi'))!.length > 1) return null;
  const studies = t.match(/\b(rsi|macd|ema|sma|bollinger|sbt)\b/gi) || [];
  if (studies.length > 1 || /\b(ema|sma|rsi)\s*\d|trend ?line|fibonacci|support|resistance|backtest|alert|news|bot|code|script|app\b|game|replay|strategy|report|video/i.test(t)) return null;
  const indicator = studies[0]?.toLowerCase();
  const timeframe = t.match(/\b(h[124]|m(?:1|3|5|15|30)|1h|2h|4h|[135]m|15m|30m|d1|w1|daily|weekly)\b/i)?.[0];
  const price = t.match(/\b(?:at|level|line|mark)\s+(?:at\s+)?(\d+(?:\.\d+)?)\b/i)?.[1];
  if (!indicator && !price && !timeframe && !/^(?:open|show)\b/i.test(t)) return null;
  if (/\b(?:mark|draw|plot)\b/i.test(t) && !price) return null;
  return {kind:'chart',symbol,timeframe,level:price?Number(price):undefined,
    indicator:indicator==='sbt'?undefined:indicator,library:indicator==='sbt'?'Prime Pip SBT Pro':undefined};
}
