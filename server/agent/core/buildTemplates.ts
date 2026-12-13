import type { Project } from './buildEngine.js';

/**
 * Deterministic project templates used when no AI model is configured, so a build request still produces a real,
 * working, browser-tested deliverable. They are honest starting points, labelled as templates, not tailored work.
 */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const titleFrom = (req: string, fallback: string) => { const t = req.replace(/^(please\s+)?(build|make|create|design|write)\s+(me\s+)?(an?\s+|the\s+)?/i, '').replace(/[.!?].*$/, '').trim(); return (t ? t[0].toUpperCase() + t.slice(1) : fallback).slice(0, 60); };

function game(title: string): Project {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="style.css"></head>
<body><main><header><h1>${esc(title)}</h1><p>Score <b id="score">0</b> · Lives <b id="lives">3</b> · Level <b id="level">1</b></p></header>
<div class="stage"><canvas id="c" width="480" height="320" aria-label="Game board"></canvas>
<div id="overlay" class="overlay"><p id="msg">Break every brick. Arrow keys, mouse or drag to move.</p><button id="start" type="button">Start</button></div></div>
<p class="help">Space pauses. On a phone, drag anywhere on the board.</p></main><script src="app.js"></script></body></html>`;
  const css = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#1d2b53,#0b0f1e);color:#e8ecff;font:16px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{width:min(96vw,520px);padding:12px}h1{margin:0 0 4px;font-size:clamp(20px,5vw,28px);letter-spacing:.5px}header p{margin:0 0 10px;opacity:.85}
.stage{position:relative}canvas{width:100%;height:auto;display:block;border-radius:12px;background:#0a0d1a;box-shadow:0 10px 40px #0008;touch-action:none}
.overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0a0d1acc;border-radius:12px;text-align:center;padding:16px}.overlay.hidden{display:none}
button{font:inherit;font-weight:700;padding:10px 22px;border:0;border-radius:999px;background:#ffcf33;color:#1a1300;cursor:pointer}button:focus-visible{outline:3px solid #fff;outline-offset:2px}.help{opacity:.7;font-size:14px}`;
  const js = `(function(){var c=document.getElementById('c'),x=c.getContext('2d'),W=c.width,H=c.height,ov=document.getElementById('overlay'),msg=document.getElementById('msg'),btn=document.getElementById('start');
var S={score:0,lives:3,level:1,running:false,paddle:{w:80,x:200},ball:{x:240,y:250,dx:3,dy:-3,r:6},bricks:[]};window.__game=S;
function build(){S.bricks=[];var rows=3+S.level;for(var r=0;r<rows;r++)for(var k=0;k<8;k++)S.bricks.push({x:8+k*58,y:30+r*20,w:52,h:14,alive:true,hue:(r*40+200)%360});}
function hud(){document.getElementById('score').textContent=S.score;document.getElementById('lives').textContent=S.lives;document.getElementById('level').textContent=S.level;}
function resetBall(){var sp=3+S.level*0.6;S.ball.x=S.paddle.x+S.paddle.w/2;S.ball.y=H-40;S.ball.dx=sp*(Math.random()<.5?-1:1);S.ball.dy=-sp;}
function start(){if(S.lives<=0||S.bricks.every(function(b){return!b.alive})){S.score=0;S.lives=3;S.level=1;build();}resetBall();S.running=true;ov.classList.add('hidden');hud();}
function over(t){S.running=false;msg.textContent=t;btn.textContent='Play again';ov.classList.remove('hidden');}
function step(){var b=S.ball,p=S.paddle;b.x+=b.dx;b.y+=b.dy;if(b.x<b.r||b.x>W-b.r)b.dx*=-1;if(b.y<b.r)b.dy*=-1;
if(b.y>H-24-b.r&&b.y<H-14&&b.x>p.x&&b.x<p.x+p.w&&b.dy>0){b.dy*=-1;b.dx+=((b.x-(p.x+p.w/2))/p.w)*3;}
if(b.y>H+b.r){S.lives--;hud();if(S.lives<=0)return over('Game over. Score '+S.score);resetBall();}
for(var i=0;i<S.bricks.length;i++){var k=S.bricks[i];if(k.alive&&b.x>k.x&&b.x<k.x+k.w&&b.y>k.y&&b.y<k.y+k.h){k.alive=false;b.dy*=-1;S.score+=10*S.level;hud();break;}}
if(S.bricks.every(function(k){return!k.alive})){S.level++;build();resetBall();hud();}}
function draw(){x.clearRect(0,0,W,H);S.bricks.forEach(function(k){if(!k.alive)return;x.fillStyle='hsl('+k.hue+',80%,60%)';x.fillRect(k.x,k.y,k.w,k.h);});
x.fillStyle='#ffcf33';x.fillRect(S.paddle.x,H-20,S.paddle.w,8);x.beginPath();x.arc(S.ball.x,S.ball.y,S.ball.r,0,7);x.fillStyle='#fff';x.fill();}
function loop(){if(S.running&&!document.hidden)step();draw();requestAnimationFrame(loop);}
function move(px){var r=c.getBoundingClientRect();S.paddle.x=Math.max(0,Math.min(W-S.paddle.w,(px-r.left)*(W/r.width)-S.paddle.w/2));}
c.addEventListener('mousemove',function(e){move(e.clientX)});c.addEventListener('touchmove',function(e){move(e.touches[0].clientX);e.preventDefault();},{passive:false});
document.addEventListener('keydown',function(e){if(e.key==='ArrowLeft')S.paddle.x=Math.max(0,S.paddle.x-24);if(e.key==='ArrowRight')S.paddle.x=Math.min(W-S.paddle.w,S.paddle.x+24);if(e.key===' '){S.running=!S.running&&ov.classList.contains('hidden');e.preventDefault();}});
btn.addEventListener('click',start);build();hud();loop();})();`;
  return { title, kind: 'game', summary: 'Brick-breaker arcade game (built-in template): keyboard, mouse and touch control, levels, lives and score.', files: [{ path: 'index.html', content: html }, { path: 'style.css', content: css }, { path: 'app.js', content: js }], checks: [
    { name: 'Start button starts the game', js: `document.getElementById('start').click(); await new Promise(r=>setTimeout(r,200)); return window.__game.running===true && document.getElementById('overlay').classList.contains('hidden');` },
    { name: 'Arrow keys move the paddle', js: `const a=window.__game.paddle.x; document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'})); return window.__game.paddle.x<a || a===0;` },
    { name: 'Hitting a brick scores points', js: `const g=window.__game; const k=g.bricks.find(b=>b.alive); g.ball.x=k.x+5; g.ball.y=k.y+5; g.ball.dy=0.1; g.running=true; await new Promise(r=>setTimeout(r,120)); return !k.alive && g.score>0 && document.getElementById('score').textContent===String(g.score);` },
  ] };
}

function tracker(title: string): Project {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="style.css"></head>
<body><main><h1>${esc(title)}</h1><form id="f" autocomplete="off" novalidate><label>Item<input id="name" required maxlength="80" placeholder="e.g. Gold lesson notes"></label>
<label>Amount<input id="amount" type="number" step="0.01" min="0" value="0"></label><label>Category<select id="cat"><option>General</option><option>Work</option><option>Personal</option></select></label>
<button type="submit">Add</button><p id="err" role="alert"></p></form>
<section class="bar"><input id="q" aria-label="Search items" placeholder="Search"><p>Total <b id="total">0.00</b> · <span id="count">0</span> items</p></section>
<ul id="list" aria-live="polite"></ul><p id="empty" class="empty">Nothing here yet. Add your first item above.</p></main><script src="app.js"></script></body></html>`;
  const css = `*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:#1f2430;font:16px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}main{max-width:720px;margin:0 auto;padding:20px}
h1{font-size:clamp(22px,5vw,32px);margin:.2em 0 .6em}form{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:10px;align-items:end;background:#fff;padding:14px;border-radius:14px;box-shadow:0 2px 10px #0001}
label{display:flex;flex-direction:column;font-size:13px;font-weight:600;gap:4px}input,select{font:inherit;padding:9px 10px;border:1px solid #cfc8b8;border-radius:9px;width:100%}
button{font:inherit;font-weight:700;padding:10px 16px;border:0;border-radius:9px;background:#2a5d4f;color:#fff;cursor:pointer}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #e0a526;outline-offset:1px}
#err{grid-column:1/-1;margin:0;color:#b3261e;min-height:1em;font-size:14px}.bar{display:flex;gap:12px;align-items:center;justify-content:space-between;margin:16px 0 8px;flex-wrap:wrap}.bar input{max-width:260px}
ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}li{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#fff;padding:10px 14px;border-radius:12px}li small{opacity:.65}
li button{background:#efe9dc;color:#7a2b1f;padding:6px 10px}.empty{opacity:.7;text-align:center}@media(max-width:560px){form{grid-template-columns:1fr 1fr}form button{grid-column:1/-1}}`;
  const js = `(function(){var K='tracker-items',items=[];try{items=JSON.parse(localStorage.getItem(K)||'[]')}catch(e){items=[]}
function save(){try{localStorage.setItem(K,JSON.stringify(items))}catch(e){}}
function render(){var q=document.getElementById('q').value.trim().toLowerCase(),ul=document.getElementById('list');ul.innerHTML='';var shown=items.filter(function(i){return!q||i.name.toLowerCase().indexOf(q)>=0||i.cat.toLowerCase().indexOf(q)>=0});
shown.forEach(function(i){var li=document.createElement('li');var t=document.createElement('div');t.innerHTML='<b></b><br><small></small>';t.querySelector('b').textContent=i.name;t.querySelector('small').textContent=i.cat+' · '+i.amount.toFixed(2);
var b=document.createElement('button');b.type='button';b.textContent='Remove';b.setAttribute('aria-label','Remove '+i.name);b.onclick=function(){items=items.filter(function(x){return x.id!==i.id});save();render();};li.appendChild(t);li.appendChild(b);ul.appendChild(li);});
document.getElementById('total').textContent=items.reduce(function(s,i){return s+i.amount},0).toFixed(2);document.getElementById('count').textContent=items.length;document.getElementById('empty').style.display=items.length?'none':'block';}
document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();var n=document.getElementById('name').value.trim(),a=parseFloat(document.getElementById('amount').value),err=document.getElementById('err');
if(!n){err.textContent='Give the item a name.';return}if(!isFinite(a)||a<0){err.textContent='Amount must be zero or more.';return}err.textContent='';
items.unshift({id:Date.now()+Math.random(),name:n,amount:Math.round(a*100)/100,cat:document.getElementById('cat').value});save();document.getElementById('name').value='';document.getElementById('amount').value='0';render();});
document.getElementById('q').addEventListener('input',render);render();})();`;
  const add = (n: string, a: string) => `document.getElementById('name').value=${JSON.stringify(n)}; document.getElementById('amount').value=${JSON.stringify(a)}; document.getElementById('f').requestSubmit(); await new Promise(r=>setTimeout(r,100));`;
  return { title, kind: 'app', summary: 'Item tracker (built-in template): add with validation, search, remove, running total, saved in the browser.', files: [{ path: 'index.html', content: html }, { path: 'style.css', content: css }, { path: 'app.js', content: js }], checks: [
    { name: 'Adding an item lists it and updates the total', js: `${add('Alpha', '12.5')} ${add('Beta', '7.25')} return document.querySelectorAll('#list li').length===2 && document.getElementById('total').textContent==='19.75';` },
    { name: 'An empty name is rejected with a message', js: `const n=document.querySelectorAll('#list li').length; ${add('', '3')} return document.querySelectorAll('#list li').length===n && document.getElementById('err').textContent.length>0;` },
    { name: 'Search filters the list', js: `const q=document.getElementById('q'); q.value='alp'; q.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,50)); const ok=[...document.querySelectorAll('#list li b')].every(b=>/alp/i.test(b.textContent)); q.value=''; q.dispatchEvent(new Event('input')); return ok;` },
    { name: 'Remove deletes an item and the total follows', js: `const before=document.querySelectorAll('#list li').length; document.querySelector('#list li button').click(); await new Promise(r=>setTimeout(r,50)); return document.querySelectorAll('#list li').length===before-1;` },
  ] };
}

function website(title: string, req: string): Project {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(req.slice(0, 150))}"><link rel="stylesheet" href="style.css"></head>
<body><header class="nav"><a class="brand" href="#top">${esc(title)}</a><button id="menu" type="button" aria-expanded="false" aria-controls="links">Menu</button><nav id="links"><a href="#features">Features</a><a href="#how">How it works</a><a href="#contact">Contact</a></nav></header>
<main id="top"><section class="hero"><h1>${esc(title)}</h1><p>${esc(req.slice(0, 220))}</p><a class="cta" href="#contact">Get in touch</a></section>
<section id="features" class="grid"><article><h2>Clear</h2><p>Everything important on one page, readable on any screen.</p></article><article><h2>Fast</h2><p>No external requests: the page loads instantly, even offline.</p></article><article><h2>Accessible</h2><p>Keyboard friendly, labelled controls and strong contrast.</p></article></section>
<section id="how"><h2>How it works</h2><ol><li>Tell us what you need.</li><li>We reply with a plan.</li><li>You get the result.</li></ol></section>
<section id="contact"><h2>Contact</h2><form id="form" novalidate><label>Name<input id="cname" required></label><label>Email<input id="cemail" type="email" required></label><label>Message<textarea id="cmsg" rows="4" required></textarea></label><button type="submit">Send</button><p id="status" role="status"></p></form></section></main>
<footer><p>© <span id="y"></span> ${esc(title)}</p></footer><script src="app.js"></script></body></html>`;
  const css = `*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:17px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#18202b;background:#fbfaf7}
.nav{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;background:#fbfaf7ee;backdrop-filter:blur(6px);border-bottom:1px solid #e7e2d6;flex-wrap:wrap}
.brand{font-weight:800;color:#18202b;text-decoration:none}nav{display:flex;gap:18px}nav a{color:#2a4b8d;text-decoration:none;font-weight:600}#menu{display:none;font:inherit;padding:6px 12px;border-radius:8px;border:1px solid #cfc8b8;background:#fff}
main section{max-width:980px;margin:0 auto;padding:48px 20px}.hero{text-align:center;padding-top:80px}.hero h1{font-size:clamp(32px,7vw,58px);line-height:1.1;margin:0 0 16px}.hero p{max-width:640px;margin:0 auto 24px;color:#4a5566}
.cta,button[type=submit]{display:inline-block;background:#2a4b8d;color:#fff;padding:12px 24px;border-radius:999px;font-weight:700;text-decoration:none;border:0;font-size:16px;cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px}.grid article{background:#fff;border:1px solid #ece6d8;border-radius:16px;padding:20px}.grid h2{margin:0 0 6px;font-size:20px}
form{display:grid;gap:12px;max-width:560px}label{display:flex;flex-direction:column;font-weight:600;font-size:14px;gap:4px}input,textarea{font:inherit;padding:10px;border:1px solid #cfc8b8;border-radius:10px;width:100%}
a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #e0a526;outline-offset:2px}#status{min-height:1.4em;margin:0}footer{text-align:center;padding:30px;color:#6b7280}
@media(max-width:640px){#menu{display:block}nav{display:none;width:100%;flex-direction:column;gap:8px}nav.open{display:flex}}`;
  const js = `(function(){document.getElementById('y').textContent=new Date().getFullYear();var m=document.getElementById('menu'),n=document.getElementById('links');
m.addEventListener('click',function(){var o=n.classList.toggle('open');m.setAttribute('aria-expanded',String(o));});
document.getElementById('form').addEventListener('submit',function(e){e.preventDefault();var s=document.getElementById('status'),name=document.getElementById('cname').value.trim(),em=document.getElementById('cemail').value.trim(),msg=document.getElementById('cmsg').value.trim();
if(!name||!msg){s.textContent='Please fill in your name and message.';return}if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(em)){s.textContent='Please enter a valid email address.';return}
s.textContent='Thanks, '+name+'. Your message is ready to send.';e.target.reset();});})();`;
  return { title, kind: 'website', summary: 'One-page responsive website (built-in template): hero, features, steps, validated contact form, mobile menu.', files: [{ path: 'index.html', content: html }, { path: 'style.css', content: css }, { path: 'app.js', content: js }], checks: [
    { name: 'Contact form rejects a bad email', js: `document.getElementById('cname').value='Ali'; document.getElementById('cemail').value='nope'; document.getElementById('cmsg').value='Hi'; document.getElementById('form').requestSubmit(); await new Promise(r=>setTimeout(r,50)); return /valid email/i.test(document.getElementById('status').textContent);` },
    { name: 'Contact form accepts valid input', js: `document.getElementById('cname').value='Ali'; document.getElementById('cemail').value='ali@example.com'; document.getElementById('cmsg').value='Hello'; document.getElementById('form').requestSubmit(); await new Promise(r=>setTimeout(r,50)); return /Thanks, Ali/.test(document.getElementById('status').textContent);` },
    { name: 'Navigation links point at real sections', js: `return [...document.querySelectorAll('nav a')].every(a=>document.querySelector(a.getAttribute('href')));` },
  ] };
}

export function templateFor(req: string): Project {
  if (/\b(game|arcade|breakout|brick|play)\b/i.test(req)) return game(titleFrom(req, 'Brick Breaker'));
  if (/\b(website|landing|homepage|site|portfolio|page)\b/i.test(req)) return website(titleFrom(req, 'My Website'), req);
  return tracker(titleFrom(req, 'Tracker'));
}
