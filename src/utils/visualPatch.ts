export type Patch=Record<string,string>
const sizes:Record<string,[number,number]>={'font-size':[8,180],'border-radius':[0,200],padding:[0,96],'letter-spacing':[-5,24],'border-width':[0,20]}
export function visualPatch(text:string):Patch{
  const raw=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\x60\x60\x60$/,''))
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Expected a style object.')
  const patch:Patch={}
  for(const [key,value] of Object.entries(raw)){
    if(typeof value!=='string')continue
    if(['color','background-color','border-color'].includes(key)&&/^#[0-9a-f]{6}$/i.test(value))patch[key]=value
    if(key==='font-weight'&&/^[1-9]00$/.test(value))patch[key]=value
    if(key==='text-align'&&['center','left','right'].includes(value))patch[key]=value
    if(Object.hasOwn(sizes,key)&&/^-?\d{1,3}px$/.test(value)){
      const n=parseInt(value),[min,max]=sizes[key]
      if(n>=min&&n<=max)patch[key]=value
    }
  }
  if(!Object.keys(patch).length)throw Error('No usable styling found. Select a smaller reference or describe the colors and typography.')
  return patch
}
export function region(a:{x:number;y:number},b:{x:number;y:number}){
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y)
  return {x,y,w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}
}
