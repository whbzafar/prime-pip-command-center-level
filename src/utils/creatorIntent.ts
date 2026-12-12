
import type {PrimeIntent} from './primeIntent';
import {pickSong} from './primeMusic';
import {youtubeId} from './primeVideo';

export const launchers={
  Canva:'https://www.canva.com/',YouTube:'https://www.youtube.com/',TradingView:'https://www.tradingview.com/chart/',
  'Google Docs':'https://docs.google.com/', 'Google Sheets':'https://sheets.google.com/', 'Google Meet':'https://meet.google.com/',
  Gmail:'https://mail.google.com/', Spotify:'https://open.spotify.com/', GitHub:'https://github.com/', Figma:'https://www.figma.com/',
  'WhatsApp Web':'https://web.whatsapp.com/', 'Google Maps':'https://maps.google.com/',
} as const;

export function creatorIntent(text:string,url?:string):PrimeIntent|null{
  const t=text.replace(/^(?:(?:hey prime|please|prime|can you|could you|i want you to)[, ]+)+/i,'').replace(/[.!?]+$/,'').trim();
  if(/\b(admin(?:istration|istrator)?|owner panel|developer panel|evolution|active subscribers|active subscriptions|subscribed users|active members|subscriber list|who (?:is|has) subscribed)\b/i.test(t))return {kind:'private'};
  if (/\b(?:except|without|don['’]t|do not|never|instead|delete|clear|remove|ignore)\b/i.test(t)) return null;
  if(/^(?:stop|pause|turn off)(?: the)? (music|song|track|audio|player)$/i.test(t))return {kind:'stop'};
  if (/^(play|put on|listen to|chalao)\s+|^(?:play music|gana bajao|gana chalao|گانا چلاؤ|گانا بجاؤ)$/i.test(t)){
    if(url&&youtubeId(url))return {kind:'workspace',request:{page:'music',source:url}};
    const q=t.replace(/^(?:play|put on|listen to|chalao)\s+(?:me\s+)?/i,'');
    if(/^(?:(?:a|some|an|any|random|original|punjabi|saraiki|electronic|slow|sad|desi|calm|lo.?fi|study|relaxing|happy|romantic|folk|pop|upbeat|instrumental|nice|good|fun|beautiful|chill|your|favorite|favourite|background|bhangra)\s+)*(?:music|song|tune|track|beat|instrumental|melody)(?: for me| please)?$|^gana (?:bajao|chalao)$|^گانا (?:چلاؤ|بجاؤ)$/i.test(q))
      return {kind:'play',track:pickSong(q)};
    if(!/\b(?:game|chess|replay|simulation|backtest)\b/i.test(q))return {kind:'workspace',request:{page:'music',query:q.slice(0,180)}};
  }
  if(/^(open|launch|start|go to|take me to|show)(?: the)? /i.test(t)){
    const key=t.replace(/^(open|launch|start|go to|take me to|show)( the)? /i,'').replace(/\s+(app|website|in a new tab)$/i,'').trim().toLowerCase();
    if(/^(?:music|music player|audio player)$/.test(key))return {kind:'workspace',request:{page:'music'}};
    if(/^(?:apps|app launcher|an app)$/.test(key))return {kind:'workspace',request:{page:'launch'}};
    const name=Object.keys(launchers).find(n=>n.toLowerCase()===key||key==='whatsapp'&&n==='WhatsApp Web');
    if(name && (key!=='tradingview' || /website|new tab/i.test(t))) return {kind:'workspace',request:{page:'launch',query:name}};
    if(/^(?:my |last |the )?(?:saved )?(?:projects?|project studio|app builder|game builder|website builder)$/.test(key)) return {kind:'workspace',request:{page:'projects',mode:'library'}};
  }
  if (/^(?:build|test|create|make|research|design|develop|devise|generate) (?:me )?(?:a |an )?(?:new |custom )?(?:(?:EMA|RSI|breakout) )?(?:trading )?(?:strategy|indicator|bot)(?: for | on )?(?:[a-zA-Z]{3}\/?[a-zA-Z]{3,4})?$/i.test(t))return {kind:'workspace',request:{page:'rule',query:t,symbol:t.match(/(?:for|on) ([a-z]{3}\/?[a-z]{3,4})$/i)?.[1]?.toUpperCase()}};
  if (/^(?:open|show|start|launch|go to|take me to) (?:the )?(?:custom )?(?:rule|strategy|indicator) lab$/i.test(t))return {kind:'workspace',request:{page:'rule'}};
  const project=/\b(?:app|apps|application|software|website|web ?page|site|game|games|platformer|landing page|portfolio site|dashboard|task board|planner|kanban|calculator|quiz)\b/i.test(t);
  const ideas=/\b(?:ideas|brainstorm|concepts|inspire me)\b/i.test(t);
  const edit=/^(?:change|improve|modify|edit|revise|update|redesign|customize|restyle|rename|fix|add|make (?:it|this|that))\b/i.test(t);
  const revise = edit && (project || (!/\b(?:chart|account|trade|pair|indicator|drawing|canvas|subscription|strateg(?:y|ies)|timeframe|profile|lesson|song|playlist)\b/i.test(t) && /\b(?:it|last project|my project|the project|its (?:theme|title|color))\b/i.test(t)));
  if(project&&/\b(?:build|create|develop|make|design|code|generate|program)\b/i.test(t) && !edit && !/^(?:how|what|where|why|explain)\b/i.test(t) || ideas && project || revise){
    return {kind:'workspace',request:{page:'projects',query:t,mode:ideas?'ideas':edit?'edit':'new',source:url&&youtubeId(url)?url:undefined}};
  }
  return null;
}
