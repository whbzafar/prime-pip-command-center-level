export type Part={name?:string;kind:string;color:string;size:number[];at:number[];rotation:number[]};
export function sceneParts(text:string):Part[]{
  const raw=JSON.parse(text.replace(/^\s*`{3}(?:json)?|\s*`{3}\s*$/gi,''));
  const source=Array.isArray(raw)?raw:raw?.parts;
  const list=Array.isArray(source)?source.map(p=>{
    const color=String(p?.color??'#94a3b8').replace(/^#/,'');
    const kind=String(p?.kind??p?.type).toLowerCase();
    return {...p,kind:kind==='torus'?'ring':kind==='cube'?'box':kind,at:p?.at??p?.position,rotation:p?.rotation??[0,0,0],color:'#'+(color.length===3?color.split('').map(c=>c+c).join(''):color)};
  }):null;
  const vector=(a:any,lo:number,hi:number)=>Array.isArray(a)&&a.length===3&&a.every(n=>Number.isFinite(n)&&n>=lo&&n<=hi);
  if(!Array.isArray(list)||!list.length||list.length>180||!list.every(p=>p&&['box','sphere','cone','cylinder','ring'].includes(p.kind)&&/^#[a-f0-9]{6}$/i.test(p.color)&&vector(p.size,.001,20)&&vector(p.at,-20,20)&&vector(p.rotation,-360,360)))throw Error('Invalid model dimensions or geometry. Please regenerate.');
  return list;
}
