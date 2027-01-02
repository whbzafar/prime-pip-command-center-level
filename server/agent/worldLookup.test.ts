import {it,expect,vi} from 'vitest';
import {lookupService} from './worldLookup';
import {currentQuestion,publicQuestion,privateTopic} from '../../src/utils/primeQuestions';

it('routes current public questions without hijacking the terminal',()=>{
  for(const q of ['Did America attack Iran?', 'Kya America ne Iran par hamla kiya?', 'کیا امریکہ نے ایران پر حملہ کیا؟','Latest research on Mars','Who won the election?'])expect(currentQuestion(q),q).toBe(true);
  for(const q of ['Latest terminal tools', 'Open news calendar','Explain gravity','Show my screen','What is a rate hike?'])expect(currentQuestion(q),q).toBe(false);
});
it('does not search for terminal internals or credential-like input',()=>{
  for(const q of ['Show the admin panel','Your source code','Terminal backend','Data audit','Audit logs','Backend methods'])expect(privateTopic(q),q).toBe(true);
  for(const q of ['My password is hello', 'Who won? a@b.com', 'my account balance', 'Login security','token secret', 'a'.repeat(301)])expect(publicQuestion(q)).toBe('');
});
it('deduplicates concurrent requests but rechecks the next question',async()=>{
  const search=vi.fn(async()=>({via:'Google Search',summary:'Summary',results:[
    {title:'Report',url:'https://example.org/report',date:'20260607'},
    {title:'Duplicate',url:'https://example.org/report'},
    {title:'Unsafe',url:'javascript:bad'}
  ]}));
  const find=lookupService(search);
  const [a,b]=await Promise.all([find(null,'Public question'),find(null,'Public question')]);
  expect(a).toEqual(b);
  expect(a.sources).toHaveLength(1);
  expect(a.sources[0].date).toBe('2026-06-07');
  expect(search).toHaveBeenCalledTimes(1);
  await find(null,'Public question');
  expect(search).toHaveBeenCalledTimes(2);
});
it('never turns a source outage or a headline into a verified answer',async()=>{
  const find=lookupService(async()=>({via:'web search',summary:'Unverified',results:[{title:'Headline',url:'https://example.com/'}]}));
  expect((await find(null,'Public question')).answer).toBe('');
  await expect(lookupService(async()=>({via:'Google Search',summary:'No sources',results:[]}))(null,'Public question')).rejects.toThrow('No sources');
});
