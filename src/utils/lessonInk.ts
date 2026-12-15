export type Pen='pencil'|'green'|'red'
export type Mark={tool:Pen,points:[number,number][]}
export function validInk(a:unknown):a is Mark[]{
  return Array.isArray(a)&&a.length<=80&&a.every(m=>m&&['pencil','red','green'].includes(m.tool)&&Array.isArray(m.points)&&
    m.points.length>=2&&m.points.length<=400&&m.points.every((p:number[])=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=4000)))
}
// Coordinates are thousandths of the teaching surface. No inference about market prices.
export function geometry({tool,points}:Mark){
  const [[x,y],[,end]]=points
  if(tool==='pencil')return {d:'M'+points.join(' L'),color:'#f59e0b',fill:'none'}
  const top=Math.min(y,end),bottom=Math.max(y,end),color=tool==='green'?'#059669':'#e73550'
  return {d:'M'+x+','+(top-30)+' V'+(bottom+30)+' M'+(x-13)+','+top+' h26 V'+bottom+' h-26 Z',color,fill:color}
}
export function describeInk(marks:Mark[]){
  if(!marks.length)return ''
  const rows=marks.map(({tool,points})=>{
    const [[x,y],[,end]]=points
    if(tool==='pencil'){
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
      return 'pencil bounds '+[Math.min(...xs),Math.min(...ys)]+' to '+[Math.max(...xs),Math.max(...ys)]+' ends '+points.at(-1)
    }
    const a=Math.min(y,end),b=Math.max(y,end)
    return tool+' x='+x+' O/H/L/C y='+[tool==='green'?b:a,a-30,b+30,tool==='green'?a:b].join('/')
  })
  return 'Teacher marks in drawing order, 0–1000 from top left, y increases down, time left to right. Illustrations only, never use as prices. Wicks are illustrative. '+rows.join('; ')
}
export function paintInk(ctx:CanvasRenderingContext2D,marks:Mark[]){
  ctx.save()
  ctx.scale(ctx.canvas.width/1000,ctx.canvas.height/1000)
  ctx.lineCap='round';ctx.lineJoin='round'
  for(const mark of marks){
    const {d,color,fill}=geometry(mark),path=new Path2D(d)
    if(fill!=='none'){ctx.fillStyle=fill;ctx.fill(path)}
    ctx.strokeStyle=color;ctx.lineWidth=mark.tool==='pencil'?5:2;ctx.stroke(path)
  }
  ctx.restore()
}
