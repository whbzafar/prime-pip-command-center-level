type Tool={name:string;description?:string}
type Call={name:string;args?:Record<string,unknown>}
const groups:[RegExp,string][]=[
  [/\bsbt\b|\bmodel\s*#?\s*\d/i,'sbt_model research_h1'],
  [/indicator|pine|strategy|backtest|replay|mql|mt5|bot/i,'build_indicator build_bot make_rule preview_indicator run_backtest compare_backtests export_tradingview'],
  [/chart|tradingview|candl|forex|xau|btc|usd|market/i,'edit_pro_chart show_chart open_tradingview show_patterns terminal_action market_brief trade_setup'],
  [/video|film|reel|animation|\bgif|picture|photo|image|poster|logo|thumbnail|comic|card|certificate|invitation|infographic|sound effect|voice.?over|\bqr\b|tasveer|ویڈیو|تصویر/i,'make_for_main_screen'],
  [/draw|sketch|pencil|move|resize|edit|layer|here|canvas/i,'live_edit look_closely draw_freehand edit_pro_chart'],
  [/course|teach|lesson|screen|learn|remember/i,'look_closely search_memory save_lesson remember open_studio'],
  [/website|app\b|code|build|game|video|music|studio/i,'build_app write_code open_studio play_music'],
  [/facebook|instagram|tiktok|pinterest|github|open |google|youtube|maps|share text|search for/i,'request_device_action'],
  [/my (computer|laptop|pc|screen|desktop)|mouse|keyboard|click|notepad|excel|file explorer/i,'use_my_computer'],
  [/slow|frozen|freez|stuck|loading|health|server|system|down|error|not working|wrong with/i,'see_terminal'],
  [/agent|team|manager|expert|write|plan|script|letter|lesson|course|translate|contract|budget|code|research|report|fact.?check|is it true|analy[sz]|both sides|journal|my trades|website|find out|investigate/i,'ask_agent'],
  [/mission|whole job|everything|yourself|by yourself|step by step|and then|plan and|do it all|complete (task|project)|khud|sara kaam/i,'do_mission'],
  [/all models|council|second opinion|double.?check|other (ai|model)|chatgpt|gpt|verify/i,'ask_council'],
  [/news|calendar|economic|fundamental/i,'economic_calendar market_news pair_ideas'],
]
const search={name:'find_tools',description:'Discover additional available tools by short task keywords, e.g. "compare backtests". Matching tools become callable next turn. Use before reporting a missing capability.',parameters:{type:'OBJECT',properties:{query:{type:'STRING'}},required:['query']}}
const words=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(x=>x.length>=3&&!['please','this','that','from','the','and','you','for','with'].includes(x))||[]
// Store only category and tool counters, never prompts, files or generated code.
type Scores=Record<string,number>
const memoryKey=(user:string)=>'ppfx:tool-outcomes:v1:'+user
export function resetToolLearning(user:string){
  try{localStorage.removeItem(memoryKey(user));return true}catch{return false}
}
function scores(user:string):Scores{
  if(!user)return {}
  try{return JSON.parse(localStorage.getItem(memoryKey(user))||'{}')||{}}catch{return {}}
}
export function toolSession(tools:Tool[],task:string,preview:boolean,user=''){
  const category=groups.map(([re],i)=>re.test(task)?i:-1).filter(i=>i>=0).join(',')
  const history=scores(user)
  const keyFor=(name:string)=>category+'/'+name
  let previous=''
  const scoreOf=(k:string)=>Math.max(-3,Math.min(3,Number(history[k])||0))
  const weight=(name:string)=>scoreOf(keyFor(name))+(previous?2*scoreOf(keyFor(previous+'>'+name)):0)
  function learn(name:string,result:any){
    if(!user||!category||!result)return
    const success=result.verified||result.built||result.added||result.shown===true||
      [result.results,result.events,result.headlines].some(a=>Array.isArray(a)&&a.length)
    if(!result.error&&!success){previous='';return}
    const latest=scores(user)
    const keys=[keyFor(name)]
    if(previous&&previous!==name)keys.push(keyFor(previous+'>'+name))
    for(const k of keys)latest[k]=Math.max(-3,Math.min(3,(Number(latest[k])||0)*.9+(result.error?-1:1)))
    previous=result.error?'':name
    try{localStorage.setItem(memoryKey(user),JSON.stringify(latest))}catch{}
  }
  const allowed=new Map(tools.map(t=>[t.name,t]))
  const active=new Set(['world_lookup','show_diagram','open_category','terminal_guide','open_studio','member_catalog','terminal_action','look_closely','search_memory','use_skills'])
  if(preview)active.add('live_edit')
  function discover(query:string){
    const tokens=[...new Set(words(query.slice(0,600)))].slice(0,40)
    const related=new Set(groups.filter(([re])=>re.test(query)).flatMap(([,names])=>names.split(' ')))
    const ranked=Array.from(allowed.values()).map(t=>{
      const labels=words(t.name),details=words(t.description||'')
      const score=tokens.reduce((n,w)=>n+(labels.includes(w)?8:details.includes(w)?1:0),related.has(t.name)?4:0)
      return {name:t.name,score:score?Math.max(.1,score+weight(t.name)):0}
    }).filter(t=>t.score).sort((a,b)=>b.score-a.score).slice(0,10)
    for(const t of ranked)active.add(t.name)
    // Unknown language or unfamiliar request: preserve access to the complete catalog.
    if(!ranked.length)for(const name of allowed.keys())active.add(name)
    return {available:ranked.length?ranked.map(t=>t.name):Array.from(allowed.keys())}
  }
  discover(task)
  const seen=new Set<string>()
  return {
    observe:(name:string,result:unknown)=>{if(allowed.has(name))learn(name,result)},
    list:()=>[search,...Array.from(active).sort((a,b)=>weight(b)-weight(a)).flatMap(n=>allowed.has(n)?[allowed.get(n)!]:[])],
    async run(call:Call,execute:(name:string,args:any)=>Promise<any>){
      const {name,args={}}=call
      if(name==='find_tools')return discover(String(args?.query||'').slice(0,300))
      if(!allowed.has(name))return {error:'Tool unavailable for this account.'}
      if(!active.has(name)){active.add(name);return {error:'Tool loaded. Check its parameters before calling.'}}
      if(!args||typeof args!=='object'||Array.isArray(args))return {error:'Expected a parameter object.'}
      const required=(allowed.get(name) as any)?.parameters?.required||[]
      const missing=required.filter((k:string)=>args[k]==null||args[k]==='')
      if(missing.length)return {error:'Missing parameters: '+missing.join(', ')+'. Ask the user for unknown values.'}
      if(/^(place_trade|save_lesson|remember|draw_freehand|terminal_action|export_tradingview|make_rule|use_my_computer|build_bot|build_app|build_indicator)$/.test(name)||(name==='live_edit'&&args.command)){
        const key=name+JSON.stringify(Object.entries(args).sort(([a],[b])=>a.localeCompare(b)))
        if(seen.has(key))return {error:'Duplicate action skipped. Check the previous result.'}
        seen.add(key)
      }
      const result=await execute(name,args)
      learn(name,result)
      return result
    }
  }
}
