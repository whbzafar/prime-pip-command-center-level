export type Part={name?:string;kind:string;color:string;size:number[];at:number[];rotation:number[]};
export function sceneParts(text:string):Part[]{
  const list=JSON.parse(text.replace(/^\s*`{3}(?:json)?|\s*`{3}\s*$/gi,''));
  const vector=(a:any,lo:number,hi:number)=>Array.isArray(a)&&a.length===3&&a.every(n=>Number.isFinite(n)&&n>=lo&&n<=hi);
  if(!Array.isArray(list)||!list.length||list.length>80||!list.every(p=>p&&['box','sphere','cone','cylinder','ring'].includes(p.kind)&&/^#[a-f0-9]{6}$/i.test(p.color)&&vector(p.size,.001,20)&&vector(p.at,-20,20)&&vector(p.rotation,-360,360)))throw Error('Incomplete model. Try a simpler brief.');
  return list;
}
