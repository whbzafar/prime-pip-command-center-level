// Runs in the opaque, script-restricted editing frame. Never run project code here.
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
    const html='<!doctype html>\n'+doc.documentElement.outerHTML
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
      for(const part of input.trim().replace(/[.!?]+$/,'').split(/\s+and\s+|[,;]/i)){
        const atMark=/\b(?:here|there|to (?:the )?(?:pencil|mark|marked area))$/i.test(part.trim())
        const q=part.replace(/\b(?:here|there|to (?:the )?(?:pencil|mark|marked area))$/i,'').toLowerCase().trim().replace(/\b(?:this one|this here|that one|that|here|this element)\b/g,'it')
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
          if(!last||last===el||! /^(move|place|put|position|shift)( (it|this|the|selected|layer|to))*$/i.test(rest.trim().replace(/\s+/g,' ')))throw Error('Select the target layer, draw a pencil mark, then say “move it here”.')
          const dest=box(last),b=box(el)
          if(!changes.has(el))changes.set(el,snapshot(el))
          move(origin(el),dest.left+dest.width/2-b.left-b.width/2,dest.top+dest.height/2-b.top-b.height/2)
          verify(el,before);selected=el;continue
        }
        if(!rest.trim().split(/\s+/).every(word=>/^(?:move|shift|put|place|send|align|the|make|turn|color|paint|change|set|resize|it|this|selected|layer|to|by|on|at|left|right|up|down|top|bottom|center|centre|middle|larger|bigger|smaller|red|green|blue|white|black|gold|yellow|pink|purple|orange|cyan|pixels?|px|#[a-f0-9]{6}|\d+(?:px)?)$/.test(word))) throw Error('Try “move Moon left”, “up 20 pixels” or “make it larger”.')
        if(!changes.has(el))changes.set(el,snapshot(el))
        selected=el
        const b=box(el),n=rest.match(/\b(\d{1,4})(?:px)?\b/)
        const color=rest.match(/#[a-f0-9]{6}|\b(red|green|blue|white|black|gold|yellow|pink|purple|orange|cyan)\b/)
        const amount=n?Number(n[1]):null
        const direction=rest.match(/\b(left|right|up|down|top|bottom|center|centre|middle)\b/)
        if(direction){
          if(amount===0)throw Error('Distance is zero. No change made.')
          const dx={left:-(amount??b.left-16),right:amount??innerWidth-b.right-16,center:(innerWidth-b.width)/2-b.left}
          const dy={top:16-b.top,bottom:innerHeight-b.bottom-16,up:-(amount??24),down:amount??24,center:(innerHeight-b.height)/2-b.top}
          const d=direction[1].replace(/centre|middle/,'center')
          move(origin(el),dx[d]||0,dy[d]||0)
        }else if(/\b(larger|bigger|smaller)\b/.test(rest)){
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
