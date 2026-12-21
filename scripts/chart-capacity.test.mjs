import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measure} from './chart-capacity.mjs';
const fixture=frames=>measure({symbol:'XAUUSD',tf:'W',id:'sbt',request:async(path,opts)=>{
  if(path.startsWith('/api/tv/bars?')) return Response.json({ok:true,bars:[[1,2,3,1,2,50]]});
  const body=JSON.parse(opts.body);
  assert.equal(body.brokerFeed,'FOREXCOM:XAUUSD');
  assert.equal(body.market.timeframe,'W');
  return new Response(frames.map(f=>JSON.stringify(f)).join('\n'));
}});
const preview={ok:true,previewBars:240,model:{labels:[1]}};
const full={ok:true,model:{labels:[2]}};
test('supports cached and streamed results',async()=>{
  for(const frames of [[full],[preview,full]]) {
    const s=await fixture(frames);
    assert.ok(s.history<=s.first && s.first<=s.full);
  }
});
test('missing, failed and partial charts cannot pass',async()=>{
  for(const frames of [[],[preview],[{ok:false}],[{ok:true,need:[{}]}]]) await assert.rejects(fixture(frames));
});
