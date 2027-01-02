import { primeSight } from '../agent/core/primeSight.js';
import { research, type Research } from './proResearch.js';
import { Router, type RequestHandler } from 'express';
import { getShared, setShared, durableEnabled, durableStatus, mountedData } from '../durableStore.js';
import fs from 'node:fs';
import { ensureDataDir, getDataFilePath, safeReadJsonFile } from '../dataPath.js';
import { getSnapshot, unmatchedCalendarTitles } from '../macro/macroService.js';
import { getSourceHealth } from '../macro/sources/http.js';
import { calendarLastFetch, getAllEvents } from '../macro/sources/tvCalendar.js';
import { surpriseBoard } from '../macro/surprise.js';
import { labParts } from '../marketLab.js';
import { builderReport, runBuilder, setTool } from '../evolution/index.js';
import { gexFor } from '../gexService.js';
import { capabilityBoard, type CapabilityRow } from './capabilities.js';

export type Severity = 'critical' | 'warning' | 'info';
export interface Finding { id: string; severity: Severity; area: string; title: string; detail: string; evidence?: string[]; fix: string }

interface Scan { audit?:ReturnType<typeof auditAssets> & {snapshotAt:number|null;feeds:number;failing:number}; lastScan:number; scans:number; research:Research[]; findings:Finding[]; features?:CapabilityRow[];
  history:Array<{at:number;duration:number;count:number;missing:number;issues:number;action:string}>; problem?:string }
const empty=():Scan=>({lastScan:0,scans:0,research:[],findings:[],history:[]});
const KEY='pro_evolution_v1';
/** On a server with a permanent disk the history lives in this file; other hosts keep it in the shared store. */
const FILE='pro_evolution.json';
const REPO=process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level';
const ageMin=(iso?:string)=>Number.isFinite(Date.parse(iso||'')) ? Math.round((Date.now()-Date.parse(iso!))/60000) : null;
/** Pure: turn the app's measured state into findings. Exported for tests. */
export function detectGaps(input: {
  sources: Array<{ id: string; name: string; status: string; lastError: string | null; lastSuccess: string | null }>;
  assets: Array<{ symbol: string; name: string; assetClass: string; score: number | null; confidence: number }>;
  snapshotAgeMin: number | null;
  unmatched: Record<string, string[]>;
  levelsAgeMin: number | null;
  storageMode: string;
}): Finding[] {
  const out: Finding[] = [];
  if(input.snapshotAgeMin===null||input.snapshotAgeMin<0||input.levelsAgeMin!==null&&input.levelsAgeMin<0)
    out.push({id:'clock',severity:'critical',area:'Data',title:'Unverified snapshot time',detail:'A snapshot timestamp is unavailable or in the future.',fix:'Check the upstream clock before using this snapshot.'})
  const bad = input.sources.filter((s) => s.status === 'down' || s.status === 'degraded');
  if (bad.length) out.push({ id: 'sources', severity: bad.some((s) => s.status === 'down') ? 'critical' : 'warning', area: 'Data', title: `${bad.length} data source${bad.length > 1 ? 's' : ''} failing`, detail: 'These feeds feed the fundamental scores. While they fail, scores rely on older readings.', evidence: bad.map((s) => `${s.name}: ${s.status}`), fix: 'Due feeds retry automatically. Check the source if the failure persists.' });
  if (input.snapshotAgeMin !== null && input.snapshotAgeMin > 360) out.push({ id: 'snapshot', severity: 'warning', area: 'Data', title: 'Fundamental scores are stale', detail: `The last full recompute was ${Math.round(input.snapshotAgeMin / 60)} h ago.`, fix: 'Refresh the sources and recompute.' });
  const thin = input.assets.filter((a) => a.assetClass !== 'STOCKS' && (a.score === null || a.confidence < 50));
  if (thin.length) out.push({ id: 'coverage', severity: thin.some((a) => a.score === null) ? 'warning' : 'info', area: 'Coverage', title: `${thin.length} market${thin.length > 1 ? 's have' : ' has'} thin live data`, detail: 'Below 50% data coverage a score is shown with low confidence; below 25% it is withheld.', evidence: thin.slice(0, 12).map((a) => `${a.name} (${a.symbol}): ${a.score === null ? 'no score' : `confidence ${a.confidence}%`}`), fix: 'Add or repair the indicators these markets are missing.' });
  const countries = Object.entries(input.unmatched).filter(([, t]) => t.length);
  const total = countries.reduce((s, [, t]) => s + t.length, 0);
  if (total) out.push({ id: 'unmatched', severity: 'info', area: 'Engine', title: `${total} economic releases are not scored yet`, detail: 'The calendar publishes these, but no indicator in the fundamental engine reads them — potential new indicators.', evidence: countries.slice(0, 6).map(([c, t]) => `${c}: ${t.slice(0, 4).join(', ')}${t.length > 4 ? ` (+${t.length - 4})` : ''}`), fix: 'Review the list and add the ones that move markets as new indicators.' });
  if (input.levelsAgeMin === null) out.push({ id: 'levels-missing', severity: 'warning', area: 'Alerts', title: 'Level-alert engine output not found', detail: 'The hourly Level 1 / Level 2 file could not be read.', fix: 'Check the “sbt-levels” GitHub Action.' });
  else if (input.levelsAgeMin > 150) out.push({ id: 'levels-stale', severity: 'critical', area: 'Alerts', title: 'Level alerts are stale', detail: `The hourly engine last published ${Math.round(input.levelsAgeMin / 60 * 10) / 10} h ago (expected every hour).`, fix: 'Check the “sbt-levels” GitHub Action run log; weekends/market closure can also cause this.' });
  if (input.storageMode === 'temporary') out.push({ id: 'storage', severity: 'critical', area: 'Accounts', title: 'Member accounts are not stored durably', detail: 'Without a database or session secret, sign-ups, edits and deletions are lost when the server restarts.', fix: 'Connect the free Upstash Redis database (KV_REST_API_URL / KV_REST_API_TOKEN) on Render.' });
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

async function levelsAge(): Promise<number | null> {
  try {
    const r = await fetch(`https://github.com/${REPO}/releases/download/sbt-levels/levels.json`, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j: any = await r.json();
    return ageMin(j?.generatedAt);
  } catch { return null; }
}


let state:Scan|undefined;
let reading:Promise<Scan>|undefined;
let running:Promise<void>|undefined;
let lastTry=0;
let saveFailed=false;
/** A file that is damaged or from another version counts as not there. */
export function savedScan(x:unknown):Scan|null{
  const s=x as Scan|null;
  return s&&Number.isFinite(s.lastScan)&&Number.isFinite(s.scans)&&[s.research,s.findings,s.history].every(Array.isArray)?s:null;
}
/** Says whether THIS history was kept; a problem of another part of the store (the monthly limit of the cloud copy) is not ours. */
async function keep(s:Scan):Promise<boolean>{
  if(mountedData)try{
    // Written beside it and then swapped in, so a restart in the middle never leaves half a file.
    ensureDataDir();const file=getDataFilePath(FILE);
    fs.writeFileSync(file+'.new',JSON.stringify(s));fs.renameSync(file+'.new',file);return true;
  }catch{return false}
  if(!durableEnabled||durableStatus().retryAt)return false;
  try{await setShared(KEY,s);return !durableStatus().lastError}catch{return false}
}
async function current(){
  if(state)return state;
  if(mountedData){const own=savedScan(safeReadJsonFile<unknown>(FILE,null));if(own)return state=own}
  if(!durableEnabled)return state=empty();
  reading??=getShared<Scan>(KEY,empty(),0).then(x=>state=savedScan(x)||empty()).finally(()=>{reading=undefined});
  return reading;
}
export function auditAssets(rows: Array<{symbol:string;score:number|null;confidence:number;updatedAt?:string}>) {
  const missing=rows.filter(a=>a.score===null);
  const invalid=rows.filter(a=>(a.score!==null&&(!Number.isFinite(a.score)||Math.abs(a.score)>100))||
    !Number.isFinite(a.confidence)||a.confidence<0||a.confidence>100);
  const issues:Finding[]=[];
  if(!rows.length)issues.push({id:'unavailable',severity:'critical',area:'Coverage',title:'No market snapshot',detail:'Waiting for source observations.',fix:'Check the next refresh before using market scores.'});
  for(const [id,list] of [['invalid',invalid],['missing',missing]] as const){
    if(list.length)issues.push({id,severity:id==='invalid'?'critical':'warning',area:'Coverage',
      title:list.length+(id==='invalid'?' readings outside bounds':' scores unavailable'),
      detail:'Includes equities and all other asset classes.',evidence:list.map(a=>a.symbol),
      fix:'Check upstream coverage. Generated views omit these readings.'});
  }
  const seen=new Set<string>(),duplicates=new Set<string>()
  const now=Date.now(),rejected=new Set([...invalid,...missing])
  for(const a of rows){
    const key=String(a.symbol||'').trim().toUpperCase()
    if(seen.has(key)||!key)duplicates.add(key)
    seen.add(key)
  }
  const undated=rows.filter(a=>!Number.isFinite(Date.parse(a.updatedAt||''))||Date.parse(a.updatedAt!)>now+60_000)
  const stale=rows.filter(a=>Date.parse(a.updatedAt||'')<now-6*3600_000)
  const ambiguous=rows.filter(a=>duplicates.has(String(a.symbol||'').trim().toUpperCase()))
  for(const [id,list,title] of [['duplicate',ambiguous,'ambiguous asset IDs'],['timestamp',undated,'missing or future timestamps'],['old',stale,'scores older than six hours']] as const){
    for(const row of list)rejected.add(row)
    if(list.length)issues.push({id,severity:'warning',area:'Integrity',title:list.length+' '+title,
      detail:'Measures score updates. Underlying releases have their own publication schedules.',
      evidence:list.slice(0,24).map(a=>a.symbol||'Unnamed'),
      fix:'Review these assets against the source before relying on the reading.'})
  }
  return {checked:rows.length,passed:rows.length-rejected.size,invalid:invalid.length,missing:missing.length,stale:stale.length,unknown:undated.length,duplicates:ambiguous.length,issues};

}
async function scan(){
  const prev=await current();
  const start=Date.now();
  const due=!prev.research.length || prev.research.some(x=>start-x.checked>(x.issue?30*60_000:3*3600_000));
  const [snap,levelsAgeMin,feeds]=await Promise.all([getSnapshot(60000,3500).catch(()=>null),levelsAge(),
    due?research(prev.research):prev.research]);
  const assets=snap?.assets||[];
  const audit=auditAssets(assets);
  const sources=getSourceHealth()
  if(!sources.length)audit.issues.push({id:'no-feeds',severity:'critical',area:'Integrity',title:'No feed diagnostics',detail:'Source health is unknown.',fix:'Wait for a completed provider check.'})
  const findings=[...audit.issues,...detectGaps({sources,assets,
    snapshotAgeMin:ageMin(snap?.generatedAt),unmatched:unmatchedCalendarTitles(),levelsAgeMin,storageMode:durableStatus().mode})];
  findings.sort((a,b)=>['critical','warning','info'].indexOf(a.severity)-['critical','warning','info'].indexOf(b.severity));
  // Every feature is tried once per scan; a source that does not answer within five seconds counts as not read.
  const soon=<T,>(p:Promise<T>,none:T)=>Promise.race([p.catch(()=>none),new Promise<T>(ok=>setTimeout(ok,5000,none).unref())]);
  const [lab,gexAt]=await Promise.all([soon(labParts(),{}),soon(gexFor('GOLD').then(g=>g.fetchedAt),0)]);
  const calendarAt=calendarLastFetch();
  // Build, refresh or take away the automatic tools from the data that has just been read.
  const built=await soon(runBuilder(),[]);
  const auto=Object.fromEntries(built.map(b=>[b.id,{at:b.asOf?Date.parse(b.asOf.length===7?b.asOf+'-28':b.asOf):null,reason:b.reason}]));
  const surprise=calendarAt?surpriseBoard(getAllEvents()).rows.filter(r=>r.growth!==null).length:0;
  const features=capabilityBoard({sources:getSourceHealth(),lab,surprise,calendarAt,levelsAgeMin,gexAt,auto});
  // getSnapshot schedules only due sources with per-provider backoff. Never force a global refetch.
  const at=Date.now();
  const live=built.filter(b=>b.state==='live').length;
  const action=(due?'Checked public releases and market feeds':'Checked market feeds')+(built.length?`, built ${live} of ${built.length} tools`:'');
  state={audit:{...audit,issues:[],snapshotAt:Date.parse(snap?.generatedAt||"")||null,feeds:sources.length,failing:sources.filter(s=>s.status==="down"||s.status==="degraded").length},lastScan:at,scans:prev.scans+1,research:feeds,findings,features,
    history:[{at,action,count:assets.length,missing:audit.missing,issues:findings.length,duration:at-start},...prev.history].slice(0,48)};
  saveFailed=!(await keep(state));
}
function schedule(force=false){
  if(running||Date.now()-lastTry<60000||(!force&&state&&!state.problem&&state.lastScan<=Date.now()&&Date.now()-state.lastScan<300000))return;
  lastTry=Date.now();
  running=scan().catch(()=>{state={...(state||empty()),problem:'Scan interrupted. Check the last successful timestamp.'}}).finally(()=>{running=undefined});
}
let timer:NodeJS.Timeout|undefined;
export function startCommandCenter(){
  if(timer)return;
  // Right after a restart every source is being read at once and looks slow. Three minutes later the first scan sees how it really is.
  setTimeout(()=>schedule(),180000).unref();
  timer=setInterval(()=>schedule(),60000);
  timer.unref();
}
export function commandCenterRouter(guard:RequestHandler){
  const r=Router();
  r.use(guard);
  const send:RequestHandler=async(req,res)=>{
    res.set('Cache-Control','no-store');
    try{
      const s=await current();
      schedule(req.method==='POST');
      const {visitors,areas,findings}=primeSight.report();
      res.json({ok:true,state:s,running:!!running,saveFailed,performance:{visitors,areas,findings},builder:builderReport()});
    }catch{res.status(503).json({ok:false,error:'Scan storage unavailable'})}
  };
  r.get('/',send);
  r.post('/scan',send);
  // The owner can take a tool off the page and put it back.
  r.post('/tool',(req,res)=>{
    const {id,on}=req.body||{};
    if(typeof id!=='string'||typeof on!=='boolean'||!setTool(id,on))return res.status(400).json({ok:false,error:'Unknown tool'});
    return res.json({ok:true,builder:builderReport()});
  });
  return r;
}
