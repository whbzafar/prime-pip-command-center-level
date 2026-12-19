import React,{useEffect,useRef,useState} from 'react'
import {lectureLink} from '../../utils/studioRoute'
import {agentApi} from '../../utils/agentCloud'

const question='Study the actual video and audio. Provide mm:ss timestamped evidence from beginning, middle and end. Report three evidence tracks separately: visuals and exact on-screen text, speech, and non-speech audio (tones, music and sound changes). Do not infer silence from absent speech. Mark uncertain evidence as unknown. Preserve exact parameters, exceptions, examples and unanswered questions. Identify gaps or absent audio explicitly. Never infer a rule from a title. If inaccessible return UNAVAILABLE.'
const maxBytes=10*1024*1024
export function videoPayload(blob:Blob){
 if(!blob.size||blob.size>maxBytes)throw Error('Choose a nonempty clip up to 10 MB or share the lecture tab with sound.')
 return new Promise<{mimeType:string;data:string}>((resolve,reject)=>{
  const r=new FileReader()
  r.onerror=()=>reject(Error('Could not read this clip.'))
  r.onload=()=>resolve({mimeType:blob.type.split(';')[0],data:String(r.result).split(',')[1]})
  r.readAsDataURL(blob)
 })
}
type Props={source:string;busy:boolean;used:string[];run:(label:string,fn:()=>Promise<void>)=>Promise<void>;add:(source:string,text:string)=>void;review:()=>void}
export function LectureSource({source,busy,used,run,add,review}:Props){
 const [url,setUrl]=useState(source),[rights,allow]=useState(false),[minutes,duration]=useState(0)
 const [file,choose]=useState<File|null>(null),[status,progress]=useState('')
 const stop=useRef(false),mounted=useRef(true),stream=useRef<MediaStream|null>(null),rec=useRef<MediaRecorder|null>(null)
 const link=lectureLink(url.trim())
 const [share,setShare]=useState(false)
 const u=link&&new URL(link.href)
 const drive=u&&u.hostname==='drive.google.com'&&(u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1]||u.searchParams.get('id'))
 const tab=share||(!drive&&link?.kind==='tab')
 function finish(){
   stop.current=true
   if(rec.current?.state==='recording')rec.current.stop()
   stream.current?.getTracks().forEach(t=>t.stop())
 }
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;finish()}},[])
 async function analyze(){
   stop.current=false
   if(!rights||busy)return
   await run('Analyzing lecture…',async()=>{
    try{
     if(file){
      const clip=await videoPayload(file)
      const r=await agentApi('/course-bench',{mode:'study',clip,rights,question})
      if(mounted.current){add(file.name.slice(0,160),r.text);review()}
      return
     }
     if(!link)throw Error('Enter an HTTPS lecture link or a single YouTube video, not a playlist.')
     if(drive&&!tab){
       const r=await agentApi('/course-bench',{mode:'study',driveId:drive,rights,question})
       if(mounted.current){add('Drive · '+drive,r.text);review()}
       return
     }
     if(link.kind==='youtube'&&!tab){
      if(!Number.isInteger(minutes)||minutes<0||minutes>720)throw Error('Use a whole number of minutes up to 720.')
      const count=Math.ceil(minutes/20)||1
      let available=300-used.length
      for(let i=0;i<count;i++){
       if(stop.current||!mounted.current)return
       const start=i*1200,end=Math.min(start+1200,minutes*60)
       const label=link.href+(minutes?' · '+start/60+'–'+end/60+' min':'')
       if(used.includes(label))continue
       if(available--<=0)throw Error('Lecture storage full. Export your lessons before continuing.')
       progress('Section '+(i+1)+' of '+count)
       const r=await agentApi('/course-bench',{mode:'study',url:link.href,rights,question:question+(minutes?' Analyze only seconds '+start+' to '+end+'.':''),segment:minutes?{start,end}:undefined})
       if(!mounted.current)return
       add(label,r.text)
      }
      review()
      return
     }
     if(!navigator.mediaDevices?.getDisplayMedia||!window.MediaRecorder||!MediaRecorder.isTypeSupported('video/webm'))throw Error('Tab recording requires a supported desktop browser. Use a permitted MP4 or WebM clip instead.')
     const s=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',width:{ideal:1280},frameRate:{ideal:5}},audio:true})
     stream.current=s
     if(!mounted.current||stop.current)return
     const video=s.getVideoTracks()[0]
     if(video?.getSettings().displaySurface!=='browser'||!s.getAudioTracks().length)throw Error('Select only the lecture tab and enable Share tab audio.')
     video.onended=finish
     let interrupted=false,n=0,pending=0,chain=Promise.resolve(),failure:unknown
     const session=linkHost(link.href)+' · '+new Date().toISOString()
     while(!stop.current&&mounted.current&&used.length+n<300){
      progress('Recording section '+(n+1)+' · '+pending+' awaiting analysis')
      const clip=await new Promise<Blob>((resolve,reject)=>{
       const r=new MediaRecorder(s,{mimeType:'video/webm',videoBitsPerSecond:650000,audioBitsPerSecond:64000})
       rec.current=r
       const chunks:Blob[]=[]
       r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
       r.onerror=()=>reject(Error('Tab recording failed. Check that playback is permitted.'))
       r.onstop=()=>{clearTimeout(timer);resolve(new Blob(chunks,{type:'video/webm'}))}
       r.start()
       const timer=setTimeout(()=>{if(r.state==='recording')r.stop()},60000)
      })
      if(!mounted.current||failure||!clip.size)break
      const part=++n
      pending++
      chain=chain.then(async()=>{
       if(!mounted.current||failure)return
       const r=await agentApi('/course-bench',{mode:'study',clip:await videoPayload(clip),rights,question:question+' Timestamps relative to this clip.'})
       if(mounted.current)add(session+' · clip '+part,r.text)
      }).catch(e=>{failure=e;finish()}).finally(()=>{pending--})
      if(pending>=3){interrupted=true;finish()}
     }
     finish()
     progress('Finalizing '+n+' recorded sections')
     await chain
     if(failure)throw failure
     if(interrupted||used.length+n>=300)throw Error('Capture paused at the processing limit. Review saved clips before continuing from the last timestamp.')
     if(!n)throw Error('No playable video captured.')
     if(mounted.current)review()
    }finally{finish();stream.current=null;rec.current=null;progress('')}
   })
 }
 return <article>
   <h3>Study a video</h3>
   <p>Analyze the demonstration and spoken instructions, review the evidence, then build from approved notes.</p>
   <label>Lecture link<input type="url" value={url} disabled={busy||!!file} onChange={e=>{setUrl(e.target.value);allow(false);setShare(false)}} placeholder="YouTube, Google Drive or course page"/></label>
   {!file&&link&&(drive||link.kind==='youtube')&&<label><input type="checkbox" checked={share} disabled={busy} onChange={e=>setShare(e.target.checked)}/> Share tab with sound instead {drive?'· direct import needs a public MP4/WebM up to 10 MB':'· use if direct analysis fails'}</label>}
   {!file&&!tab&&link?.kind==='youtube'&&<label>Length in minutes for long videos (optional)<input type="number" min={1} max={720} disabled={busy} value={minutes||''} onChange={e=>duration(Number(e.target.value))}/><small>Uses 20-minute sections. Reuse the same link and length to resume.</small></label>}
   {!file&&link&&tab&&<p><a href={link.href} target="_blank" rel="noopener noreferrer" style={{textDecoration:'underline'}}>Open {linkHost(link.href)} ↗</a> and sign in there first. Pause at the start, then choose that browser tab with audio and play the lecture. Prime sends one-minute video clips for analysis while you watch. Keep private details off screen. Protected playback may be unavailable.</p>}
   <label>Or upload a permitted clip (MP4 or WebM, up to 10 MB)<input type="file" accept="video/mp4,video/webm" disabled={busy} onChange={e=>{choose(e.target.files?.[0]||null);allow(false)}}/></label>
   <label><input type="checkbox" checked={rights} disabled={busy} onChange={e=>allow(e.target.checked)}/> I have permission to share this video and audio with AI for analysis.</label>
   <div className="pa-actions"><button disabled={busy||!rights||(!file&&!link)} onClick={analyze}>{!file&&tab?'Share lecture tab with audio':'Analyze lecture'}</button>
   {busy&&<button onClick={finish}>Stop after current section</button>}</div>
   <p role="status">{status}</p>
 </article>
}
function linkHost(url:string){return new URL(url).hostname}
