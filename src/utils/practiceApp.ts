/** Produce one self-contained study app. User and model text is always data, never executable. */
export function practiceApp(raw:string) {
  const cards = raw.split(/\r?\n/).map(line=>line.replace(/^[\s#*>-]+/,'').trim())
    .filter(Boolean).slice(0,60).map(line=>{
      const cut=line.indexOf('|');
      return cut>0 ? [line.slice(0,cut).trim(),line.slice(cut+1).trim()] : ['What do you remember from this step?',line];
    });
  if (!cards.length) throw new Error('Write a question and answer first.');
  const data=JSON.stringify(cards).replace(/</g,'\\u003c');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Recall • Study cards</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#e7ede9;color:#143b35;font:17px/1.55 system-ui}main{width:min(580px,82vw);margin:32px 0}article{padding:7%;background:white;border-radius:24px;box-shadow:0 20px 45px #20463712;overflow-wrap:anywhere}header{font-weight:650;letter-spacing:2px;font-size:12px;display:flex;justify-content:space-between}h1{font-size:clamp(24px,5vw,38px);line-height:1.2;letter-spacing:-1px}progress{width:100%;accent-color:#12856f;margin:16px 0 26px}button{border:0;border-radius:24px;padding:13px 22px;background:#145a4d;color:white;font:inherit;cursor:pointer;margin:12px 6px 0 0}#again{background:#e2ebe6;color:#145a4d}</style>'+
    '<main><header>RECALL <span id="count"></span></header><progress id="track"></progress><article aria-live="polite"><h1 id="q"></h1><p id="answer"></p><button id="next">Reveal</button><button id="again" hidden>Try again</button></article></main>'+
    '<script>const cards='+data+';const el=id=>document.getElementById(id);let todo=cards.slice(),shown=false;function render(){const done=cards.length-todo.length;el("track").max=cards.length;el("track").value=done;el("count").textContent=done+" / "+cards.length+" learned";el("q").textContent=todo[0]?.[0]||"Session complete";el("answer").textContent=shown?todo[0][1]:"";el("next").textContent=!todo.length?"Restart":shown?"I know this":"Reveal";el("again").hidden=!shown}el("next").onclick=()=>{if(!todo.length)todo=cards.slice();else if(shown){todo.shift();shown=false}else shown=true;render()};el("again").onclick=()=>{todo.push(todo.shift());shown=false;render()};render()</script></html>';
}
