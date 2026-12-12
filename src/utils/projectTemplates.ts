
export const formats = ['Website','Game','Planner'] as const;
export type Format = typeof formats[number];
export const colors:Record<string,string>={mint:'#69ebc4',teal:'#39e2d1',blue:'#70b2ff',gold:'#ffc760',yellow:'#ffe05f',pink:'#ff9bcc',purple:'#bb99ff',violet:'#bba0ff',orange:'#ff9656',red:'#ff7479',green:'#94ef79'};
export function themeOf(t:string){return Object.keys(colors).find(x=>new RegExp('\\b'+x+'\\b','i').test(t)) || '';}
export function chooseFormat(t:string):Format {
  return /\b(?:games?|arcade|racing|platformer|puzzle)\b/i.test(t)?'Game':/\b(?:website|web ?page|landing|site|portfolio|blog)\b/i.test(t)?'Website':'Planner';
}
export function titleOf(t:string,f:Format){
  const name=t.match(/["“]([^"”\n]{1,60})["”]/)?.[1] || t.match(/\b(?:called|named|titled|rename (?:it|the (?:game|app|website)) to)\s+(.{1,60})/i)?.[1];
  if(name)return name.split(/\s+(?:and|with|using)\s+/i)[0].trim();
  const what=t.match(/\b(?:for|about)\s+(?:(?:my|a|an|the)\s+)?([^.,!?\n]{2,40})/i)?.[1]?.split(/\s+(?:with|using|in|and)\s+/i)[0].trim();
  return what?what.charAt(0).toUpperCase()+what.slice(1):{Website:'Studio North',Game:'Orbit Run',Planner:'Launch board'}[f];
}
const safe=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function ideas(t:string){
  const topic=(t.replace(/^.*?\b(?:for|about|around)\s+/i,'').replace(/[?!]+$/,'').trim().slice(0,72)||'your project');
  return [
    {label:'Interactive showcase',brief:`Build a website for ${topic} with a visual case study, a guided product tour and an interactive pricing estimator.`},
    {label:'Play to learn',brief:`Make a game about ${topic}. Teach through three short challenges with scoring, instant explanations and replay.`},
    {label:'Experiment tracker',brief:`Build an app for ${topic} that tracks hypotheses, evidence and progress. Let me compare attempts and export results.`},
    {label:'Decision simulator',brief:`Build an interactive app for ${topic} with scenario sliders, an accessible comparison chart and a concise explanation of what changed.`}
  ];
}
const base=`*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,sans-serif;background:#101720;color:#f4f6fa}h1,h2,p{margin:0}button,input,select,a{color:inherit;font:inherit}button,a.cta{cursor:pointer;text-decoration:none;border:none;background:var(--accent);color:#111822;font-weight:700;padding:.7em 1.2em;border-radius:30px}button:hover,a:hover{filter:brightness(1.12)}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #fff;outline-offset:4px}small{font:600 11px monospace;letter-spacing:.14em;text-transform:uppercase}input,select{border:1px solid #fff3;border-radius:10px;background:#101720;min-width:0;padding:.7em}header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}main{max-width:1190px;padding:clamp(16px,5vw,66px);margin:auto}h1{font-size:clamp(36px,7vw,89px);letter-spacing:-.06em;line-height:1.06;overflow-wrap:anywhere}p{color:#aebac9}h2{letter-spacing:-.03em}small{color:var(--accent)}`;

function website(title:string,brief:string){
  const food=/cafe|coffee|restaurant|food|bakery/i.test(brief);
  const learn=/learn|educat|school|trad(e|ing)|course|academy/i.test(brief);
  const details=food?['The menu','Our kitchen','Visit us']:learn?['Courses','Practice','Mentorship']:['Selected work','Our process','Collaborate'];
  const blurbs=food?['Seasonal plates, fresh bread and small-batch coffee.','Explore the ingredients and techniques behind the menu.','Plan a visit or request a table for your group.']:learn?['Choose a topic and work through one lesson at a time.','Test a concept with a guided challenge and review your results.','Prepare a question and get feedback on your next experiment.']:['Explore a collection of recent experiments in digital design.','Follow a project from an early sketch to a working prototype.','Describe your project and choose what you want to make first.'];
  return `<style>
  body{background:#10151c}nav{display:flex;gap:24px;font-size:14px}nav a{text-decoration:none}.hero{display:grid;grid-template-columns:1.25fr 1fr;gap:6vw;align-items:center;padding:10vh 0}section p{font-size:17px;margin:1.4em 0 2em;max-width:33em}.art{background:radial-gradient(at top right,#ffffff5c,transparent),var(--accent);border-radius:50% 50% 4px 4px;aspect-ratio:4/5;overflow:hidden;position:relative;isolation:isolate}.art:before{content:'';position:absolute;inset:12% 24% 46%;background:#fff9d9;border-radius:50%}.art i{position:absolute;width:170%;height:130%;background:#101820;border-radius:50%;border-top:2px solid var(--accent);transform:rotate(-24deg);left:-23%}.items{display:grid;grid-template-columns:repeat(3,1fr);gap:2em;padding:24px 0}.items article{border-top:1px solid #fff4;padding:22px 0}.items h2{margin:16px 0 6px}details{padding:20px 0;border-top:1px solid #fff4}summary{cursor:pointer;color:var(--accent)}textarea{width:100%;border:1px solid #677180;background:transparent;color:white;font:inherit;padding:10px}html{scroll-behavior:smooth}@media(max-width:620px){.hero,.items{grid-template-columns:1fr;padding:40px 0}.art{aspect-ratio:2/1;border-radius:10px}.items{gap:0}} </style>
  <main><header><strong>◈ &nbsp; ${title}</strong><nav><a href="#explore">Explore</a><a href="#brief">Get in touch</a></nav></header>
  <section class="hero"><div><small>${food?'Kitchen & coffee':learn?'Learning studio':'Independent studio'}</small><h1>${title}</h1><p>${food?'A quiet table, a hand-picked menu and time to enjoy it.':learn?'Short lessons. Practical experiments. Build a skill you can put to work.':'An open studio for people who turn ideas into tangible work.'}</p><a class="cta" href="#explore">${details[0]} ↘</a></div><div class="art" aria-hidden="true">${Array.from({length:14},(_,i)=>'<i style="top:'+(41+i*3.8)+'%;opacity:'+(0.5+i*.035)+'"></i>').join('')}</div></section>
  <div class="items" id="explore">${details.map((d,i)=>'<article><small>0'+(i+1)+'</small><h2>'+d+'</h2><p>'+blurbs[i]+'</p></article>').join('')}</div>
  <details id="brief"><summary>Prepare a message ↗</summary><label>Your inquiry<textarea rows="4" placeholder="Tell us what you have in mind…"></textarea></label><p>This draft stays on this page. Copy it to your preferred email app.</p></details>
  </main><script>document.querySelector('[href="#brief"]').onclick=()=>document.querySelector('details').open=true</script>`;
}

function board(title:string) {
  return `<style>main{max-width:1040px}.board{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}header{margin:25px 0}form{display:flex;gap:9px;margin:24px 0}form input{flex:1}.column{border-radius:18px;background:#1b2430;padding:16px;min-height:220px}.task{margin-top:14px;border-radius:13px;background:#293645;padding:16px;overflow-wrap:anywhere}.task button{padding:5px 10px;font-size:12px;margin:15px 6px 0 0}.task small{display:block;margin-bottom:10px}.bar{height:7px;background:#334054;border-radius:7px}.bar div{height:100%;background:var(--accent);transition:width .3s;border-radius:7px}@media(max-width:620px){.board{grid-template-columns:1fr}form{flex-wrap:wrap}form input{flex-basis:100%}.column{min-height:70px}}</style>
  <main><small>Project planner</small><header><h1>${title}</h1><span id="count"></span></header><div class="bar"><div id="progress"></div></div>
  <form><input placeholder="What needs doing?" maxlength="110" required aria-label="New task"><select aria-label="Priority"><option>Normal</option><option>Urgent</option><option>Later</option></select><button>Add task</button></form><div class="board"></div><p style="margin-top:20px">Tasks last for this session. Copy the list below to keep your work.</p><details><summary>Text export</summary><pre style="white-space:pre-wrap" id="output"></pre></details></main>
  <script>
  const columns=['To do','In progress','Done'], tasks=[];
  const display=()=>{const done=tasks.filter(x=>x.stage===2).length;
  document.querySelector('#count').textContent=done+' of '+tasks.length+' done';
  document.querySelector('#progress').style.width=(tasks.length?100*done/tasks.length:0)+'%';
  const board=document.querySelector('.board');board.replaceChildren();
  columns.forEach((title,i)=>{const section=document.createElement('div');section.className='column';board.append(section);
  const h=document.createElement('h2');h.textContent=title;section.append(h);
  tasks.filter(x=>x.stage===i).forEach(x=>{const el=document.createElement('article');el.className='task';const tag=document.createElement('small');tag.textContent=x.priority;el.append(tag,x.name,document.createElement('br'));
  for(const step of [-1,1]){if(!columns[i+step])continue;const b=document.createElement('button');b.textContent=step===1?columns[i+1]+' →':'← Back';b.onclick=()=>{x.stage+=step;display()};el.append(b)}section.append(el)})});
  document.querySelector('#output').textContent=tasks.map(x=>columns[x.stage]+' · '+x.priority+' · '+x.name).join('\\n')};
  document.querySelector('form').onsubmit=e=>{e.preventDefault();const input=e.target.querySelector('input');if(!input.value.trim())return;tasks.push({name:input.value.trim(),priority:e.target.querySelector('select').value,stage:0});input.value='';input.focus();display()};display();
  </script>`;
}

function game(title:string) {
  return `<style>body{background:#070c1b;overflow:hidden}main{height:100dvh;display:grid;grid-template-rows:auto 1fr auto;gap:12px;padding:16px;max-width:800px}canvas{width:100%;height:100%;position:absolute;inset:0;touch-action:none}section{position:relative;overflow:hidden;border-radius:18px;border:1px solid #fff2;background:radial-gradient(ellipse at 50% 5%,#2a2463,#0f1733 52%,#080d1e)}aside{position:absolute;inset:0;display:grid;align-content:center;justify-items:center;text-align:center;gap:16px;padding:16px;background:#080c2055}aside[hidden]{display:none}aside p{color:#d1d7eb;font-size:14px;max-width:290px}header button{font-size:12px;padding:6px 12px}header{font-variant-numeric:tabular-nums}footer{display:flex;justify-content:space-between}h1{font-size:clamp(24px,7vw,66px)}</style>
  <main><header><small>Orbit / 01</small><b id="score">0 pts</b><button id="pause" disabled>Pause</button></header>
  <section><canvas aria-label="Orbital arcade game"></canvas><aside><small id="phase">A flight through light</small><h1>${title}</h1><p>Collect luminous orbs and dodge the coral shards. Use the arrow keys or drag your ship.</p><button id="start">Start game</button></aside></section><footer><small>← &nbsp; Move &nbsp; →</small><small id="best">Best · 0</small></footer></main>
  <script>
  const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),panel=document.querySelector('aside'),get=id=>document.getElementById(id);
  let w,h,player=.5,goal=.5,items=[],points=0,best=0,elapsed=0,spawn=0,live=false,prev=0,keys={};
  function resize(){w=canvas.clientWidth;h=canvas.clientHeight;const ratio=Math.min(2,devicePixelRatio);canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)}
  new ResizeObserver(resize).observe(canvas);resize();
  const stars=Array.from({length:120},()=>[Math.random(),Math.random(),Math.random()*1.7+.3]);
  function toggle(){if(get('pause').disabled)return;live=!live;get('pause').textContent=live?'Pause':'Resume';prev=0}
  get('start').onclick=()=>{live=true;items=[];elapsed=0;spawn=0;points=0;prev=0;player=goal=.5;panel.hidden=true;get('pause').disabled=false;get('pause').textContent='Pause';get('score').textContent='0 pts';window.focus()};
  get('pause').onclick=toggle;onkeydown=e=>{keys[e.key]=true;if(e.key==='p'&&!e.repeat)toggle()};onkeyup=e=>keys[e.key]=false;
  onblur=()=>{keys={};if(live)toggle()};
  const aim=e=>{goal=(e.clientX-canvas.getBoundingClientRect().left)/w};canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);aim(e)};canvas.onpointermove=e=>{if(e.buttons||e.pointerType==='touch')aim(e)};
  function draw(now){
    const dt=live&&prev?Math.min(.04,(now-prev)/1000):0;prev=now;elapsed+=dt;
    if(dt){goal+=((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0))*dt*.95;goal=Math.max(.06,Math.min(.94,goal));player+=(goal-player)*(1-Math.exp(-17*dt));spawn-=dt;
    if(spawn<=0){items.push({x:.08+.84*Math.random(),y:-20,bad:Math.random()<.53});spawn=Math.max(.26,.64-elapsed*.01)}}
    const accent=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();ctx.clearRect(0,0,w,h);
    for(const [x,y,r] of stars){ctx.fillStyle='#bdccff99';ctx.fillRect(x*w,(y*h+elapsed*r*39)%h,r,r)}
    for(const obj of items){
      obj.y+=dt*h*(.32+Math.min(.62,elapsed*.009));ctx.save();ctx.translate(obj.x*w,obj.y);ctx.rotate(elapsed*1.9);
      ctx.shadowColor=ctx.fillStyle=obj.bad?'#ff667e':accent;ctx.shadowBlur=17;ctx.beginPath();
      if(obj.bad){ctx.moveTo(0,-15);ctx.lineTo(12,9);ctx.lineTo(-12,9);ctx.closePath()}else{ctx.arc(0,0,8,0,Math.PI*2)}ctx.fill();ctx.restore();
      if(dt&&Math.hypot((obj.x-player)*w,obj.y-h+37)<20){
        if(obj.bad){live=false;get('pause').disabled=true;panel.hidden=false;get('start').textContent='Play again';get('phase').textContent=points+' points · Flight complete';break}
        obj.y=h+60;points+=10;best=Math.max(points,best);get('score').textContent=points+' pts';get('best').textContent='Best · '+best;
      }
    }
    items=items.filter(o=>o.y<h+24);ctx.save();ctx.translate(player*w,h-37);ctx.fillStyle='white';ctx.shadowBlur=18;ctx.shadowColor=accent;ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(13,12);ctx.lineTo(0,7);ctx.lineTo(-13,12);ctx.closePath();ctx.fill();ctx.restore();requestAnimationFrame(draw)
  }requestAnimationFrame(draw);
  </script>`;
}

export function template(f:Format,brief:string){
  const title=titleOf(brief,f), escaped=safe(title);
  const color=colors[themeOf(brief)] || (f==='Game'?colors.mint:f==='Website'?colors.gold:colors.blue);
  const body=f==='Website'?website(escaped,brief):f==='Game'?game(escaped):board(escaped);
  return {title,html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped}</title><style>:root{--accent:${color}}${base}</style></head><body>${body}</body></html>`};
}
export function simpleEdit(html:string,title:string,request:string){
  const theme=themeOf(request);
  let output=html;
  if(theme&&/\b(?:color|colour|accent|theme|make it|change it|restyle)\b/i.test(request))output=html.replace(/--accent:#[\da-f]{6}/i,'--accent:'+colors[theme]);
  const name=/\b(?:rename|title|call it|name it)\b/i.test(request)?request.match(/["“]([^"”\n]{1,60})["”]/)?.[1]:null;
  if(name&&title)output=output.replaceAll('>'+safe(title)+'<',()=> '>'+safe(name)+'<');
  return {title:name&&output.includes('>'+safe(name)+'<')?name:title,html:output};
}
