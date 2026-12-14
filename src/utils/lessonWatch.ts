// Sample changes locally. Only send settled updates, with at most one analysis in flight.
export function changedFrame(last:Uint8ClampedArray|null,frame:Uint8ClampedArray) {
  if(!last||last.length!==frame.length)return true;
  let diff=0;
  for(let i=0;i<frame.length;i+=4)
    for(let channel=0;channel<3;channel++)diff+=Math.abs(last[i+channel]-frame[i+channel]);
  return diff>=frame.length/4*3*1.6;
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
