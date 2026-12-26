import crypto from 'node:crypto';
import os from 'node:os';
import { bundle, checkBody, type CheckResult, type Project, type Verification } from './buildEngine.js';

/**
 * APP TESTS IN THE PERSON'S OWN BROWSER. A finished app has to be opened and used once before it is handed over. On the live 1 GB server a browser for
 * that held up every visitor for over a minute; the person who asked for the app has a browser open anyway. The page gets the app in a closed frame
 * (no access to the site, no network; what the app saves is only kept in memory), loads it at desktop and phone size, runs the checks and sends the result back.
 * When no page answers within a few seconds, the caller falls back to the server's own browser.
 */
export interface FrameReport { errors: string[]; title: string; sw: number; iw: number; text: number; drawn: number; checks?: { name: string; ok: boolean; detail: string }[]; pressed?: number }
export interface TestReport { desktop: FrameReport; phone: FrameReport }
interface Job { id: string; html: string; checks: { name: string; js: string }[]; at: number; claimed: boolean; done: (r: TestReport | null) => void }
const NET = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net/npm/three@0.170.0/; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src data: blob:; worker-src blob:; form-action 'none'";
/** Runs inside the closed frame: writes down every error, and on request measures the page, runs the checks and presses the buttons. */
const PROBE = `(function(){
/* in a hidden tab the page's own timers nearly stand still: a worker keeps time for it then, and drawing goes on too */
try{var wk=new Worker(URL.createObjectURL(new Blob(['var t={};onmessage=function(e){var d=e.data;if(d.off){clearInterval(t[d.i]);clearTimeout(t[d.i]);delete t[d.i]}else t[d.i]=(d.again?setInterval:setTimeout)(function(){postMessage(d.i)},d.ms)}'],{type:'text/javascript'}))),cb={},no=1e9,st=window.setTimeout,si=window.setInterval,ct=window.clearTimeout,ci=window.clearInterval,ra=window.requestAnimationFrame,ca=window.cancelAnimationFrame,alive=false;
wk.onmessage=function(e){if(e.data===0){alive=true;return}var c=cb[e.data];if(!c)return;if(!c.again)delete cb[e.data];c.f()};wk.postMessage({i:0,ms:0});
var put=function(f,ms,again,a){var i=++no;cb[i]={again:again,f:function(){typeof f==='function'?f.apply(window,a):(0,eval)(String(f))}};wk.postMessage({i:i,ms:Math.max(again?10:0,Number(ms)||0),again:again});return i},off=function(own){return function(i){if(i>=1e9){delete cb[i];wk.postMessage({i:i,off:true})}else own.call(window,i)}};
window.setTimeout=function(f,ms){var a=[].slice.call(arguments,2);return alive&&document.hidden?put(f,ms,false,a):st.apply(window,arguments)};window.setInterval=function(f,ms){var a=[].slice.call(arguments,2);return alive&&document.hidden?put(f,ms,true,a):si.apply(window,arguments)};
window.clearTimeout=off(ct);window.clearInterval=off(ci);window.requestAnimationFrame=function(f){return alive&&document.hidden?put(function(){f(performance.now())},16,false,[]):ra.call(window,f)};window.cancelAnimationFrame=off(ca)}catch(e){}
var errs=[],add=function(k,m){m=String(m);if(errs.length<20&&!/ResizeObserver loop/.test(m))errs.push(k+': '+m.slice(0,200))};
addEventListener('error',function(e){add('page error',e.message||('could not load '+((e.target&&(e.target.src||e.target.href))||'a file')))},true);addEventListener('unhandledrejection',function(e){add('page error',(e.reason&&e.reason.message)||e.reason)});
var ce=console.error;console.error=function(){add('console error',Array.prototype.join.call(arguments,' '));ce.apply(console,arguments)};addEventListener('submit',function(e){setTimeout(function(){},0);e.preventDefault()});window.alert=window.prompt=function(){return null};window.confirm=function(){return true};
var saved={};try{saved=JSON.parse(window.name||'{}')||{}}catch(e){}
['localStorage','sessionStorage'].forEach(function(n){var m=saved[n]||{},keep=function(){saved[n]=m;try{window.name=JSON.stringify(saved)}catch(e){}},s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v);keep()},removeItem:function(k){delete m[String(k)];keep()},clear:function(){m={};keep()},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,'length',{get:function(){return Object.keys(m).length}});try{Object.defineProperty(window,n,{value:s,configurable:true})}catch(e){}});
var late=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
addEventListener('message',async function(ev){var d=ev.data;if(ev.source!==parent||!d||d.prime!=='test')return;var b=document.body||document.documentElement,out={prime:'report',key:d.key,title:document.title||'',sw:document.documentElement.scrollWidth,iw:innerWidth,text:(b.innerText||'').trim().length,drawn:document.querySelectorAll('canvas,svg,img,video').length,checks:[],pressed:0};
var F=Object.getPrototypeOf(async function(){}).constructor;for(var i=d.from||0;i<(d.checks||[]).length;i++){var c=d.checks[i];parent.postMessage({prime:'at',key:d.key,i:i,checks:out.checks,errors:errs},'*');try{var v=await Promise.race([new F(c.js)(),late(6000).then(function(){throw new Error('check timed out after 6 s')})]);out.checks.push({name:c.name,ok:!!v,detail:v?'passed':v===undefined?'the check returned nothing: its last statement has to be "return" with true or false':'returned '+String(JSON.stringify(v)).slice(0,60)})}catch(e){out.checks.push({name:c.name,ok:false,detail:String((e&&e.message)||e).slice(0,200)})}}
if(d.press){var bs=[].slice.call(document.querySelectorAll('button,[role=button],input[type=button]')).slice(0,18);for(var k=0;k<bs.length;k++){try{if(bs[k].isConnected&&!bs[k].disabled&&bs[k].offsetParent!==null){bs[k].click();out.pressed++;await late(40)}}catch(e){add('page error','pressing "'+(bs[k].innerText||'').slice(0,30)+'": '+e.message)}}await late(250)}
out.errors=errs;parent.postMessage(out,'*')});})();`;
export function testPage(p: Project): string {
  const head = `<meta http-equiv="Content-Security-Policy" content="${NET}"><script>${PROBE}</script>`; const html = bundle(p);
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : /<html[^>]*>/i.test(html) ? html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`) : `<!doctype html><html><head>${head}</head>${html}</html>`;
}
const num = (v: unknown, max = 100_000) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const line = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
/** What came back from a browser is only believed as far as its shape goes. */
function readFrame(x: any, names: string[]): FrameReport { return { errors: (Array.isArray(x?.errors) ? x.errors : []).slice(0, 20).map((e: unknown) => line(e, 220)), title: line(x?.title, 120), sw: num(x?.sw), iw: num(x?.iw), text: num(x?.text, 1e7), drawn: num(x?.drawn), pressed: num(x?.pressed, 100), checks: names.map((n, i) => ({ name: n, ok: x?.checks?.[i]?.ok === true, detail: line(x?.checks?.[i]?.detail ?? 'did not run', 220) })) }; }
export function toVerification(r: TestReport, ms: number): Verification {
  const errors = [...new Set([...r.desktop.errors, ...r.phone.errors])]; const e: CheckResult[] = [
    { name: 'loads without JavaScript errors', ok: !errors.length, detail: errors.length ? errors.slice(0, 3).join(' | ') : `no errors on desktop or phone${r.phone.pressed ? `, ${r.phone.pressed} buttons pressed` : ''}`, source: 'engine' },
    { name: 'shows something (not a blank screen)', ok: r.desktop.text >= 5 || r.desktop.drawn > 0, detail: `${r.desktop.text} characters of text, ${r.desktop.drawn} pictures or drawings`, source: 'engine' },
    { name: 'fits a phone screen (no sideways scroll at 390 px)', ok: r.phone.sw <= r.phone.iw + 1, detail: `content width ${r.phone.sw}px in a ${r.phone.iw}px screen`, source: 'engine' },
    { name: 'has a page title', ok: !!r.desktop.title.trim(), detail: r.desktop.title.trim().slice(0, 60) || 'empty <title>', source: 'engine' }];
  const results = [...e, ...(r.desktop.checks ?? []).map((c) => ({ ...c, source: 'author' as const }))]; return { ok: results.every((x) => x.ok), results, errors, ms };
}

/** On a server with little memory its own browser would hold up every visitor for minutes. When nobody has the page open, the app is handed over untried, and that is said. */
export const smallServer = (bytes = os.totalmem()) => bytes < 2 * 1024 ** 3;
export const notTried = (): Verification => ({ ok: false, untested: true, ms: 0, errors: [], results: [{ name: 'tried out in a browser', ok: false, detail: 'The page was closed, so nobody could try the app out. Keep Prime Builder open and ask for a small change; it is tested then.', source: 'engine' }] });
const LOST = (p: Project): TestReport => { const f = { errors: ['page error: the page did not answer in time (an endless loop?)'], title: '', sw: 0, iw: 390, text: 0, drawn: 0 }; return { desktop: { ...f, checks: p.checks.slice(0, 12).map((c) => ({ name: c.name, ok: false, detail: 'did not run' })) }, phone: f }; };
export class AppTestDesk {
  private jobs = new Map<string, Job>();
  constructor(private claimMs = 9_000, private runMs = 110_000) {}
  /** Called by the open page. The same job is given out once. */
  next(user: string) { const j = this.jobs.get(user); if (!j || j.claimed) return null; j.claimed = true; return { id: j.id, html: j.html, checks: j.checks }; }
  finish(user: string, id: string, body: any) { const j = this.jobs.get(user); if (!j || j.id !== id) return false; const names = j.checks.map((c) => c.name); j.done(body?.desktop && body?.phone ? { desktop: readFrame(body.desktop, names), phone: readFrame(body.phone, []) } : null); return true; }
  /** Null only when no page of this person took the job: then the server has to test it itself. A page that took it and did not finish is an answer too. */
  async test(user: string, p: Project): Promise<Verification | null> {
    if (this.jobs.has(user)) return null; const t = Date.now(); const id = crypto.randomUUID();
    const r = await new Promise<TestReport | null>((res) => { const end = (x: TestReport | null) => { clearTimeout(a); clearTimeout(b); res(x); }; const a = setTimeout(() => { if (!this.jobs.get(user)?.claimed) end(null); }, this.claimMs); const b = setTimeout(() => end(this.jobs.get(user)?.claimed ? LOST(p) : null), this.runMs); this.jobs.set(user, { id, html: testPage(p), checks: p.checks.slice(0, 12).map((c) => ({ name: c.name, js: checkBody(c.js) })), at: t, claimed: false, done: end }); });
    this.jobs.delete(user); return r && toVerification(r, Date.now() - t);
  }
}
