import {it,expect} from 'vitest';
import { research,releases } from './proResearch';
import { auditAssets } from './commandCenter';
import { marketGroups,type Reading } from '../../src/components/fundamentalAnalysis/marketGroups';

const now=Date.now();
const row:Reading={symbol:'A',name:'A',confidence:80,score:4,updatedAt:new Date(now).toISOString(),assetClass:'STOCKS',summary:'',meta:{sector:'Technology'},topDrivers:[{name:'X',pillar:'Revenue',impact:5},{name:'Y',pillar:'Debt',impact:-4}]};
it('builds unique sector, market and opposing driver views and drops empty groups',()=>{
  const b={...row,symbol:'B',score:-7};
  const out=marketGroups([row,b,row],now);
  expect(out.views.map(x=>x.id)).toContain('Sector · Technology');
  expect(out.views.find(x=>x.title==='Opposing drivers')).toMatchObject({positive:1,negative:1});
  expect(out.accepted).toBe(2);
  expect(marketGroups([row],now).views).toEqual([]);
});
it('rejects invalid, weak, old and future scores',()=>{
  for(const patch of [{score:null},{confidence:10},{score:101},{score:NaN},{updatedAt:'unknown'},{updatedAt:new Date(now+70000).toISOString()}]){
    expect(marketGroups([{...row,...patch}],now).accepted).toBe(0)
  }
  expect(marketGroups([row],now+16*60000).accepted).toBe(0);
});
it('checks equity gaps without inventing a score or counting a zero as missing',()=>{
  expect(auditAssets([{...row,score:0}]).issues).toHaveLength(0);
  expect(auditAssets([{...row,score:null}]).missing).toBe(1);
  expect(auditAssets([{...row,score:Infinity}]).issues[0].severity).toBe('critical');
  expect(auditAssets([]).issues[0].id).toBe('unavailable');
});
const raw={tag_name:'v1',body:'options chain and market breadth',html_url:'https://example.com',published_at:new Date(now).toISOString()};
it('rejects drafts and invalid dates, builds links from trusted origins',()=>{
  const data=releases('OpenBB',[raw,{...raw,draft:true},{...raw,prerelease:true},{...raw,published_at:'bad'}],now);
  expect(data).toHaveLength(1);
  expect(data[0].topics).toContain('Sector breadth');
  expect(data[0].url).toBe('https://github.com/openbq-org/OpenBB/releases/tag/v1');
});
it('bounds concurrency and retains the dated release on outage',async()=>{
  let active=0,peak=0;
  const ok=await research([],async()=>{peak=Math.max(peak,++active);await Promise.resolve();active--;return Response.json([raw])});
  expect(peak).toBe(2);
  const bad=await research(ok,async()=>new Response('',{status:429}));
  expect(bad[0]).toMatchObject({success:ok[0].success,issue:'HTTP 429',releases:ok[0].releases});
});
