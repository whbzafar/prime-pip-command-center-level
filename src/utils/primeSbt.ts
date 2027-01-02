export function modelQuestion(text:string){
 const m=/\b(?:sbt\s*(?:model)?|model)\s*#?\s*\(?\s*(10|[1-9])\b/i.exec(text)
 if(!m)return
 const number=Number(m[1])
 const count=/how many|how often|count|times|frequency|occurr|appear|kitni|kitne|کتنی|कितनी/i.test(text)
 const show=/show|draw|visual|diagram|display|open|dikh|banao/i.test(text)
 if(!count&&!show&&!/sbt|trading|rules?|explain|entry|pattern/i.test(text))return
 const s=text.toUpperCase()
 const symbol=/\bGOLD\b/.test(s)?'XAUUSD':/\bSILVER\b/.test(s)?'XAGUSD':/\bBITCOIN\b/.test(s)?'BTCUSDT':s.match(/\b(?:[A-Z]{3}\/?(?:USD[T]?|EUR|JPY|GBP|CHF|AUD|NZD|CAD|INR|HKD|SGD|ZAR|MXN)|US30|US100|US500|USOIL|UKOIL|GER40)\b/)?.[0]?.replace('/','')
 const tf=s.match(/\b(MN1|[MHDW]\d+|\d+\s*(?:MINUTES?|MIN|M|HOURS?|H|D|W)|DAILY|WEEKLY|MONTHLY|HOURLY)\b/)?.[0]
 const frame=tf?.replace(/DAILY/,'D1').replace(/WEEKLY/,'W1').replace(/HOURLY/,'H1').replace(/MONTHLY/,'MN1').replace(/(\d+)\s*(MINUTES?|MIN|M|HOURS?|H|D|W)/,(_,n,u)=>u[0]+n)||'H1'
 return {number,kind:count?'count':show?'show':'rules',symbol,frame}
}
export async function answerModel(q:{number:number;kind:string;symbol?:string;frame?:string}){
 if(!Number.isInteger(q.number)||q.number<1||q.number>10)return 'Choose SBT Model 1 through 10.'
 if(q.kind==='count'){
   if(!q.symbol)return 'Which market and timeframe? For example, Gold H1.'
   const {agentApi}=await import('./agentCloud')
   const data=await agentApi('/workspace/research',{kind:'frequency',symbol:q.symbol,number:q.number,frame:q.frame||'H1'})
   const head='Model '+q.number+' · '+(data.feed||q.symbol)+' · '+(data.frame||q.frame||'H1')
   if(data.count==null)return head+' — No verified chart count available.'+(data.retained?' '+data.retained+' retained alerts mention this model. Alerts are only a subset.':'')
   const stamp=(n:number)=>new Date(n).toISOString().slice(0,16).replace('T',' ')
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
