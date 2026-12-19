const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/PrimeMotion-4gnjwvFp.js","assets/index-SJyQvk1-.js","assets/index-B-JGPd1d.css","assets/three.module-CTG0NgSM.js","assets/pause-CG8wCM3E.js"])))=>i.map(i=>d[i]);
import{l as de,r as l,j as e,c$ as oe,bf as pe,ef as ue,bV as he,x as me,d1 as fe,e$ as ge,f0 as be,eV as ye,f1 as xe,f2 as ve,db as K,f3 as we,R as ae,E as ke,b as je,bs as Ce,bh as Se,d0 as Ee,b4 as Me,d as Pe,b2 as Le,M as Ae,at as Q,f4 as ee,eR as Te,eS as te,f5 as Re,eZ as Ne,f6 as Ie,eY as $e,f7 as De,_ as Oe}from"./index-SJyQvk1-.js";import{L as ze}from"./lightbulb-Bh_5tuq7.js";import{M as Be}from"./monitor-Dd7vFQh1.js";import{C as He}from"./code-xml-BgF6Qsf6.js";/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Ue=[["path",{d:"m15 14 5-5-5-5",key:"12vg1m"}],["path",{d:"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13",key:"6uklza"}]],We=de("redo-2",Ue),ne={"font-size":[8,180],"border-radius":[0,200],padding:[0,96],"letter-spacing":[-5,24],"border-width":[0,20]};function Fe(o){const a=JSON.parse(o.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\x60\x60\x60$/,""));if(!a||typeof a!="object"||Array.isArray(a))throw Error("Expected a style object.");const h={};for(const[i,s]of Object.entries(a))if(typeof s=="string"&&(["color","background-color","border-color"].includes(i)&&/^#[0-9a-f]{6}$/i.test(s)&&(h[i]=s),i==="font-weight"&&/^[1-9]00$/.test(s)&&(h[i]=s),i==="text-align"&&["center","left","right"].includes(s)&&(h[i]=s),Object.hasOwn(ne,i)&&/^-?\d{1,3}px$/.test(s))){const u=parseInt(s),[p,y]=ne[i];u>=p&&u<=y&&(h[i]=s)}if(!Object.keys(h).length)throw Error("No usable styling found. Select a smaller reference or describe the colors and typography.");return h}function re(o,a){const h=Math.min(o.x,a.x),i=Math.min(o.y,a.y);return{x:h,y:i,w:Math.abs(o.x-a.x),h:Math.abs(o.y-a.y)}}function Ve({target:o,brief:a,apply:h}){const i=l.useRef(null),s=l.useRef(null),u=l.useRef(null),p=l.useRef(0),[y,A]=l.useState(null),[P,T]=l.useState(!1),[O,d]=l.useState(!1),[U,k]=l.useState(""),[L,b]=l.useState(""),[R,z]=l.useState(null);function m(){p.current++,z(null),k(""),d(!1)}function w(){var n;(n=s.current)==null||n.getTracks().forEach(r=>r.stop()),s.current=null,i.current&&(i.current.srcObject=null),m(),T(!1),A(null),b(""),u.current=null}l.useEffect(()=>()=>w(),[]),l.useEffect(m,[o,a]);async function x(){w();const n=p.current;try{const r=await navigator.mediaDevices.getDisplayMedia({video:!0,audio:!1});if(!i.current||n!==p.current){r.getTracks().forEach(f=>f.stop());return}s.current=r,r.getVideoTracks()[0].onended=()=>{s.current===r&&w()},i.current.srcObject=r,T(!0),await i.current.play()}catch{w(),k("Screen sharing unavailable or cancelled. Use a desktop browser or describe the style.")}}function C(n){const r=n.currentTarget.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(n.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(n.clientY-r.top)/r.height))}}function j(n){const r=i.current;if(!u.current||!(r!=null&&r.videoWidth)||!n.isPrimary)return;const f=re(u.current,C(n));u.current=null,A(f);const v=f.w*r.videoWidth,N=f.h*r.videoHeight;if(v<10||N<10){k("Drag a larger rectangle.");return}const S=document.createElement("canvas"),E=Math.min(1,960/Math.max(v,N));S.width=Math.round(v*E),S.height=Math.round(N*E),S.getContext("2d").drawImage(r,f.x*r.videoWidth,f.y*r.videoHeight,v,N,0,0,S.width,S.height),b(S.toDataURL("image/jpeg",.84))}async function F(){m();const n=p.current;d(!0);try{const r=await oe("/course-bench",{mode:"style",question:a||"Match this reference",...L?{image:L}:{}});n===p.current&&z(Fe(r.text))}catch(r){n===p.current&&k(r.message||"Try another selection.")}finally{n===p.current&&d(!1)}}return e.jsxs("details",{onToggle:n=>{n.currentTarget.open||w()},children:[e.jsx("summary",{children:"Style from screen or prompt"}),e.jsx("small",{children:"Select a project layer. Describe the change in the command box or share a window and drag over a reference. Only the crop shown below and your instruction go to AI when you choose Suggest style."}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("button",{onClick:P?w:x,children:P?"Stop sharing":"Share reference"}),e.jsx("button",{disabled:O||!o||!L&&!a.trim(),onClick:F,children:O?"Reading style…":"Suggest style"}),L&&e.jsx("button",{onClick:()=>{m(),b(""),A(null)},children:"Clear crop"})]}),e.jsxs("div",{hidden:!P,style:{position:"relative",maxWidth:420,touchAction:"none",cursor:"crosshair"},onPointerDown:n=>{!n.isPrimary||n.button!==0||(m(),b(""),A(null),u.current=C(n),n.currentTarget.setPointerCapture(n.pointerId))},onPointerMove:n=>{u.current&&n.isPrimary&&A(re(u.current,C(n)))},onPointerCancel:()=>{u.current=null,A(null)},onPointerUp:j,children:[e.jsx("video",{muted:!0,playsInline:!0,ref:i,style:{display:"block",width:"100%",height:"auto",maxHeight:"none",pointerEvents:"none"}}),y&&e.jsx("span",{style:{position:"absolute",left:y.x*100+"%",top:y.y*100+"%",width:y.w*100+"%",height:y.h*100+"%",outline:"2px solid cyan",pointerEvents:"none"}})]}),L&&e.jsx("img",{src:L,alt:"Selected reference sent only on request",style:{maxHeight:110,maxWidth:"100%"}}),R&&e.jsxs("div",{children:[e.jsx("small",{children:Object.entries(R).map(([n,r])=>n+" "+r).join(" · ")}),e.jsxs("button",{onClick:()=>{h(R),m()},children:["Apply to ",o]})]}),e.jsx("small",{role:"status",children:U})]})}const qe=`// Runs in the opaque, script-restricted editing frame. Never run project code here.
(() => {
  const send = data => parent.postMessage({channel:'prime-layout', ...data}, '*')
  const parse = html => new DOMParser().parseFromString(html,'text/html')
  let doc, selected, drag, placing=false, layers=[], past=[], future=[], originals, outline
  const name = el => (el.getAttribute('data-layer') || el.getAttribute('aria-label') ||
    el.id || el.getAttribute('alt') || (el.children.length===0 && el.textContent.trim()) ||
    el.classList[0] || el.localName).slice(0,64)
  const box = el => el.getBoundingClientRect()
  function highlight(){
    if(!selected){if(outline)outline.style.display="none";return}
    outline.style.display="block"
    const b=box(selected)
    Object.assign(outline.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'})
  }
  let response, pointed
  function report(message='',html){
    response={message,html}
    highlight()
    send({message,html,marks:lessonMarks(),selected:layers.indexOf(selected),placing,undo:!!past.length,redo:!!future.length})
  }
  function lessonMarks(){
    const marks=[]
    for(const el of document.querySelectorAll('svg[data-lesson] > path[data-layer]')){
      try{
        const mark=JSON.parse(el.parentElement.dataset.lesson)
        const matrix=el.getScreenCTM()
        mark.points=mark.points.map(([a,b])=>{
          const p=new DOMPoint(a,b).matrixTransform(matrix)
          return [Math.round(1000*p.x/innerWidth),Math.round(1000*p.y/innerHeight)]
        })
        marks.push(mark)
      }catch{}
      if(marks.length>=80)break
    }
    return marks
  }
  function ink({mark,d,color,fill}){
    if(document.querySelectorAll('svg[data-lesson]').length>=80){report('Start another board after 80 marks.');return}
    const root=document.createElementNS('http://www.w3.org/2000/svg','svg')
    root.setAttribute('viewBox','0 0 1000 1000')
    root.setAttribute('preserveAspectRatio','none')
    root.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483645'
    root.dataset.lesson=JSON.stringify(mark)
    const el=document.createElementNS(root.namespaceURI,'path')
    const title=mark.tool==='pencil'?'Pencil':mark.tool==='green'?'Green candle':'Red candle'
    el.dataset.layer=title+' '+(1+document.querySelectorAll('svg[data-lesson]').length)
    el.setAttribute('d',d)
    el.style.cssText='pointer-events:visiblePainted;stroke-linecap:round;stroke-linejoin:round;stroke:'+color+';fill:'+fill+';stroke-width:'+(mark.tool==='pencil'?5:2)
    root.append(el)
    const raw=root.cloneNode(true)
    originals.set(el,raw.firstChild)
    const before=snapshot(el)
    document.body.append(root);doc.body.append(raw)
    if(mark.tool==='pencil' && selected && !selected.dataset.layer?.startsWith('Pencil '))pointed=selected
    select(el);commit([before],past,true)
  }
  function mount(html){
    doc=parse(html)
    const copy=doc.cloneNode(true)
    originals=new Map()
    const source=doc.querySelectorAll('*')
    copy.querySelectorAll('*').forEach((el,i)=>originals.set(el,source[i]))
    copy.querySelectorAll('meta,script,link,iframe,object,embed,base,animate,animateMotion,animateTransform,set').forEach(el=>el.remove())
    for(const el of copy.querySelectorAll('*')){
      for(const a of [...el.attributes]){
        if(/^on|^srcdoc$|^autofocus$|^autoplay$|^nonce$/i.test(a.name) ||
            (a.localName==='href' && !a.value.startsWith('#'))) el.removeAttributeNode(a)
      }
    }
    document.documentElement.replaceWith(document.adoptNode(copy.documentElement))
    const css=document.createElement('style')
    css.textContent='*{touch-action:none!important;user-select:none!important;cursor:grab!important;animation:none!important;transition:none!important;scroll-behavior:auto!important}html{scrollbar-width:thin}'
    document.head.append(css)
    outline=document.createElement('div')
    outline.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;outline:2px dashed #08cadd;box-shadow:0 0 0 1px #062139;display:block'
    document.body.append(outline)
    layers=[...document.body.querySelectorAll('[data-layer], [id], h1,h2,h3,p,img,button,canvas,input,section,svg,text')]
      .filter(el=>!el.matches('svg[data-lesson]') && !el.closest('defs,clipPath,mask,pattern,linearGradient,radialGradient') && el.getClientRects().length).slice(0,400)
    list()
    report('Drag a layer, or select it and tap Place to set its center.')
  }
  const list=()=>send({names:layers.map(name)})
  function select(el){
    if(!el?.isConnected || !originals.has(el) || !el.style)return
    selected=el
    if(!layers.includes(el)){layers.push(el);list()}
    placing=false
    report()
  }
  function snapshot(el){
    const raw=originals.get(el)
    return {el,attached:raw.parentElement?.matches('svg[data-lesson]')?raw.isConnected:undefined,style:raw.getAttribute('style'),text:raw.childElementCount?null:raw.textContent}
  }
  function restore(states){
    for(const {el,style,text,attached} of states)for(const node of [el,originals.get(el)]){
      if(attached!==undefined && node.isConnected!==attached){
        if(attached)node.ownerDocument.body.append(node.parentElement)
        else node.parentElement.remove()
        if(node===el){
          if(!attached){layers=layers.filter(x=>x!==el);if(selected===el)selected=null}
          else layers.push(el)
          list()
        }
      }
      if(style===null)node.removeAttribute('style')
      else node.setAttribute('style',style)
      if(text!==null)node.textContent=text
    }
  }
  function commit(before,history,reset=false){
    const html='<!doctype html>\\n'+doc.documentElement.outerHTML
    if(html.length>240000){restore(before);report('File too large. Reduce the HTML before editing.');return}
    if(reset)future=[]
    history.push(before)
    if(history.length>60)history.shift()
    report('Updated · Save version to keep edits.',html)
  }
  function step(from,to){
    const states=from.pop()
    if(!states)return
    const before=states.map(s=>snapshot(s.el))
    restore(states);list();select(states[0].el);commit(before,to)
  }
  function style(el,key,value){
    for(const node of [el,originals.get(el)]) node.style.setProperty(key,value,'important')
  }
  function origin(el){
    const t=getComputedStyle(el).translate
    if(t.includes('%') || t.includes('calc(') || t.split(' ').length>2)throw Error('Use Code for percentage or 3D translations.')
    const [x,y]=t.split(' ').map(parseFloat)
    const p=el.parentElement
    const matrix=el instanceof SVGGraphicsElement && p instanceof SVGGraphicsElement ? p.getScreenCTM()?.inverse():null
    return {el,x:x||0,y:y||0,matrix}
  }
  function move({el,x,y,matrix:m},dx,dy){
    if(getComputedStyle(el).display==='inline' && el instanceof HTMLElement)style(el,'display','inline-block')
    const u=x+(m?dx*m.a+dy*m.c:dx),v=y+(m?dx*m.b+dy*m.d:dy)
    style(el,'translate',u.toFixed(3)+'px '+v.toFixed(3)+'px')
    highlight()
  }
  function appearance(el){
    const b=box(el), css=getComputedStyle(el)
    return JSON.stringify([b.x,b.y,b.width,b.height,css.fill,css.color,el.textContent])
  }
  function verify(el,before){
    const b=box(el)
    if(before===appearance(el)||(!b.width&&!b.height)||b.bottom<0||b.right<0||b.left>innerWidth||b.top>innerHeight||getComputedStyle(el).visibility==='hidden')
      throw Error('No visible change verified. Check the layer, size or position.')
  }
  function verified(id,value){
    const before=doc.documentElement.outerHTML
    response=null
    try{
      if(/^undo$/i.test(value))step(past,future)
      else if(/^redo$/i.test(value))step(future,past)
      else command(value)
      const ok=!!response?.html && before!==doc.documentElement.outerHTML
      const message=ok?'Live edit verified · '+value:response?.message||'No change. Check the selected layer or undo history.'
      send({receipt:{id,ok,message}})
    }catch(e){send({receipt:{id,ok:false,message:e.message}})}
  }
  function command(input){
    const changes=new Map(),previous=selected
    try{
      const label=input.trim().match(/^(?:set (?:the )?text to|change (?:the )?text to|rename (?:it )?to) (.+)$/i)
      if(label){
        if(!selected||selected.children.length||!selected.textContent.trim()||!selected.matches('p,span,b,strong,em,label,h1,h2,h3,h4,h5,h6,button,a,div,li,text,tspan,small')){
          throw Error('Pick an individual text layer first.')
        }
        if(selected.textContent===label[1])throw Error("That text is already displayed.")
        const before=snapshot(selected)
        selected.textContent=originals.get(selected).textContent=label[1]
        list();commit([before],past,true);return
      }
      for(const part of input.trim().replace(/[.!?]+$/,'').split(/\\s+and\\s+|[,;]/i)){
        const atMark=/\\b(?:here|there|to (?:the )?(?:pencil|mark|marked area))$/i.test(part.trim())
        const q=part.replace(/\\b(?:here|there|to (?:the )?(?:pencil|mark|marked area))$/i,'').toLowerCase().trim().replace(/\\b(?:this one|this here|that one|that|here|this element)\\b/g,'it')
        const matches=layers.filter(el=>{
          const n=name(el).toLowerCase()
          return n && (' '+q+' ').includes(' '+n+' ')
        }).sort((a,b)=>name(b).length-name(a).length)
        const el=atMark&&!matches.length&&selected?.dataset.layer?.startsWith('Pencil ')?pointed:matches.includes(selected)&&name(selected)===name(matches[0])?selected:matches[0]||selected
        if(!el?.isConnected || (matches[1] && name(matches[1])===name(el) && selected!==el))throw Error('Select one layer in the preview first.')
        const rest=matches.length?(' '+q+' ').replace(' '+name(el).toLowerCase()+' ',' '):q
        const before=appearance(el)
        if(atMark){
          const last=Array.from(document.querySelectorAll('svg[data-lesson] > path[data-layer^="Pencil "]')).pop()
          if(!last||last===el||! /^(move|place|put|position|shift)( (it|this|the|selected|layer|to))*$/i.test(rest.trim().replace(/\\s+/g,' ')))throw Error('Select the target layer, draw a pencil mark, then say “move it here”.')
          const dest=box(last),b=box(el)
          if(!changes.has(el))changes.set(el,snapshot(el))
          move(origin(el),dest.left+dest.width/2-b.left-b.width/2,dest.top+dest.height/2-b.top-b.height/2)
          verify(el,before);selected=el;continue
        }
        if(!rest.trim().split(/\\s+/).every(word=>/^(?:move|shift|put|place|send|align|the|make|turn|color|paint|change|set|resize|it|this|selected|layer|to|by|on|at|left|right|up|down|top|bottom|center|centre|middle|larger|bigger|smaller|red|green|blue|white|black|gold|yellow|pink|purple|orange|cyan|pixels?|px|#[a-f0-9]{6}|\\d+(?:px)?)$/.test(word))) throw Error('Try “move Moon left”, “up 20 pixels” or “make it larger”.')
        if(!changes.has(el))changes.set(el,snapshot(el))
        selected=el
        const b=box(el),n=rest.match(/\\b(\\d{1,4})(?:px)?\\b/)
        const color=rest.match(/#[a-f0-9]{6}|\\b(red|green|blue|white|black|gold|yellow|pink|purple|orange|cyan)\\b/)
        const amount=n?Number(n[1]):null
        const direction=rest.match(/\\b(left|right|up|down|top|bottom|center|centre|middle)\\b/)
        if(direction){
          if(amount===0)throw Error('Distance is zero. No change made.')
          const dx={left:-(amount??b.left-16),right:amount??innerWidth-b.right-16,center:(innerWidth-b.width)/2-b.left}
          const dy={top:16-b.top,bottom:innerHeight-b.bottom-16,up:-(amount??24),down:amount??24,center:(innerHeight-b.height)/2-b.top}
          const d=direction[1].replace(/centre|middle/,'center')
          move(origin(el),dx[d]||0,dy[d]||0)
        }else if(/\\b(larger|bigger|smaller)\\b/.test(rest)){
          style(el,'transform-origin','center')
          if(el instanceof SVGElement)style(el,'transform-box','fill-box')
          style(el,'scale',String(Math.min(6,Math.max(.1,(parseFloat(getComputedStyle(el).scale)||1)*(rest.includes('smaller')?.8:1.25)))))
        }else if(color){
          if(el.closest('svg[data-lesson]'))throw Error('Use the green or red candle tool to preserve the candle direction.')
          style(el,el instanceof SVGElement?'fill':'color',color[0])
        }
        else throw Error('Specify a direction, size or color.')
        verify(el,before)
      }
      if([...changes.values()].every(s=>originals.get(s.el).getAttribute('style')===s.style))throw Error('No net change. Check the instruction.')
      select(selected);commit([...changes.values()],past,true)
    }catch(e){
      restore([...changes.values()]);selected=previous;report(e.message)
    }
  }
  document.addEventListener('click',e=>e.preventDefault(),true)
  document.addEventListener('pointerdown',e=>{
    if(!doc||!e.isPrimary||e.button!==0)return
    e.preventDefault()
    try{
      if(placing&&selected){
        const b=box(selected),before=snapshot(selected)
        move(origin(selected),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)
        placing=false;commit([before],past,true);return
      }
      const el=e.target.closest('[data-layer]')||e.target.closest('g[id],button,a')||e.target
      if(!originals.has(el)||el===document.body||el===document.documentElement)return
      select(el)
      el.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:origin(el),before:snapshot(el)}
    }catch(e){report(e.message)}
  })
  document.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!drag.moved && Math.hypot(dx,dy)<3)return
    drag.moved=true;move(drag.start,dx,dy)
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
    if(!drag||drag.id!==e.pointerId)return
    if(drag.moved){
      if(type==='pointercancel'){restore([drag.before]);highlight()}
      else commit([drag.before],past,true)
    }
    drag=null
  })
  addEventListener('scroll',highlight,true)
  addEventListener('resize',highlight)
  addEventListener('message',e=>{
    if(e.source!==parent||drag)return
    const {action,value}=e.data||{}
    if(!doc){if(action==='init')mount(value);return}
    if(action==='verified')verified(e.data.id,value)
    if(action==='ink')ink(value)
    if(action==='select')select(layers[value])
    if(action==='place'&&selected){placing=!placing;report(placing?'Tap a destination.':'')}
    if(action==='undo')step(past,future)
    if(action==='redo')step(future,past)
    if(action==='style'&&selected){
      const before=snapshot(selected)
      const svg=selected instanceof SVGElement
      const map={color:'fill','background-color':'fill','border-color':'stroke','border-width':'stroke-width'}
      const entries=Object.entries(value)
      for(const [key,val] of entries){
        if(svg&&key==='background-color'&&value.color)continue
        if(key==='background-color'&&!svg)style(selected,'background-image','none')
        if(key==='border-width'&&!svg)style(selected,'border-style','solid')
        style(selected,svg&&map[key]||key,val)
      }
      commit([before],past,true)
    }
    if(action==='command')command(value)
  })
})()
`,Ge={title:"Blue hour",html:`<!doctype html><html><head><title>Blue hour</title>
<style>body{margin:0;background:#101437}svg{width:100%;height:100vh;display:block}</style></head><body>
<svg viewBox="0 0 900 560" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#11183f"/><stop offset=".55" stop-color="#8266b3"/><stop offset=".8" stop-color="#ffa18c"/><stop offset="1" stop-color="#342962"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="#ed98ac"/><stop offset="1" stop-color="#302d69"/></linearGradient>
</defs>
<rect width="900" height="560" fill="url(#sky)" data-layer="Sky"/>
<g data-layer="Stars" fill="#ffffff">${Array.from({length:48},(o,a)=>'<circle cx="'+a*373%900+'" cy="'+a*67%210+'" r="'+(a%3+.7)/2+'"/>').join("")}</g>
<g data-layer="Moon" fill="#fff7d3"><circle cx="690" cy="128" r="86" opacity=".08"/><circle cx="690" cy="128" r="66" opacity=".13"/><circle cx="690" cy="128" r="51"/></g>
<path data-layer="Ridge" d="M0 286L138 331 289 241 455 329 643 240 748 309 900 212V409H0Z" fill="#524379"/>
<g data-layer="Mountain" fill="#28295a"><path d="M40 394L178 290 216 278 319 139 355 186 390 202 562 394Z"/><path fill="#c4beef" d="M216 278L319 139 355 186 390 202 455 275 353 217 331 232 318 187 268 248 280 219Z"/><path fill="#141c47" d="M319 187L331 232 353 217 455 275 562 394 248 394Z"/></g>
<path data-layer="Lake" d="M0 394H900V560H0Z" fill="url(#water)"/>
<path data-layer="Reflection" stroke="#ffc5af" stroke-width="4" d="M596 400h153m-121 11h98m-135 9h120m-59 18h92m-120 16h93m-42 24h64"/>
<path data-layer="Shore" d="M0 344L262 431 97 463 451 560H0ZM900 325L714 406 844 448 627 560H900Z" fill="#0e1636"/>
</svg></body></html>`};function _e(){const o=crypto.getRandomValues(new Uint32Array(5)).join("-");return`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${o}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'"><script nonce="${o}">${qe}<\/script>`}function Ye({html:o,change:a,revise:h,tool:i}){const[s,u]=l.useState(""),p=l.useRef(null),y=l.useRef(0),[A]=l.useState(_e),P=l.useRef(null),[T,O]=l.useState([]),[d,U]=l.useState({undo:!1,redo:!1,selected:-1,placing:!1,message:""}),[k,L]=l.useState(""),[b,R]=l.useState(!1),z=(T[d.selected]?"Change the layer named "+T[d.selected]+". Preserve the other layers. ":"")+k,m=l.useRef(null),w=(n,r)=>{var f,v;return(v=(f=P.current)==null?void 0:f.contentWindow)==null?void 0:v.postMessage({action:n,value:r},"*")},x=n=>U(r=>({...r,message:n})),C=l.useRef("");C.current=JSON.stringify({selected:T[d.selected]||null,layers:T.slice(0,80),example:s}),l.useLayoutEffect(()=>{const n=ve({read:()=>C.current,apply:r=>new Promise((f,v)=>{var B;const N=(B=P.current)==null?void 0:B.contentWindow;if(!N||p.current)return v(Error("Editor busy or unavailable. Try again."));const S=++y.current,E=setTimeout(()=>{var M;return(M=p.current)==null?void 0:M.finish("Edit unconfirmed. Check the preview before retrying.",!1)},3e3);p.current={id:S,finish:(M,I)=>{clearTimeout(E),p.current=null,I?f(M):(x(M),v(Error(M)))}},N.postMessage({action:"verified",value:r,id:S},"*")})});return()=>{var r;n(),(r=p.current)==null||r.finish("Editor closed before verification.",!1)}},[]),l.useLayoutEffect(()=>{function n(r){var B,M,I;if(!P.current||r.source!==P.current.contentWindow||((B=r.data)==null?void 0:B.channel)!=="prime-layout")return;const{names:f,html:v,marks:N,receipt:S,...E}=r.data;if(S){((M=p.current)==null?void 0:M.id)===S.id&&p.current.finish(S.message,S.ok);return}if(be(N)&&u(ye(N)),f){O(f);return}if(U(E),typeof v=="string")try{a(v)}catch{(I=p.current)==null||I.finish("Project rejected the change. Undo before saving.",!1),x("Could not apply this change. Undo it before saving.")}}return window.addEventListener("message",n),()=>window.removeEventListener("message",n)},[a]),l.useEffect(()=>()=>{const n=m.current;n&&(n.onresult=n.onerror=n.onend=null,n.abort())},[]);function j(n){n.trim()&&xe(n).then(x,r=>x(r.message))}function F(){if(m.current){m.current.abort();return}const n=window.SpeechRecognition||window.webkitSpeechRecognition;if(!n){x("Voice unavailable here. Type a command or drag a layer.");return}try{const r=m.current=new n;r.lang="en-US",r.onresult=f=>{const v=f.results[0][0].transcript;L(v),j(v)},r.onerror=()=>x("Voice stopped. Check microphone access or type a command."),r.onend=()=>{R(!1),m.current=null},r.start(),R(!0)}catch{m.current=null,x("Microphone unavailable. Type a command instead.")}}return e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"pc-layout",children:[e.jsxs("div",{className:"pa-actions",children:[e.jsxs("select",{"aria-label":"Choose layer",value:d.selected,onChange:n=>w("select",Number(n.target.value)),children:[e.jsx("option",{disabled:!0,value:-1,children:"Pick a layer"}),T.map((n,r)=>e.jsx("option",{value:r,children:n},r))]}),e.jsxs("button",{disabled:d.selected<0,"aria-pressed":d.placing,onClick:()=>w("place"),children:[e.jsx(pe,{}),"Place"]}),e.jsx("button",{disabled:!d.undo,"aria-label":"Undo",onClick:()=>w("undo"),children:e.jsx(ue,{})}),e.jsx("button",{disabled:!d.redo,"aria-label":"Redo",onClick:()=>w("redo"),children:e.jsx(We,{})})]}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("input",{"aria-label":"Layout command",placeholder:"Move Moon left and Mountain right",value:k,maxLength:400,onChange:n=>L(n.target.value),onKeyDown:n=>{n.key==="Enter"&&j(k)}}),e.jsxs("button",{title:"Speak a command in English","aria-label":"Voice command","aria-pressed":b,onClick:F,children:[e.jsx(he,{}),b?"Stop":""]}),e.jsx("button",{"aria-label":"Apply command",disabled:!k.trim(),onClick:()=>j(k),children:e.jsx(me,{})}),e.jsx("button",{title:"Copy this instruction into the AI revision brief",disabled:!k.trim(),onClick:()=>h(z),children:"To brief"}),e.jsx("button",{disabled:!k.trim(),title:"Send project source and the instruction for a revised copy",onClick:()=>h(z+(s?`
Preserve this teacher example. `+s:""),!0),children:"AI revision"})]}),e.jsx(Ve,{target:T[d.selected]||"",brief:k,apply:n=>w("style",n)}),e.jsxs("details",{children:[e.jsx("summary",{children:"Commands & tips"}),e.jsx("small",{children:"Drag or pick a layer and tap Place, then its destination. Try “move Moon left and Mountain right”, “up 20 pixels”, “make it larger”, “paint it gold” or select text and say “set text to Welcome”. To point, select a layer, draw with Pencil, then say “move it here”. Voice uses browser speech recognition. For other changes, use To brief then Revise with AI. Scripts pause during editing. Canvas and photos move as one layer."})]}),e.jsx("small",{role:"status",children:i?"Tap or drag to draw. Choose Live edit to move marks.":b?"Listening…":d.message||"Select and drag · Preview to run scripts"})]}),e.jsxs("div",{"data-lesson-geometry":s||void 0,style:{position:"relative",minHeight:240,flex:1},children:[e.jsx("iframe",{style:{position:"absolute",inset:0,height:"100%"},title:"Live layout",ref:P,sandbox:"allow-scripts",referrerPolicy:"no-referrer",srcDoc:A,onLoad:()=>w("init",o)}),i&&e.jsx(fe,{marks:[],tool:i,add:n=>{var r,f;return(f=(r=P.current)==null?void 0:r.contentWindow)==null?void 0:f.postMessage({action:"ink",value:{mark:n,...ge(n)}},"*")}},i)]})]})}const Ze=["Website","Game","Planner"],q={mint:"#69ebc4",teal:"#39e2d1",blue:"#70b2ff",gold:"#ffc760",yellow:"#ffe05f",pink:"#ff9bcc",purple:"#bb99ff",violet:"#bba0ff",orange:"#ff9656",red:"#ff7479",green:"#94ef79"};function se(o){return Object.keys(q).find(a=>new RegExp("\\b"+a+"\\b","i").test(o))||""}function Xe(o){return/\b(?:games?|arcade|racing|platformer|puzzle)\b/i.test(o)?"Game":/\b(?:website|web ?page|landing|site|portfolio|blog)\b/i.test(o)?"Website":"Planner"}function Je(o,a){var s,u,p,y;const h=((s=o.match(/["“]([^"”\n]{1,60})["”]/))==null?void 0:s[1])||((u=o.match(/\b(?:called|named|titled|rename (?:it|the (?:game|app|website)) to)\s+(.{1,60})/i))==null?void 0:u[1]);if(h)return h.split(/\s+(?:and|with|using)\s+/i)[0].trim();const i=(y=(p=o.match(/\b(?:for|about)\s+(?:(?:my|a|an|the)\s+)?([^.,!?\n]{2,40})/i))==null?void 0:p[1])==null?void 0:y.split(/\s+(?:with|using|in|and)\s+/i)[0].trim();return i?i.charAt(0).toUpperCase()+i.slice(1):{Website:"Studio North",Game:"Orbit Run",Planner:"Launch board"}[a]}const Y=o=>o.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");function Ke(o){const a=o.replace(/^.*?\b(?:for|about|around)\s+/i,"").replace(/[?!]+$/,"").trim().slice(0,72)||"your project";return[{label:"Interactive showcase",brief:`Build a website for ${a} with a visual case study, a guided product tour and an interactive pricing estimator.`},{label:"Play to learn",brief:`Make a game about ${a}. Teach through three short challenges with scoring, instant explanations and replay.`},{label:"Experiment tracker",brief:`Build an app for ${a} that tracks hypotheses, evidence and progress. Let me compare attempts and export results.`},{label:"Decision simulator",brief:`Build an interactive app for ${a} with scenario sliders, an accessible comparison chart and a concise explanation of what changed.`}]}const Qe="*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,sans-serif;background:#101720;color:#f4f6fa}h1,h2,p{margin:0}button,input,select,a{color:inherit;font:inherit}button,a.cta{cursor:pointer;text-decoration:none;border:none;background:var(--accent);color:#111822;font-weight:700;padding:.7em 1.2em;border-radius:30px}button:hover,a:hover{filter:brightness(1.12)}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #fff;outline-offset:4px}small{font:600 11px monospace;letter-spacing:.14em;text-transform:uppercase}input,select{border:1px solid #fff3;border-radius:10px;background:#101720;min-width:0;padding:.7em}header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}main{max-width:1190px;padding:clamp(16px,5vw,66px);margin:auto}h1{font-size:clamp(36px,7vw,89px);letter-spacing:-.06em;line-height:1.06;overflow-wrap:anywhere}p{color:#aebac9}h2{letter-spacing:-.03em}small{color:var(--accent)}";function et(o,a){const h=/cafe|coffee|restaurant|food|bakery/i.test(a),i=/learn|educat|school|trad(e|ing)|course|academy/i.test(a),s=h?["The menu","Our kitchen","Visit us"]:i?["Courses","Practice","Mentorship"]:["Selected work","Our process","Collaborate"],u=h?["Seasonal plates, fresh bread and small-batch coffee.","Explore the ingredients and techniques behind the menu.","Plan a visit or request a table for your group."]:i?["Choose a topic and work through one lesson at a time.","Test a concept with a guided challenge and review your results.","Prepare a question and get feedback on your next experiment."]:["Explore a collection of recent experiments in digital design.","Follow a project from an early sketch to a working prototype.","Describe your project and choose what you want to make first."];return`<style>
  body{background:#10151c}nav{display:flex;gap:24px;font-size:14px}nav a{text-decoration:none}.hero{display:grid;grid-template-columns:1.25fr 1fr;gap:6vw;align-items:center;padding:10vh 0}section p{font-size:17px;margin:1.4em 0 2em;max-width:33em}.art{background:radial-gradient(at top right,#ffffff5c,transparent),var(--accent);border-radius:50% 50% 4px 4px;aspect-ratio:4/5;overflow:hidden;position:relative;isolation:isolate}.art:before{content:'';position:absolute;inset:12% 24% 46%;background:#fff9d9;border-radius:50%}.art i{position:absolute;width:170%;height:130%;background:#101820;border-radius:50%;border-top:2px solid var(--accent);transform:rotate(-24deg);left:-23%}.items{display:grid;grid-template-columns:repeat(3,1fr);gap:2em;padding:24px 0}.items article{border-top:1px solid #fff4;padding:22px 0}.items h2{margin:16px 0 6px}details{padding:20px 0;border-top:1px solid #fff4}summary{cursor:pointer;color:var(--accent)}textarea{width:100%;border:1px solid #677180;background:transparent;color:white;font:inherit;padding:10px}html{scroll-behavior:smooth}@media(max-width:620px){.hero,.items{grid-template-columns:1fr;padding:40px 0}.art{aspect-ratio:2/1;border-radius:10px}.items{gap:0}} </style>
  <main><header><strong>◈ &nbsp; ${o}</strong><nav><a href="#explore">Explore</a><a href="#brief">Get in touch</a></nav></header>
  <section class="hero"><div><small>${h?"Kitchen & coffee":i?"Learning studio":"Independent studio"}</small><h1>${o}</h1><p>${h?"A quiet table, a hand-picked menu and time to enjoy it.":i?"Short lessons. Practical experiments. Build a skill you can put to work.":"An open studio for people who turn ideas into tangible work."}</p><a class="cta" href="#explore">${s[0]} ↘</a></div><div class="art" aria-hidden="true">${Array.from({length:14},(p,y)=>'<i style="top:'+(41+y*3.8)+"%;opacity:"+(.5+y*.035)+'"></i>').join("")}</div></section>
  <div class="items" id="explore">${s.map((p,y)=>"<article><small>0"+(y+1)+"</small><h2>"+p+"</h2><p>"+u[y]+"</p></article>").join("")}</div>
  <details id="brief"><summary>Prepare a message ↗</summary><label>Your inquiry<textarea rows="4" placeholder="Tell us what you have in mind…"></textarea></label><p>This draft stays on this page. Copy it to your preferred email app.</p></details>
  </main><script>document.querySelector('[href="#brief"]').onclick=()=>document.querySelector('details').open=true<\/script>`}function tt(o){return`<style>main{max-width:1040px}.board{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}header{margin:25px 0}form{display:flex;gap:9px;margin:24px 0}form input{flex:1}.column{border-radius:18px;background:#1b2430;padding:16px;min-height:220px}.task{margin-top:14px;border-radius:13px;background:#293645;padding:16px;overflow-wrap:anywhere}.task button{padding:5px 10px;font-size:12px;margin:15px 6px 0 0}.task small{display:block;margin-bottom:10px}.bar{height:7px;background:#334054;border-radius:7px}.bar div{height:100%;background:var(--accent);transition:width .3s;border-radius:7px}@media(max-width:620px){.board{grid-template-columns:1fr}form{flex-wrap:wrap}form input{flex-basis:100%}.column{min-height:70px}}</style>
  <main><small>Project planner</small><header><h1>${o}</h1><span id="count"></span></header><div class="bar"><div id="progress"></div></div>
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
  <\/script>`}function nt(o){return`<style>body{background:#070c1b;overflow:hidden}main{height:100dvh;display:grid;grid-template-rows:auto 1fr auto;gap:12px;padding:16px;max-width:800px}canvas{width:100%;height:100%;position:absolute;inset:0;touch-action:none}section{position:relative;overflow:hidden;border-radius:18px;border:1px solid #fff2;background:radial-gradient(ellipse at 50% 5%,#2a2463,#0f1733 52%,#080d1e)}aside{position:absolute;inset:0;display:grid;align-content:center;justify-items:center;text-align:center;gap:16px;padding:16px;background:#080c2055}aside[hidden]{display:none}aside p{color:#d1d7eb;font-size:14px;max-width:290px}header button{font-size:12px;padding:6px 12px}header{font-variant-numeric:tabular-nums}footer{display:flex;justify-content:space-between}h1{font-size:clamp(24px,7vw,66px)}</style>
  <main><header><small>Orbit / 01</small><b id="score">0 pts</b><button id="pause" disabled>Pause</button></header>
  <section><canvas aria-label="Orbital arcade game"></canvas><aside><small id="phase">A flight through light</small><h1>${o}</h1><p>Collect luminous orbs and dodge the coral shards. Use the arrow keys or drag your ship.</p><button id="start">Start game</button></aside></section><footer><small>← &nbsp; Move &nbsp; →</small><small id="best">Best · 0</small></footer></main>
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
  <\/script>`}function rt(o,a){const h=Je(a,o),i=Y(h),s=q[se(a)]||(o==="Game"?q.mint:o==="Website"?q.gold:q.blue),u=o==="Website"?et(i,a):o==="Game"?nt(i):tt(i);return{title:h,html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${i}</title><style>:root{--accent:${s}}${Qe}</style></head><body>${u}</body></html>`}}function ot(o,a,h){var p;const i=se(h);let s=o;i&&/\b(?:color|colour|accent|theme|make it|change it|restyle)\b/i.test(h)&&(s=o.replace(/--accent:#[\da-f]{6}/i,"--accent:"+q[i]));const u=/\b(?:rename|title|call it|name it)\b/i.test(h)?(p=h.match(/["“]([^"”\n]{1,60})["”]/))==null?void 0:p[1]:null;return u&&a&&(s=s.replaceAll(">"+Y(a)+"<",()=>">"+Y(u)+"<")),{title:u&&s.includes(">"+Y(u)+"<")?u:a,html:s}}const at="Local starting point. Use Build with AI to implement your full brief.",st={Website:"Build a website for a creative studio called “Studio North”",Game:"Build a space arcade game called “Orbit Run”",Planner:"Create a task board called “Launch board”"},it=ae.lazy(()=>Oe(()=>import("./PrimeMotion-4gnjwvFp.js"),__vite__mapDeps([0,1,2,3,4])));function ut({request:o,guest:a=!1}){var X;const[h,i]=l.useState(/\b(video|movie|reel|trailer)\b/i.test(o.query||"")&&!o.source),[s,u]=l.useState(o.query||""),[p,y]=l.useState(o.source||""),[A,P]=l.useState(""),[T,O]=l.useState(null),[d,U]=l.useState(null),[k,L]=l.useState(""),[b,R]=l.useState(""),[z,m]=l.useState(""),[w,x]=l.useState(""),[C,j]=l.useState(o.mode==="ideas"?"Ideas":o.mode==="library"?"Versions":"Preview"),[F,n]=l.useState([]),[r,f]=l.useState(!1),[v,N]=l.useState(0),[S,E]=l.useState(o.mode==="edit"),B=l.useRef(null),M=l.useRef(a?"":((X=K())==null?void 0:X.id)||""),I=l.useRef(0),V=t=>{var c;return I.current===t&&(a||M.current===((c=K())==null?void 0:c.id))},G=!!d&&d.html!==k,$=t=>{ee(t.html),U(t),L(t.html),j("Preview"),N(c=>c+1),x("")};async function W(t){if(a){n(c=>[{...t,id:crypto.randomUUID(),user:"guest",at:Date.now()},...c].slice(0,40));return}if(M.current)try{const c=await Re(M.current,t);n(g=>[c,...g].slice(0,40))}catch{x("Could not save locally. Download the project to keep it.")}}async function _(t,c=null,g=++I.current){if(!(!t.trim()||G||b)){if(!p&&!c&&/\b(video|movie|reel|trailer)\b/i.test(t)){i(!0);return}if(/\b(?:wipe|erase|delete|destroy|uninstall|admin(?:istrator)?|passwords?|access tokens?)\b/i.test(t)){x("Project generation cannot operate on admin tools, credentials or destructive commands.");return}R("Designing the project…"),x(""),m("");try{let H=A;if(p&&!H){if(!Ne(p))throw Error("Provide one public YouTube video or use the notes field.");if(R("Reading the video…"),H=await Ie(p,t),!V(g))return;P(H)}R(c?"Revising a copy…":"Writing the application…");const J=a?$e((await oe("/guest-project",{brief:t,html:c==null?void 0:c.html})).text):await De(t,c==null?void 0:c.html,H);if(!V(g)||(c&&await W(c),!V(g)))return;$(J),await W(J),m("AI draft ready. Check it in Preview before use."),E(!0),u("")}catch(H){V(g)&&x((H.message||"The AI service did not respond.")+" The local editor is still available.")}finally{V(g)&&R("")}}}const Z=(t,c)=>{const g=rt(t,c||st[t]);return $(g),m(a?"Local starter. Download to keep it.":at),E(!1),g};l.useEffect(()=>{const t=++I.current;return(async()=>{const c=a?[]:await we(M.current).catch(()=>[]);if(V(t)){if(n(c),o.html)try{$({title:o.title||"Imported project",html:o.html}),O(o.pen||null),j("Live"),E(!0),m("Editing a copy. Save a version to keep it.")}catch(g){x(g.message)}else if(o.mode==="edit"){if(!c[0]){j("Versions"),m("Open an HTML file or create a project first.");return}$(c[0]);const g=ot(c[0].html,c[0].title,s);g.html!==c[0].html?($(g),await W(g),m("Updated the last project. The previous version is still saved."),u("")):m("Review the previous project, then choose Revise with AI to share this copy and apply the change.")}else if(o.mode==="new"&&!h){const g=Xe(s),H=Z(g,s);!p&&/^(?:build|create|make|design|develop) (?:me )?(?:a |an )?(?:simple |basic |space |arcade )?(?:game|website|task board|kanban|planner)(?: (?:named|called) .*)?[.!]?$/i.test(s)?(await W(H),m("Created locally. Select Code to edit it or describe a revision."),E(!0),u("")):await _(s,null,t)}}})(),()=>{I.current++}},[]);const ie=async t=>{if(t.size>5e5){x("Choose an HTML file under 500 KB.");return}try{const c={title:t.name.replace(/\.html?$/i,""),html:await t.text()};$(c),m("Opened a local copy. The original file stays untouched."),E(!0)}catch(c){x(c.message)}},le=async()=>{if(d)try{const t={...d,html:k};$(t),await W(t),E(!0),m("Preview updated. Download to keep a copy.")}catch(t){x(t.message)}},ce=()=>{if(!d)return;const t=document.createElement("a");t.href=URL.createObjectURL(new Blob([te(d.html)],{type:"text/html"})),t.download=(d.title.replace(/[^\p{L}\p{N}-]+/gu,"-").slice(0,70)||"Prime")+".html",t.click(),setTimeout(()=>URL.revokeObjectURL(t.href),3e3)},D=!!b||G;return h?e.jsxs(e.Fragment,{children:[e.jsx("div",{className:"pa-actions",children:e.jsx("button",{onClick:()=>i(!1),children:"Back to projects"})}),e.jsx(ae.Suspense,{fallback:e.jsx("p",{children:"Opening video…"}),children:e.jsx(it,{title:s})})]}):e.jsxs("div",{className:"pc-workbench"+(r?" pc-expanded":""),children:[!r&&e.jsxs("div",{className:"pc-design",children:[e.jsx("small",{className:"pc-kicker",children:"01 / DESIGN BRIEF"}),e.jsx("div",{className:"pa-actions",children:e.jsx("button",{disabled:!!b,onClick:()=>i(!0),children:"Create a video"})}),e.jsxs("label",{children:["What should Prime build or change?",e.jsx("textarea",{rows:4,maxLength:1400,value:s,disabled:!!b,placeholder:"A learning game with timed challenges and a score board…",onChange:t=>u(t.target.value)})]}),e.jsxs("div",{className:"pa-actions",children:[e.jsxs("button",{disabled:D||!s.trim(),onClick:()=>void _(s),children:[e.jsx(ke,{}),"Build with AI"]}),d&&e.jsx("button",{disabled:D||!s.trim(),"aria-pressed":S,onClick:()=>void _(s,d),children:"Revise with AI"}),e.jsxs("button",{disabled:D,onClick:()=>j("Ideas"),children:[e.jsx(ze,{}),"Ideas"]}),b&&e.jsx("button",{onClick:()=>{I.current++,R(""),m("Stopped waiting. Your preview is unchanged.")},children:"Cancel"})]}),!a&&e.jsxs("details",{open:!!o.source||!!A,children:[e.jsx("summary",{children:"Reference video or notes"}),e.jsxs("label",{children:["Public YouTube video",e.jsx("input",{value:p,disabled:!!b,onChange:t=>{y(t.target.value)},placeholder:"https://youtu.be/…"})]}),e.jsxs("label",{children:["Reference notes",e.jsx("textarea",{rows:5,disabled:!!b,value:A,onChange:t=>P(t.target.value),maxLength:1e4})]}),e.jsx("p",{children:"Notes take priority. Clear them to analyze a new video."})]}),a?e.jsx("p",{children:"Guest AI receives the brief and any code you choose to revise. Keep secrets out. Download before leaving Projects."}):e.jsx("p",{children:"AI uses your brief, reference and, for revisions, current code. Keep secrets out. Local tools work without an AI request."}),e.jsx("small",{className:"pc-kicker",children:"02 / LOCAL STARTERS"}),e.jsx("div",{className:"pc-templates",children:Ze.map((t,c)=>e.jsxs("button",{disabled:D,onClick:()=>{const g=Z(t,s);W(g)},children:[e.jsx("span",{children:["◒","✧","▥"][c]}),t]},t))}),e.jsx("input",{ref:B,hidden:!0,type:"file",accept:".html,.htm,text/html",onChange:t=>{var g;const c=(g=t.target.files)==null?void 0:g[0];c&&ie(c),t.target.value=""}}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("button",{disabled:D,onClick:()=>{$(Ge),j("Live")},children:"Moon & mountain"}),e.jsxs("button",{disabled:D,onClick:()=>{var t;return(t=B.current)==null?void 0:t.click()},children:[e.jsx(je,{}),"Open HTML"]}),e.jsxs("button",{disabled:D,onClick:()=>j("Versions"),children:[e.jsx(Ce,{}),"Versions"]})]}),b&&e.jsxs("p",{role:"status",children:[e.jsx(Se,{className:"animate-spin",size:16}),b]}),z&&e.jsx("p",{children:z}),w&&e.jsx("p",{role:"alert",children:w})]}),e.jsxs("div",{className:"pc-preview",children:[e.jsxs("div",{className:"pa-actions",children:[e.jsxs("button",{disabled:!d||G,"aria-pressed":C==="Preview",onClick:()=>j("Preview"),children:[e.jsx(Be,{}),"Preview"]}),e.jsx("button",{disabled:!d||D,"aria-pressed":C==="Live",onClick:()=>{O(null),j("Live")},children:"Live edit"}),e.jsx(Ee,{disabled:D,tool:C==="Live"?T:null,choose:t=>{d||$({title:"Candle lesson",html:"<!doctype html><html><head><title>Candle lesson</title><style>body{margin:0;background-color:#101b30;background-image:linear-gradient(#ffffff10 1px, transparent 1px),linear-gradient(90deg,#ffffff10 1px,transparent 1px);background-size:32px 32px}</style></head><body></body></html>"}),O(t),j("Live")}}),e.jsxs("button",{disabled:!d,"aria-pressed":C==="Code",onClick:()=>j("Code"),children:[e.jsx(He,{}),"Code"]}),d&&e.jsxs(e.Fragment,{children:[e.jsx("button",{disabled:!!b,onClick:()=>{C==="Live"&&d?(W(d),m(a?"Temporary version. Download to keep it.":"Saving a local version.")):le()},children:G?e.jsxs(e.Fragment,{children:[e.jsx(Me,{}),"Run & save"]}):e.jsxs(e.Fragment,{children:[e.jsx(Pe,{}),"Save version"]})}),e.jsx("button",{"aria-label":"Download HTML",title:"Download HTML",disabled:G,onClick:ce,children:e.jsx(Le,{})}),e.jsxs("button",{"aria-label":r?"Show project controls":"Expand preview",onClick:()=>f(!r),children:[e.jsx(Ae,{}),r?"Back":""]})]})]}),C==="Ideas"?e.jsxs("div",{className:"pc-options",children:[e.jsx("h3",{children:"Four directions"}),e.jsx("p",{children:"Choose a brief to customize. Choose Build to get started."}),Ke(s).map(t=>e.jsxs("button",{onClick:()=>{u(t.brief),j("Preview")},children:[e.jsx(Q,{size:17}),e.jsx("b",{children:t.label}),t.brief]},t.label))]}):C==="Versions"?e.jsxs("div",{className:"pc-options",children:[e.jsx("h3",{children:"Your versions"}),e.jsx("p",{children:a?"Temporary versions in this view. Download to keep them.":"Most recent 40 saves on this account in this browser."}),!F.length&&e.jsx("p",{children:"No saved work yet. Import HTML or choose a starter."}),F.map(t=>e.jsxs("button",{onClick:()=>{$(t),E(!0),m("Opened a saved version. Edits are saved as new copies.")},children:[e.jsx(Q,{size:17}),e.jsx("b",{children:t.title}),new Date(t.at).toLocaleString()]},t.id))]}):C==="Code"?e.jsx("textarea",{"aria-label":"Project code",className:"pc-source",spellCheck:!1,disabled:!!b,value:k,onChange:t=>L(t.target.value)}):C==="Live"&&d&&!b?e.jsx(Ye,{tool:T,html:d.html,change:t=>{ee(t),U({...d,html:t}),L(t),x("")},revise:(t,c)=>{if(f(!1),u(t),c){_(t,d);return}E(!0),m("Review your instruction, then choose Revise with AI.")}},v):d?e.jsx("iframe",{title:"Project preview",sandbox:Te,referrerPolicy:"no-referrer",srcDoc:te(d.html)},v):e.jsxs("div",{className:"pc-blank",children:[e.jsx("div",{children:"✧"}),e.jsx("h3",{children:"From an idea to a working preview"}),e.jsx("p",{children:"Describe your project, import a file or try a starter."})]}),r&&w&&e.jsx("p",{role:"alert",children:w})]})]})}export{ut as default};
