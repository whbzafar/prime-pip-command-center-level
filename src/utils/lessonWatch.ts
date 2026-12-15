// Sample changes locally. Only send settled updates, with at most one analysis in flight.
export function changedFrame(last:Uint8ClampedArray|null,frame:Uint8ClampedArray) {
  if(!last||last.length!==frame.length)return true;
  let diff=0,marked=0;
  for(let i=0;i<frame.length;i+=4){
    const delta=Math.abs(last[i]-frame[i])+Math.abs(last[i+1]-frame[i+1])+Math.abs(last[i+2]-frame[i+2]);
    if(delta>90)marked++;
    diff+=delta;
  }
  return marked>=Math.max(12,frame.length/4000)||diff>=frame.length/4*3*1.6;
}
export function followFrames(capture:()=>Promise<boolean>,now=Date.now,delay=5000){
  let busy=false,next=0,stopped=false;
  const timer=setInterval(async()=>{
    if(stopped||busy||now()<next)return;
    busy=true;
    const start=now();
    try{if(await capture())next=start+delay}finally{busy=false}
  },500);
  return ()=>{stopped=true;clearInterval(timer)};
}
