import React,{useEffect,useRef,useState} from 'react';
import {Camera,Hand,MonitorUp,Square} from 'lucide-react';
import {liveSession,type Snapshot} from '../../utils/liveSession';
import {focusGesture,gridCell,tapPoint,videoRect} from '../../utils/liveFocus';
import './liveLens.css';

export function LensControls({s}:{s:Snapshot}){
  const [confirm,show]=useState(false);
  if(s.screen||s.requestingVideo)return <button type="button" className="lens-stop" onClick={()=>liveSession.stopVideo()}><Square size={14}/>{s.requestingVideo?'Cancel':s.camera?'Stop camera':'Stop sharing'}</button>;
  if(s.state!=='live')return null;
  if(confirm)return <div className="lens-consent">
    <p>Prime will send camera images to AI during this call. Keep private details out of view. Hand tracking runs on this device.</p>
    <button type="button" onClick={()=>{show(false);void liveSession.toggleScreen(true)}}>Share camera</button>
    <button type="button" onClick={()=>show(false)}>Cancel</button>
  </div>;
  return <>
    <button type="button" disabled={!navigator.mediaDevices?.getDisplayMedia} onClick={()=>void liveSession.toggleScreen()}><MonitorUp size={14}/>Share screen</button>
    <button type="button" disabled={!navigator.mediaDevices?.getUserMedia} onClick={()=>show(true)}><Camera size={14}/>Camera</button>
  </>;
}

export function LiveLens({s}:{s:Snapshot}){
  const video=useRef<HTMLVideoElement>(null),cursor=useRef<HTMLSpanElement>(null);
  const [box,setBox]=useState(videoRect(0,0,1));
  const [hands,enable]=useState(false),[hint,tell]=useState(''),[busy,wait]=useState(false);
  const [large,expand]=useState(false);
  const stream=liveSession.video?.srcObject;
  useEffect(()=>{
    const v=video.current;
    if(!v||!stream)return;
    v.srcObject=stream;
    const resize=()=>{if(v.videoWidth&&v.videoHeight)setBox(videoRect(v.clientWidth,v.clientHeight,v.videoWidth/v.videoHeight))};
    const observer=new ResizeObserver(resize);
    observer.observe(v);v.addEventListener('resize',resize);
    void v.play().catch(()=>tell('Tap the preview to start the picture.'));
    return ()=>{
      observer.disconnect();v.removeEventListener('resize',resize);v.srcObject=null;
      queueMicrotask(()=>{
        if(liveSession.snap.camera&&liveSession.video?.srcObject===stream&&!document.querySelector('.prime-lens'))liveSession.stopVideo();
      });
    };
  },[stream]);
  useEffect(()=>{
    const v=video.current;
    if(!hands||!s.camera||!v||!stream)return;
    let stopped=false,timer=0,watch=0,worker:Worker|undefined;
    const track=focusGesture();
    const shutdown=()=>{stopped=true;window.clearTimeout(timer);window.clearTimeout(watch);worker?.terminate();if(cursor.current)cursor.current.hidden=true};
    const fail=()=>{if(!stopped){shutdown();enable(false);tell('Tracking unavailable. Tap the picture to select.')}};
    const frame=async()=>{
      if(stopped)return;
      if(v.readyState<2||!v.videoWidth){timer=window.setTimeout(frame,160);return}
      try{
        const scale=Math.min(1,480/Math.max(v.videoWidth,v.videoHeight));
        const bitmap=await createImageBitmap(v,{resizeWidth:Math.round(v.videoWidth*scale),resizeHeight:Math.round(v.videoHeight*scale)});
        if(stopped){bitmap.close();return}
        worker!.postMessage(bitmap,[bitmap]);
        watch=window.setTimeout(fail,5000);
      }catch{fail()}
    };
    try{
      tell('Loading hand tracking… You can tap while it loads.');
      worker=new Worker(new URL('./gesture.worker.ts',import.meta.url));
      worker.onerror=fail;
      worker.onmessage=({data})=>{
        if(stopped)return;
        window.clearTimeout(watch);
        if(data==='failed'){fail();return}
        if(data==='ready'){tell('Show an open hand, then pinch and hold to mark.');void frame();return}
        const next=track(data,v.videoWidth/v.videoHeight,performance.now());
        const dot=cursor.current;
        if(dot){
          dot.hidden=!next;
          if(next){dot.style.left=next.point.x*100+'%';dot.style.top=next.point.y*100+'%'}
        }
        if(next?.pin&&liveSession.video?.srcObject===stream)liveSession.markFocus(next.point);
        timer=window.setTimeout(frame,75);
      };
      watch=window.setTimeout(fail,60000);
      worker.postMessage(null);
    }catch{fail()}
    return shutdown;
  },[hands,s.camera,stream]);
  const review=async(read:boolean)=>{wait(true);try{await liveSession.reviewScreen(read)}finally{wait(false)}};
  return <section className="prime-lens" data-large={large} aria-label="Live view">
    <div className="lens-bar">
      <strong>{s.camera?'Camera':'Screen'} · {s.focus?'Point '+gridCell(s.focus):'Live'}</strong>
      {s.camera&&<button type="button" aria-pressed={hands} onClick={()=>{tell('');enable(!hands)}}><Hand size={13}/>Hand</button>}
      {s.focus&&<button type="button" onClick={()=>liveSession.markFocus(null)}>Clear</button>}
      <button type="button" onClick={()=>expand(!large)}>{large?'Smaller':'Larger'}</button>
      <button type="button" aria-label="Stop video sharing" onClick={()=>liveSession.stopVideo()}>Stop</button>
    </div>
    <div className="lens-frame" onClick={e=>{
      const v=video.current;if(!v)return;
      if(v.paused){void v.play().then(()=>tell('')).catch(()=>tell('Unable to play preview.'));return}
      const r=v.getBoundingClientRect(),p=tapPoint(e.clientX-r.left,e.clientY-r.top,box);
      if(p)liveSession.markFocus(p);
    }}>
      <video ref={video} muted playsInline autoPlay/>
      <div style={{position:'absolute',...box,pointerEvents:'none'}}>
        <span ref={cursor} className="lens-cursor" hidden/>
        {s.focus&&<span className="lens-pin" style={{left:s.focus.x*100+'%',top:s.focus.y*100+'%'}}/>}
      </div>
    </div>
    <p>{hint||'Tap a detail, then ask about it by voice.'}</p>
    <div className="lens-bar">
      <button type="button" disabled={busy} onClick={()=>void review(false)}>{busy?'Looking…':'Explain'}</button>
      <button type="button" disabled={busy} onClick={()=>void review(true)}>Read text</button>
      <button type="button" disabled={busy||s.thinking} onClick={()=>liveSession.sendText('Create a labeled diagram of the shared view. Focus on the marked point if present. Use visible evidence only.')}>Diagram</button>
    </div>
  </section>;
}
