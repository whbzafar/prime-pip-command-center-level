export type Focus = { x:number; y:number };
const unit=(x:number)=>Math.min(1,Math.max(0,x));
export function gridCell(p:Focus){
  return 'ABCDEFGH'[Math.min(7,Math.floor(unit(p.x)*8))]+String(1+Math.min(5,Math.floor(unit(p.y)*6)));
}
// Match object-fit:contain. Ignore taps on the letterbox around a portrait video.
export function videoRect(width:number,height:number,aspect:number){
  const w=Math.min(width,height*aspect),h=w/aspect;
  return {left:(width-w)/2,top:(height-h)/2,width:w,height:h};
}
export function tapPoint(x:number,y:number,box:ReturnType<typeof videoRect>):Focus|null{
  const u=(x-box.left)/box.width,v=(y-box.top)/box.height;
  return u>=0&&v>=0&&u<=1&&v<=1?{x:u,y:v}:null;
}
export function focusGesture(){
  let armed=false, since=-1, anchor:Focus|null=null;
  return (points:Focus[],aspect:number,now:number)=>{
    if(points.length<21||![4,5,8,17].every(i=>Number.isFinite(points[i]?.x)&&Number.isFinite(points[i]?.y))){
      armed=false;since=-1;anchor=null;return null;
    }
    const dist=(a:Focus,b:Focus)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
    const scale=dist(points[5],points[17]);
    if(scale<.035){armed=false;since=-1;return null}
    const ratio=dist(points[4],points[8])/scale;
    const point={x:unit(points[8].x),y:unit(points[8].y)};
    if(ratio>.67){armed=true;since=-1;anchor=null}
    if(!armed||ratio>.44){since=-1;return {point,pin:false}}
    if(since<0||!anchor||dist(point,anchor)>.055){since=now;anchor=point}
    const pin=now-since>=320;
    if(pin){armed=false;since=-1;anchor=null}
    return {point,pin};
  };
}
export function paintFocus(ctx:CanvasRenderingContext2D,p?:Focus|null){
  if(!p)return;
  const {width,height}=ctx.canvas;
  const radius=Math.max(11,Math.min(width,height)*.026);
  ctx.save();
  ctx.beginPath();ctx.arc(width*p.x,height*p.y,radius,0,Math.PI*2);
  ctx.lineWidth=5;ctx.strokeStyle='#101626';ctx.stroke();
  ctx.lineWidth=3;ctx.strokeStyle='#ff38c8';ctx.stroke();ctx.restore();
}
