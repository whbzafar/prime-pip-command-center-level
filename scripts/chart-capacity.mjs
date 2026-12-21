// Run against a local staging server or a local tunnel. Never takes a production URL.
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
export async function measure({request, id, symbol, tf}) {
  const start=performance.now();
  const feed='FOREXCOM:'+symbol;
  const q=new URLSearchParams({symbol:feed,tf,count:'1200',context:'sbt',format:'rows'});
  const candles=await (await request('/api/tv/bars?'+q)).json();
  if (!candles.ok || !Array.isArray(candles.bars) || candles.bars.length<1) throw Error('No history');
  const history=performance.now()-start;
  const res=await request('/api/pine/run',{method:'POST',body:JSON.stringify({
    id,market:{symbol:'TRADINGVIEW:'+symbol,timeframe:tf},brokerFeed:feed,
    preview:true,stream:true,inputs:{},props:{},series:{},bars:candles.bars
  })});
  let first, full, pending='';
  const accept=line=>{
    if(!line.trim()) return;
    const frame=JSON.parse(line);
    if(!frame.ok || frame.need?.length || !frame.model) throw Error('Missing calculation');
    first ??= performance.now()-start;
    if(!frame.previewBars) full=performance.now()-start;
  };
  for await(const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    const lines=(pending+chunk).split('\n');
    pending=lines.pop();
    lines.forEach(accept);
  }
  accept(pending);
  if(full===undefined) throw Error('Incomplete chart');
  return {history,first,full};
}

async function run(){
  const token=process.env.CHART_STAGING_TOKEN;
  if(!token) throw Error('Set CHART_STAGING_TOKEN to an entitled staging account token');
  const port=Number(process.env.CHART_STAGING_PORT || 3000);
  if(!Number.isInteger(port)||port<1||port>65535) throw Error('Invalid staging port');
  const request=async(path,opts={})=>{
    const res=await fetch('http://127.0.0.1:'+port+path,{...opts,redirect:'error',signal:AbortSignal.timeout(60000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
    if(!res.ok) throw Error('HTTP '+res.status);
    return res;
  };
  const lib=await (await request('/api/pine/scripts')).json();
  const id=lib.scripts?.find(s=>s.id==='ppfx_sbt_levels'||/\bSBT\b/i.test(s.name))?.id;
  if(!lib.sbtGranted||!id) throw Error('Staging account must already have SBT access');
  for(const clients of [1,2,4]){
    const samples=[];
    let failures=0;
    for(let i=0;i<6;i++){
      await Promise.all(Array.from({length:clients},async(_,n)=>{
        try {samples.push(await measure({request,id,symbol:['XAUUSD','EURUSD','GBPUSD'][(i+n)%3],tf:['60','W'][i%2]}))}
        catch {failures++}
      }));
    }
    const p95=k=>Math.ceil(samples.map(s=>s[k]).sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1]);
    console.log({clients,completed:samples.length,failures,historyMs:p95('history'),firstMs:p95('first'),fullMs:p95('full')});
    if(failures||p95('first')>1000||p95('full')>5000){process.exitCode=1;break}
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await run();
