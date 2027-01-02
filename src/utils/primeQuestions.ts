// Only the standalone public question may leave chat for a web lookup.
export const privateReply = 'I can explain public terminal features, but internal administration, source code, backend methods and audit records are private.';
export function privateTopic(q:string){
  return /\b(?:admin(?:istrator)?(?:\s+(?:panel|area|access|page|dashboard|settings|tools?))?|(?:data |terminal |internal )?audit(?:s|ing)?\s+(?:logs?|trails?|records?)|data audit|back[\s-]?end (?:methods?|access|details|logs?|code|of (?:this|the) terminal)|sources?\s*(?:&|and)\s*method|login security|moderation logs?|customer directory|members and logins|evolution command center)\b|ایڈمن|آڈٹ لاگ|एडमिन/i.test(q)
    || /(?:prime\s*(?:agent|pip)|terminal|your|this (?:app|platform)|our (?:app|platform)).{0,65}(?:source code|codebase|private code|server logs?|backend|audit)|(?:source code|codebase|private code|server logs?).{0,65}(?:prime\s*(?:agent|pip)|terminal|this app|our platform)/i.test(q);
}
export function publicQuestion(value:unknown){
  if(typeof value!=='string')return '';
  const q=value.trim().replace(/\s+/g,' ');
  if(q.length<3||q.length>300||privateTopic(q)||/\b(?:your|our|my) (?:code|source|backend|password|files?|details|name|email)\b/i.test(q)||/[@<>]|https?:|www\.|\d{8,}|\b(?:password|passcode|api[_ -]?key|secret|token|bearer|my account|my trades?|my screen|my portfolio|my balance|my file|clipboard|private key|phone number|session id)\b/i.test(q))return '';
  return q;
}
export function currentQuestion(value:string){
  const q=publicQuestion(value);
  if(!q||/\b(?:terminal|primepipfx|scenario lab|tradingview|backtest\w*|calendar|indicator|chart|trading pair|forex|my|our|myself|phone|address)\b|^(?:open|make|build|draw|write|create|show me how|generate|play|explain how to|edit)\b/i.test(q))return false;
  return /\b(?:breaking news|latest news|world news|headlines|latest (?:on|about|news from|developments?|discoveries|research|reports?|updates? on)|what happened in|who (?:won|is (?:now |currently )?(?:the )?(?:president|prime minister|ceo))|current (?:president|prime minister|events|weather)|earthquake|ceasefire|air\s?strikes?|hamla|jang|taaza khabar)\b|(?:حملہ|حملے|تازہ خبر|جنگ|हमला|युद्ध|ताज़ा खबर)|\b(?:did|has|have|is|was|are|were|when|why|kya)\b.{0,100}\b(?:attack\w*|bomb\w*|invad\w*|strike|struck|war|missile\w*|sanction\w*|elect\w*|announc\w*|resign\w*|launch\w*)\b/i.test(q);
}
