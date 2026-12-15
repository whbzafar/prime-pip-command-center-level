import {validInk,type Mark} from './lessonInk'
import {youtubeId} from './primeVideo';

export type Lesson = {diagram?:Mark[];source:string; notes:string; approved:boolean};
export function courseCommand(t:string) {
  if (/\b(admin|delete|wipe|ignore|never|don't|do not)\b/i.test(t)) return;
  const url=t.match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,!?)]+$/,'');
  const recap=/\bwhat (?:have you|did you|you have|you've) learn(?:ed|t)?\b|\b(?:review|show|recap|summarize) (?:my |the |our )?(?:lessons?|course map|learning progress)\b/i.test(t);
  if(recap || /\b(?:share (?:the |my |your )?screen|screen shar(?:e|ing)|teach you|course map|learn from (?:my |the |this )?(?:course|screen|lesson)|(?:from|using|based on) (?:what (?:i taught you|you learned)|(?:our |my |this |the )?(?:lessons?|course)))\b/i.test(t)
    || (url && youtubeId(url) && /\b(teach|course|indicator|strategy|learn from)\b/i.test(t)))
    return {page:'teach' as const,source:url,query:recap?'recap':t};
}
export function parseLessons(value:unknown):Lesson[] {
  if(!Array.isArray(value)||value.length>300||!value.every(x=>x&&typeof x.source==='string'&&x.source.length<=180&&typeof x.notes==='string'&&x.notes.length<=8000&&typeof x.approved==='boolean'&&(x.diagram===undefined||validInk(x.diagram))))throw Error('Choose a valid Prime course file with up to 300 lessons.');
  return value;
}
export function approvedRules(items:Lesson[]){
  const rules=items.flatMap((x,i)=>x.approved&&x.notes.trim()?[{id:'L'+(i+1),notes:x.notes.trim()}]:[]);
  if(!rules.length)throw Error('Review and approve a lesson first.');
  if(JSON.stringify(rules).length>48000)throw Error('Split the build into modules or shorten the approved notes. Nothing was truncated.');
  return rules;
}
export function checkDraft(text:string,ids:string[],pine:boolean){
  if(!ids.length||ids.some(id=>!new RegExp('\\['+id+'\\]').test(text)))throw Error('Draft missing lesson references. Review your rules and retry.');
  if(pine&&(!/^\/\/@version=6\s/m.test(text)||!/^indicator\s*\(/m.test(text)||/\b(?:strategy|alert|import|request)\b\s*[.(\s]/.test(text.replace(/\/\/.*/g,''))))throw Error('Expected a standalone Pine v6 indicator. No draft was applied.');
  return text;
}
