export function modelQuestion(text:string){
 const all=/\b(?:(?:which|what)\s+(?:sbt\s+)?models|all\s+(?:10\s+|ten\s+)?(?:sbt\s+)?models|(?:rank|compare)\s+(?:the\s+)?(?:10\s+|ten\s+)?sbt\s+models|most\s+(?:common|frequent)\s+sbt\s+model)\b/i.test(text)
 const m=/\b(?:sbt\s*(?:models?)?|models?)\s*#?\s*\(?\s*(10|[1-9])\b/i.exec(text)
 if(!m&&!all){
   if(/\b(?:backtest|count|how many|code|script|implement|build|chart|my|history|draw on)\b/i.test(text))return
   const concept=text.match(/\b(?:1[\s-]+2[\s-]+3(?: structure)?|retracements?|order blocks?|demand\s*(?:and|&|\/)\s*supply|supply\s*(?:and|&|\/)\s*demand)\b/i)?.[0]
   if(concept)return {number:/order/i.test(concept)?4:1,kind:'rules',concept}
   return
 }
 const number=m?Number(m[1]):1
 const count=/history|where|locations?|formed|found|which models|which sbt models|backtest|how many|how often|count|times|frequency|occurr|appear|kitni|kitne|کتنی|कितनी/i.test(text)
 const ranking=all&&(count||/\b(?:rank|frequency|most|compare|what|which|show)\b/i.test(text))
 if(all&&!ranking)return
 const show=/show|draw|visual|diagram|display|open|dikh|banao/i.test(text)
 if(!count&&!ranking&&/\bmodels?\s*#?\d+\s*(?:,|and|vs\.?|&|or)\s*(?:model\s*)?#?\d+/i.test(text))return
 if(!ranking&&!count&&!show&&!/sbt|trading|rules?|explain|entry|pattern/i.test(text))return
 const s=text.toUpperCase()
 const symbol=/\bGOLD\b/.test(s)?'XAUUSD':/\bSILVER\b/.test(s)?'XAGUSD':/\bBITCOIN\b/.test(s)?'BTCUSDT':s.match(/\b(?:[A-Z]{3}\/?(?:USD[T]?|EUR|JPY|GBP|CHF|AUD|NZD|CAD|INR|HKD|SGD|ZAR|MXN)|US30|US100|US500|USOIL|UKOIL|GER40)\b/)?.[0]?.replace('/','')
 const tf=s.match(/\b(MN1|[MHDW]\d+|\d+\s*(?:MINUTES?|MIN|M|HOURS?|H|D|W)|DAILY|WEEKLY|MONTHLY|HOURLY)\b/)?.[0]
 const frame=tf?.replace(/DAILY/,'D1').replace(/WEEKLY/,'W1').replace(/HOURLY/,'H1').replace(/MONTHLY/,'MN1').replace(/(\d+)\s*(MINUTES?|MIN|M|HOURS?|H|D|W)/,(_,n,u)=>u[0]+n)||'H1'
 if(ranking&&!symbol)return
 if((count||ranking)&&new Set(s.match(/\b(?:GOLD|SILVER|BITCOIN|[A-Z]{3}\/?(?:USDT?|EUR|JPY|GBP|CHF|AUD|NZD|CAD)|US30|US100|US500|USOIL|UKOIL|GER40)\b/g)).size>1)return
 if((count||ranking)&&new Set(s.match(/\b(?:MN1|[MHDW]\d+|\d+[HMWD]|DAILY|WEEKLY|MONTHLY|HOURLY)\b/g)).size>1)return
 if(symbol&&show&&!count&&!ranking&&!/rules?|example|course/i.test(text))return {number,kind:'count',symbol,frame}
 const several=count&&/\bmodels?\s*#?\s*\d+\s*(?:,|and|vs\.?|&|or)\s*(?:model\s*)?#?\d+/i.test(text)
 return {number,kind:ranking||several?'rank':count?'count':show?'show':'rules',symbol,frame}
}
export async function answerModel(q:{number:number;kind:string;concept?:string;symbol?:string;frame?:string}){
 if(!Number.isInteger(q.number)||q.number<1||q.number>10)return 'Choose SBT Model 1 through 10.'
 if(q.kind==='count'||q.kind==='rank'){
   if(!q.symbol)return 'Which market and timeframe? For example, Gold H1.'
   const {agentApi}=await import('./agentCloud')
   const data=await agentApi('/workspace/research',{kind:'frequency',symbol:q.symbol,number:q.number,frame:q.frame||'H1'})
   const head=(q.kind==='rank'?'SBT frequency':'Model '+q.number)+' · '+(data.feed||q.symbol)+' · '+(data.frame||q.frame||'H1')
   if(q.kind==='rank'&&(!Array.isArray(data.counts)||data.counts.length!==10||!data.counts.every((v:number)=>Number.isSafeInteger(v)&&v>=0)))return head+' — No verified chart counts available.'
   if(data.count==null)return head+' — No verified chart count available.'+(data.retained?' '+data.retained+' retained alerts mention this model. Alerts are only a subset.':'')
   const stamp=(n:number)=>new Date(n).toISOString().slice(0,16).replace('T',' ')
   if(q.kind==='rank'){
     const rows=(data.counts as number[]).map((n,i)=>({n,model:i+1})).sort((a,b)=>b.n-a.n)
     return [head,data.bars+' bars · '+stamp(data.from)+' to '+stamp(data.to)+' UTC',...rows.map(r=>'Model '+r.model+' — '+r.n),data.method,'Frequency measures occurrences only. It does not measure profitability.'].join('\n')
   }
   return head+' — '+data.count+' recorded occurrences across '+data.bars+' bars, '+stamp(data.from)+' to '+stamp(data.to)+' UTC. '+data.method
 }
 const {AUTHORITATIVE_SBT_MODELS}=await import('../data/sbtModelsSourceData')
 const m=AUTHORITATIVE_SBT_MODELS.find(x=>x.modelNumber===q.number)!
 let visual=''
 if(q.kind==='show'){
   const {openPrimeTab}=await import('./primeTerminalActions')
   if(openPrimeTab('SBT_MODELS')){
     requestModel(m.id)
     visual='Diagram requested in SBT Models.\n'
   }else visual='The diagram requires access to SBT Models.\n'
 }
 if(q.concept){
   visual=(/^order/i.test(q.concept)?'Model 4 marks the order block at point 2. Compare Model 5, where the earlier block must touch or overlap the mitigation block.':
   /^retra/i.test(q.concept)?'A retracement is a move against the prior leg. In the bullish example, a red candle closing below the preceding green low confirms an engulfing pullback. Otherwise track the red low for a later close below it while the setup stays valid. A wick alone does not confirm it. Inspect the pullback between 1 and 2.':
   /^1/.test(q.concept)?'1 is the previous swing high. 2 is the pullback low. Price breaks the high and forms 3. Replay the candles and watch for the return to 2.':
   'Demand is a buying area beneath price. Supply is a selling area above it. Replay this bullish example for a demand retest at 2. Reverse the direction for supply.')+'\n'
 }
 return visual+['SBT Model '+q.number,m.subtitle,...m.rules.map((r,i)=>(i+1)+'. '+r),'Entry — '+m.entryCondition,'Invalidation — '+m.invalidationCondition,'Target — '+m.targetCondition].join('\n')
}

let requested:{id:string;until:number}|undefined
function requestModel(id:string){
 requested={id,until:Date.now()+15000}
 window.dispatchEvent(new Event('prime-sbt-diagram'))
}
export function consumeModel(){
 const value=requested
 requested=undefined
 return value&&value.until>Date.now()?value.id:undefined
}
