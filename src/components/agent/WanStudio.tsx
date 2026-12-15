import React,{useEffect,useRef,useState} from 'react';
import {wanVideo} from './wanVideo';

export default function WanStudio({brief,portrait,disabled}:{brief:string;portrait:boolean;disabled:boolean}){
  const controller=useRef<AbortController|null>(null);
  const [src,show]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,status]=useState('');
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>()=>{if(src)URL.revokeObjectURL(src)},[src]);
  async function render(){
    const task=new AbortController();
    controller.current=task;
    setBusy(true);show('');
    try{
      const blob=await wanVideo(brief,portrait,task.signal,status);
      if(!task.signal.aborted){show(URL.createObjectURL(blob));status('Your MP4 is ready.')}
    }catch(e){
      status(task.signal.aborted?'Stopped waiting. A queued job can still finish locally.':e instanceof TypeError?'Local renderer unavailable. Check ComfyUI, browser access and the allowed site origin.':String((e as Error).message));
    }finally{setBusy(false)}
  }
  return <details style={{padding:'12px',border:'1px solid #64748b80',borderRadius:12}}>
    <summary>Motion Studio · Developed by Prime Pip</summary>
    <small>Local MP4 requires a configured renderer. It saves the prompt and video on this device.</small>
    {busy?<button onClick={()=>controller.current?.abort()}>Stop waiting</button>:<button disabled={disabled||!brief.trim()} onClick={render}>Render local MP4 · {portrait?'480 × 832':'832 × 480'}</button>}
    <p role="status">{message}</p>
    {src&&<><video style={{width:'100%'}} src={src} controls playsInline/><a href={src} download="PrimeMotion.mp4">Download MP4</a></>}
  </details>
}
