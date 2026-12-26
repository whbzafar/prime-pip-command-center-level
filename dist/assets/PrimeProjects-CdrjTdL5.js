import{r as o,j as e}from"./react-runtime-C9Lq1qCu.js";import{a as oe,g as se,v as ie,d as ae,I as le}from"./LessonInk-CqWNvfMn.js";import{b as ce,c as de}from"./liveEditBridge-BbGteQX1.js";import{agentApi as ee}from"./agentCloud-1rhE8HPg.js";import{k as ue,bz as he,aD as pe,A as me,g as Z,S as fe,aF as ge,av as ye,bq as be,m as ve,D as xe}from"./index-C2iNIuKk.js";import{U as we}from"./undo-2-BWnF3lI8.js";import{s as ke,f as je,i as Ce,t as Se,c as Ee}from"./projectTemplates-D8Ylk-NV.js";import{h as Me,c as J,a as Le,p as X,s as Pe,v as Ae,b as Re,d as Te}from"./projectFiles-CP9dsFe-.js";import{y as Ne}from"./primeVideo-CCUFn-nf.js";import{L as Ie}from"./lightbulb-Iu6re57n.js";import{H as De}from"./history-DlRa3msa.js";import{M as He}from"./monitor-DXAwnQ0w.js";import{C as Oe}from"./code-xml-BAmZhm_B.js";import{M as Ue}from"./maximize-2-DbRL4Lw9.js";import{A as K}from"./arrow-up-right-DkxtxP0z.js";/**
 * @license lucide-react v0.546.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const $e=[["path",{d:"m15 14 5-5-5-5",key:"12vg1m"}],["path",{d:"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13",key:"6uklza"}]],We=ue("redo-2",$e),_={"font-size":[8,180],"border-radius":[0,200],padding:[0,96],"letter-spacing":[-5,24],"border-width":[0,20]};function Fe(c){const a=JSON.parse(c.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\x60\x60\x60$/,""));if(!a||typeof a!="object"||Array.isArray(a))throw Error("Expected a style object.");const d={};for(const[l,u]of Object.entries(a))if(typeof u=="string"&&(["color","background-color","border-color"].includes(l)&&/^#[0-9a-f]{6}$/i.test(u)&&(d[l]=u),l==="font-weight"&&/^[1-9]00$/.test(u)&&(d[l]=u),l==="text-align"&&["center","left","right"].includes(u)&&(d[l]=u),Object.hasOwn(_,l)&&/^-?\d{1,3}px$/.test(u))){const S=parseInt(u),[g,L]=_[l];S>=g&&S<=L&&(d[l]=u)}if(!Object.keys(d).length)throw Error("No usable styling found. Select a smaller reference or describe the colors and typography.");return d}function Q(c,a){const d=Math.min(c.x,a.x),l=Math.min(c.y,a.y);return{x:d,y:l,w:Math.abs(c.x-a.x),h:Math.abs(c.y-a.y)}}function Ve({target:c,brief:a,apply:d}){const l=o.useRef(null),u=o.useRef(null),S=o.useRef(null),g=o.useRef(0),[L,P]=o.useState(null),[M,i]=o.useState(!1),[V,w]=o.useState(!1),[W,h]=o.useState(""),[E,A]=o.useState(""),[b,N]=o.useState(null);function p(){g.current++,N(null),h(""),w(!1)}function m(){var n;(n=u.current)==null||n.getTracks().forEach(r=>r.stop()),u.current=null,l.current&&(l.current.srcObject=null),p(),i(!1),P(null),A(""),S.current=null}o.useEffect(()=>()=>m(),[]),o.useEffect(p,[c,a]);async function v(){m();const n=g.current;try{const r=await navigator.mediaDevices.getDisplayMedia({video:!0,audio:!1});if(!l.current||n!==g.current){r.getTracks().forEach(y=>y.stop());return}u.current=r,r.getVideoTracks()[0].onended=()=>{u.current===r&&m()},l.current.srcObject=r,i(!0),await l.current.play()}catch{m(),h("Screen sharing unavailable or cancelled. Use a desktop browser or describe the style.")}}function O(n){const r=n.currentTarget.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(n.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(n.clientY-r.top)/r.height))}}function U(n){const r=l.current;if(!S.current||!(r!=null&&r.videoWidth)||!n.isPrimary)return;const y=Q(S.current,O(n));S.current=null,P(y);const k=y.w*r.videoWidth,x=y.h*r.videoHeight;if(k<10||x<10){h("Drag a larger rectangle.");return}const j=document.createElement("canvas"),R=Math.min(1,960/Math.max(k,x));j.width=Math.round(k*R),j.height=Math.round(x*R),j.getContext("2d").drawImage(r,y.x*r.videoWidth,y.y*r.videoHeight,k,x,0,0,j.width,j.height),A(j.toDataURL("image/jpeg",.84))}async function I(){p();const n=g.current;w(!0);try{const r=await ee("/course-bench",{mode:"style",question:a||"Match this reference",...E?{image:E}:{}});n===g.current&&N(Fe(r.text))}catch(r){n===g.current&&h(r.message||"Try another selection.")}finally{n===g.current&&w(!1)}}return e.jsxs("details",{onToggle:n=>{n.currentTarget.open||m()},children:[e.jsx("summary",{children:"Style from screen or prompt"}),e.jsx("small",{children:"Select a project layer. Describe the change in the command box or share a window and drag over a reference. Only the crop shown below and your instruction go to AI when you choose Suggest style."}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("button",{onClick:M?m:v,children:M?"Stop sharing":"Share reference"}),e.jsx("button",{disabled:V||!c||!E&&!a.trim(),onClick:I,children:V?"Reading style…":"Suggest style"}),E&&e.jsx("button",{onClick:()=>{p(),A(""),P(null)},children:"Clear crop"})]}),e.jsxs("div",{hidden:!M,style:{position:"relative",maxWidth:420,touchAction:"none",cursor:"crosshair"},onPointerDown:n=>{!n.isPrimary||n.button!==0||(p(),A(""),P(null),S.current=O(n),n.currentTarget.setPointerCapture(n.pointerId))},onPointerMove:n=>{S.current&&n.isPrimary&&P(Q(S.current,O(n)))},onPointerCancel:()=>{S.current=null,P(null)},onPointerUp:U,children:[e.jsx("video",{muted:!0,playsInline:!0,ref:l,style:{display:"block",width:"100%",height:"auto",maxHeight:"none",pointerEvents:"none"}}),L&&e.jsx("span",{style:{position:"absolute",left:L.x*100+"%",top:L.y*100+"%",width:L.w*100+"%",height:L.h*100+"%",outline:"2px solid cyan",pointerEvents:"none"}})]}),E&&e.jsx("img",{src:E,alt:"Selected reference sent only on request",style:{maxHeight:110,maxWidth:"100%"}}),b&&e.jsxs("div",{children:[e.jsx("small",{children:Object.entries(b).map(([n,r])=>n+" "+r).join(" · ")}),e.jsxs("button",{onClick:()=>{d(b),p()},children:["Apply to ",c]})]}),e.jsx("small",{role:"status",children:W})]})}const ze=`// Runs in the opaque, script-restricted editing frame. Never run project code here.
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
`,Be={title:"Blue hour",html:`<!doctype html><html><head><title>Blue hour</title>
<style>body{margin:0;background:#101437}svg{width:100%;height:100vh;display:block}</style></head><body>
<svg viewBox="0 0 900 560" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#11183f"/><stop offset=".55" stop-color="#8266b3"/><stop offset=".8" stop-color="#ffa18c"/><stop offset="1" stop-color="#342962"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="#ed98ac"/><stop offset="1" stop-color="#302d69"/></linearGradient>
</defs>
<rect width="900" height="560" fill="url(#sky)" data-layer="Sky"/>
<g data-layer="Stars" fill="#ffffff">${Array.from({length:48},(c,a)=>'<circle cx="'+a*373%900+'" cy="'+a*67%210+'" r="'+(a%3+.7)/2+'"/>').join("")}</g>
<g data-layer="Moon" fill="#fff7d3"><circle cx="690" cy="128" r="86" opacity=".08"/><circle cx="690" cy="128" r="66" opacity=".13"/><circle cx="690" cy="128" r="51"/></g>
<path data-layer="Ridge" d="M0 286L138 331 289 241 455 329 643 240 748 309 900 212V409H0Z" fill="#524379"/>
<g data-layer="Mountain" fill="#28295a"><path d="M40 394L178 290 216 278 319 139 355 186 390 202 562 394Z"/><path fill="#c4beef" d="M216 278L319 139 355 186 390 202 455 275 353 217 331 232 318 187 268 248 280 219Z"/><path fill="#141c47" d="M319 187L331 232 353 217 455 275 562 394 248 394Z"/></g>
<path data-layer="Lake" d="M0 394H900V560H0Z" fill="url(#water)"/>
<path data-layer="Reflection" stroke="#ffc5af" stroke-width="4" d="M596 400h153m-121 11h98m-135 9h120m-59 18h92m-120 16h93m-42 24h64"/>
<path data-layer="Shore" d="M0 344L262 431 97 463 451 560H0ZM900 325L714 406 844 448 627 560H900Z" fill="#0e1636"/>
</svg></body></html>`};function Ge(){const c=crypto.getRandomValues(new Uint32Array(5)).join("-");return`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${c}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'"><script nonce="${c}">${ze}<\/script>`}function qe({html:c,change:a,revise:d,tool:l}){const[u,S]=o.useState(""),g=o.useRef(null),L=o.useRef(0),[P]=o.useState(Ge),M=o.useRef(null),[i,V]=o.useState([]),[w,W]=o.useState({undo:!1,redo:!1,selected:-1,placing:!1,message:""}),[h,E]=o.useState(""),[A,b]=o.useState(!1),N=(i[w.selected]?"Change the layer named "+i[w.selected]+". Preserve the other layers. ":"")+h,p=o.useRef(null),m=(n,r)=>{var y,k;return(k=(y=M.current)==null?void 0:y.contentWindow)==null?void 0:k.postMessage({action:n,value:r},"*")},v=n=>W(r=>({...r,message:n})),O=o.useRef("");O.current=JSON.stringify({selected:i[w.selected]||null,layers:i.slice(0,80),example:u}),o.useLayoutEffect(()=>{const n=de({read:()=>O.current,apply:r=>new Promise((y,k)=>{var T;const x=(T=M.current)==null?void 0:T.contentWindow;if(!x||g.current)return k(Error("Editor busy or unavailable. Try again."));const j=++L.current,R=setTimeout(()=>{var C;return(C=g.current)==null?void 0:C.finish("Edit unconfirmed. Check the preview before retrying.",!1)},3e3);g.current={id:j,finish:(C,D)=>{clearTimeout(R),g.current=null,D?y(C):(v(C),k(Error(C)))}},x.postMessage({action:"verified",value:r,id:j},"*")})});return()=>{var r;n(),(r=g.current)==null||r.finish("Editor closed before verification.",!1)}},[]),o.useLayoutEffect(()=>{function n(r){var T,C,D;if(!M.current||r.source!==M.current.contentWindow||((T=r.data)==null?void 0:T.channel)!=="prime-layout")return;const{names:y,html:k,marks:x,receipt:j,...R}=r.data;if(j){((C=g.current)==null?void 0:C.id)===j.id&&g.current.finish(j.message,j.ok);return}if(ie(x)&&S(ae(x)),y){V(y);return}if(W(R),typeof k=="string")try{a(k)}catch{(D=g.current)==null||D.finish("Project rejected the change. Undo before saving.",!1),v("Could not apply this change. Undo it before saving.")}}return window.addEventListener("message",n),()=>window.removeEventListener("message",n)},[a]),o.useEffect(()=>()=>{const n=p.current;n&&(n.onresult=n.onerror=n.onend=null,n.abort())},[]);function U(n){n.trim()&&ce(n).then(v,r=>v(r.message))}function I(){if(p.current){p.current.abort();return}const n=window.SpeechRecognition||window.webkitSpeechRecognition;if(!n){v("Voice unavailable here. Type a command or drag a layer.");return}try{const r=p.current=new n;r.lang="en-US",r.onresult=y=>{const k=y.results[0][0].transcript;E(k),U(k)},r.onerror=()=>v("Voice stopped. Check microphone access or type a command."),r.onend=()=>{b(!1),p.current=null},r.start(),b(!0)}catch{p.current=null,v("Microphone unavailable. Type a command instead.")}}return e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"pc-layout",children:[e.jsxs("div",{className:"pa-actions",children:[e.jsxs("select",{"aria-label":"Choose layer",value:w.selected,onChange:n=>m("select",Number(n.target.value)),children:[e.jsx("option",{disabled:!0,value:-1,children:"Pick a layer"}),i.map((n,r)=>e.jsx("option",{value:r,children:n},r))]}),e.jsxs("button",{disabled:w.selected<0,"aria-pressed":w.placing,onClick:()=>m("place"),children:[e.jsx(he,{}),"Place"]}),e.jsx("button",{disabled:!w.undo,"aria-label":"Undo",onClick:()=>m("undo"),children:e.jsx(we,{})}),e.jsx("button",{disabled:!w.redo,"aria-label":"Redo",onClick:()=>m("redo"),children:e.jsx(We,{})})]}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("input",{"aria-label":"Layout command",placeholder:"Move Moon left and Mountain right",value:h,maxLength:400,onChange:n=>E(n.target.value),onKeyDown:n=>{n.key==="Enter"&&U(h)}}),e.jsxs("button",{title:"Speak a command in English","aria-label":"Voice command","aria-pressed":A,onClick:I,children:[e.jsx(pe,{}),A?"Stop":""]}),e.jsx("button",{"aria-label":"Apply command",disabled:!h.trim(),onClick:()=>U(h),children:e.jsx(me,{})}),e.jsx("button",{title:"Copy this instruction into the AI revision brief",disabled:!h.trim(),onClick:()=>d(N),children:"To brief"}),e.jsx("button",{disabled:!h.trim(),title:"Send project source and the instruction for a revised copy",onClick:()=>d(N+(u?`
Preserve this teacher example. `+u:""),!0),children:"AI revision"})]}),e.jsx(Ve,{target:i[w.selected]||"",brief:h,apply:n=>m("style",n)}),e.jsxs("details",{children:[e.jsx("summary",{children:"Commands & tips"}),e.jsx("small",{children:"Drag or pick a layer and tap Place, then its destination. Try “move Moon left and Mountain right”, “up 20 pixels”, “make it larger”, “paint it gold” or select text and say “set text to Welcome”. To point, select a layer, draw with Pencil, then say “move it here”. Voice uses browser speech recognition. For other changes, use To brief then Revise with AI. Scripts pause during editing. Canvas and photos move as one layer."})]}),e.jsx("small",{role:"status",children:l?"Tap or drag to draw. Choose Live edit to move marks.":A?"Listening…":w.message||"Select and drag · Preview to run scripts"})]}),e.jsxs("div",{"data-lesson-geometry":u||void 0,style:{position:"relative",minHeight:240,flex:1},children:[e.jsx("iframe",{style:{position:"absolute",inset:0,height:"100%"},title:"Live layout",ref:M,sandbox:"allow-scripts",referrerPolicy:"no-referrer",srcDoc:P,onLoad:()=>m("init",c)}),l&&e.jsx(oe,{marks:[],tool:l,add:n=>{var r,y;return(y=(r=M.current)==null?void 0:r.contentWindow)==null?void 0:y.postMessage({action:"ink",value:{mark:n,...se(n)}},"*")}},l)]})]})}const Ye="Local starting point. Use Build with AI to implement your full brief.",Ze={Website:"Build a website for a creative studio called “Studio North”",Game:"Build a space arcade game called “Orbit Run”",Planner:"Create a task board called “Launch board”"};function dt({request:c,guest:a=!1}){var q;const[d,l]=o.useState(c.query||""),[u,S]=o.useState(c.source||""),[g,L]=o.useState(""),[P,M]=o.useState(null),[i,V]=o.useState(null),[w,W]=o.useState(""),[h,E]=o.useState(""),[A,b]=o.useState(""),[N,p]=o.useState(""),[m,v]=o.useState(c.mode==="ideas"?"Ideas":c.mode==="library"?"Versions":"Preview"),[O,U]=o.useState([]),[I,n]=o.useState(!1),[r,y]=o.useState(0),[k,x]=o.useState(c.mode==="edit"),j=o.useRef(null),R=o.useRef(a?"":((q=Z())==null?void 0:q.id)||""),T=o.useRef(0),C=t=>{var s;return T.current===t&&(a||R.current===((s=Z())==null?void 0:s.id))},D=!!i&&i.html!==w,H=t=>{J(t.html),V(t),W(t.html),v("Preview"),y(s=>s+1),p("")};async function z(t){if(a){U(s=>[{...t,id:crypto.randomUUID(),user:"guest",at:Date.now()},...s].slice(0,40));return}if(R.current)try{const s=await Pe(R.current,t);U(f=>[s,...f].slice(0,40))}catch{p("Could not save locally. Download the project to keep it.")}}async function B(t,s=null,f=++T.current){if(!(!t.trim()||D||h)){if(/\b(?:wipe|erase|delete|destroy|uninstall|admin(?:istrator)?|passwords?|access tokens?)\b/i.test(t)){p("Project generation cannot operate on admin tools, credentials or destructive commands.");return}E("Designing the project…"),p(""),b("");try{let F=g;if(u&&!F){if(!Ne(u))throw Error("Provide one public YouTube video or use the notes field.");if(E("Reading the video…"),F=await Ae(u,t),!C(f))return;L(F)}E(s?"Revising a copy…":"Writing the application…");const Y=a?Re((await ee("/guest-project",{brief:t,html:s==null?void 0:s.html})).text):await Te(t,s==null?void 0:s.html,F);if(!C(f)||(s&&await z(s),!C(f)))return;H(Y),await z(Y),b("AI draft ready. Check it in Preview before use."),x(!0),l("")}catch(F){C(f)&&p((F.message||"The AI service did not respond.")+" The local editor is still available.")}finally{C(f)&&E("")}}}const G=(t,s)=>{const f=Se(t,s||Ze[t]);return H(f),b(a?"Local starter. Download to keep it.":Ye),x(!1),f};o.useEffect(()=>{const t=++T.current;return(async()=>{const s=a?[]:await Me(R.current).catch(()=>[]);if(C(t)){if(U(s),c.html)try{H({title:c.title||"Imported project",html:c.html}),M(c.pen||null),v("Live"),x(!0),b("Editing a copy. Save a version to keep it.")}catch(f){p(f.message)}else if(c.mode==="edit"){if(!s[0]){v("Versions"),b("Open an HTML file or create a project first.");return}H(s[0]);const f=ke(s[0].html,s[0].title,d);f.html!==s[0].html?(H(f),await z(f),b("Updated the last project. The previous version is still saved."),l("")):b("Review the previous project, then choose Revise with AI to share this copy and apply the change.")}else if(c.mode==="new"){const f=Ee(d),F=G(f,d);!u&&/^(?:build|create|make|design|develop) (?:me )?(?:a |an )?(?:simple |basic |space |arcade )?(?:game|website|task board|kanban|planner)(?: (?:named|called) .*)?[.!]?$/i.test(d)?(await z(F),b("Created locally. Select Code to edit it or describe a revision."),x(!0),l("")):await B(d,null,t)}}})(),()=>{T.current++}},[]);const te=async t=>{if(t.size>5e5){p("Choose an HTML file under 500 KB.");return}try{const s={title:t.name.replace(/\.html?$/i,""),html:await t.text()};H(s),b("Opened a local copy. The original file stays untouched."),x(!0)}catch(s){p(s.message)}},ne=async()=>{if(i)try{const t={...i,html:w};H(t),await z(t),x(!0),b("Preview updated. Download to keep a copy.")}catch(t){p(t.message)}},re=()=>{if(!i)return;const t=document.createElement("a");t.href=URL.createObjectURL(new Blob([X(i.html)],{type:"text/html"})),t.download=(i.title.replace(/[^\p{L}\p{N}-]+/gu,"-").slice(0,70)||"Prime")+".html",t.click(),setTimeout(()=>URL.revokeObjectURL(t.href),3e3)},$=!!h||D;return e.jsxs("div",{className:"pc-workbench"+(I?" pc-expanded":""),children:[!I&&e.jsxs("div",{className:"pc-design",children:[e.jsxs("label",{children:["What should Prime build or change?",e.jsx("textarea",{rows:4,maxLength:1400,value:d,disabled:!!h,placeholder:"A learning game with timed challenges and a score board…",onChange:t=>l(t.target.value)})]}),e.jsxs("div",{className:"pa-actions",children:[e.jsxs("button",{disabled:$||!d.trim(),onClick:()=>void B(d),children:[e.jsx(fe,{}),"Build with AI"]}),i&&e.jsx("button",{disabled:$||!d.trim(),"aria-pressed":k,onClick:()=>void B(d,i),children:"Revise with AI"}),e.jsxs("button",{disabled:$,onClick:()=>v("Ideas"),children:[e.jsx(Ie,{}),"Ideas"]}),h&&e.jsx("button",{onClick:()=>{T.current++,E(""),b("Stopped waiting. Your preview is unchanged.")},children:"Cancel"})]}),!a&&e.jsxs("details",{open:!!c.source||!!g,children:[e.jsx("summary",{children:"Reference video or notes"}),e.jsxs("label",{children:["Public YouTube video",e.jsx("input",{value:u,disabled:!!h,onChange:t=>{S(t.target.value)},placeholder:"https://youtu.be/…"})]}),e.jsxs("label",{children:["Reference notes",e.jsx("textarea",{rows:5,disabled:!!h,value:g,onChange:t=>L(t.target.value),maxLength:1e4})]}),e.jsx("p",{children:"Notes take priority. Clear them to analyze a new video."})]}),a?e.jsx("p",{children:"Guest AI receives the brief and any code you choose to revise. Keep secrets out. Download before leaving Projects."}):e.jsx("p",{children:"AI uses your brief, reference and, for revisions, current code. Keep secrets out. Local tools work without an AI request."}),e.jsx("small",{className:"pc-kicker",children:"02 / LOCAL STARTERS"}),e.jsx("div",{className:"pc-templates",children:je.map((t,s)=>e.jsxs("button",{disabled:$,onClick:()=>{const f=G(t,d);z(f)},children:[e.jsx("span",{children:["◒","✧","▥"][s]}),t]},t))}),e.jsx("input",{ref:j,hidden:!0,type:"file",accept:".html,.htm,text/html",onChange:t=>{var f;const s=(f=t.target.files)==null?void 0:f[0];s&&te(s),t.target.value=""}}),e.jsxs("div",{className:"pa-actions",children:[e.jsx("button",{disabled:$,onClick:()=>{H(Be),v("Live")},children:"Moon & mountain"}),e.jsxs("button",{disabled:$,onClick:()=>{var t;return(t=j.current)==null?void 0:t.click()},children:[e.jsx(ge,{}),"Open HTML"]}),e.jsxs("button",{disabled:$,onClick:()=>v("Versions"),children:[e.jsx(De,{}),"Versions"]})]}),h&&e.jsxs("p",{role:"status",children:[e.jsx(ye,{className:"animate-spin",size:16}),h]}),A&&e.jsx("p",{children:A}),N&&e.jsx("p",{role:"alert",children:N})]}),e.jsxs("div",{className:"pc-preview",children:[e.jsxs("div",{className:"pa-actions",children:[e.jsxs("button",{disabled:!i||D,"aria-pressed":m==="Preview",onClick:()=>v("Preview"),children:[e.jsx(He,{}),"Preview"]}),e.jsx("button",{disabled:!i||$,"aria-pressed":m==="Live",onClick:()=>{M(null),v("Live")},children:"Live edit"}),e.jsx(le,{disabled:$,tool:m==="Live"?P:null,choose:t=>{i||H({title:"Candle lesson",html:"<!doctype html><html><head><title>Candle lesson</title><style>body{margin:0;background-color:#101b30;background-image:linear-gradient(#ffffff10 1px, transparent 1px),linear-gradient(90deg,#ffffff10 1px,transparent 1px);background-size:32px 32px}</style></head><body></body></html>"}),M(t),v("Live")}}),e.jsxs("button",{disabled:!i,"aria-pressed":m==="Code",onClick:()=>v("Code"),children:[e.jsx(Oe,{}),"Code"]}),i&&e.jsxs(e.Fragment,{children:[e.jsx("button",{disabled:!!h,onClick:()=>{m==="Live"&&i?(z(i),b(a?"Temporary version. Download to keep it.":"Saving a local version.")):ne()},children:D?e.jsxs(e.Fragment,{children:[e.jsx(be,{}),"Run & save"]}):e.jsxs(e.Fragment,{children:[e.jsx(ve,{}),"Save version"]})}),e.jsx("button",{"aria-label":"Download HTML",title:"Download HTML",disabled:D,onClick:re,children:e.jsx(xe,{})}),e.jsxs("button",{"aria-label":I?"Show project controls":"Expand preview",onClick:()=>n(!I),children:[e.jsx(Ue,{}),I?"Back":""]})]})]}),m==="Ideas"?e.jsxs("div",{className:"pc-options",children:[e.jsx("h3",{children:"Four directions"}),e.jsx("p",{children:"Choose a brief to customize. Choose Build to get started."}),Ce(d).map(t=>e.jsxs("button",{onClick:()=>{l(t.brief),v("Preview")},children:[e.jsx(K,{size:17}),e.jsx("b",{children:t.label}),t.brief]},t.label))]}):m==="Versions"?e.jsxs("div",{className:"pc-options",children:[e.jsx("h3",{children:"Your versions"}),e.jsx("p",{children:a?"Temporary versions in this view. Download to keep them.":"Most recent 40 saves on this account in this browser."}),!O.length&&e.jsx("p",{children:"No saved work yet. Import HTML or choose a starter."}),O.map(t=>e.jsxs("button",{onClick:()=>{H(t),x(!0),b("Opened a saved version. Edits are saved as new copies.")},children:[e.jsx(K,{size:17}),e.jsx("b",{children:t.title}),new Date(t.at).toLocaleString()]},t.id))]}):m==="Code"?e.jsx("textarea",{"aria-label":"Project code",className:"pc-source",spellCheck:!1,disabled:!!h,value:w,onChange:t=>W(t.target.value)}):m==="Live"&&i&&!h?e.jsx(qe,{tool:P,html:i.html,change:t=>{J(t),V({...i,html:t}),W(t),p("")},revise:(t,s)=>{if(n(!1),l(t),s){B(t,i);return}x(!0),b("Review your instruction, then choose Revise with AI.")}},r):i?e.jsx("iframe",{title:"Project preview",sandbox:Le,referrerPolicy:"no-referrer",srcDoc:X(i.html)},r):e.jsxs("div",{className:"pc-blank",children:[e.jsx("div",{children:"✧"}),e.jsx("h3",{children:"From an idea to a working preview"}),e.jsx("p",{children:"Describe your project, import a file or try a starter."})]}),I&&N&&e.jsx("p",{role:"alert",children:N})]})]})}export{dt as default};
