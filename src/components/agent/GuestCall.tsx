import {SpeechSpeed,speechRate} from './SpeechSpeed';
import React,{useEffect,useRef,useState} from 'react';

export type GuestFile={name:string,mimeType:string,data:string};
export async function guestFile(file:File):Promise<GuestFile>{
 const mimeType=file.type;
 if(!['application/pdf','image/jpeg','image/png','text/plain','text/csv'].includes(mimeType))throw Error('Choose a PDF, JPEG, PNG, TXT or CSV.');
 if(file.size>1048576||!file.size)throw Error('Choose a nonempty file up to 1 MB.');
 if(mimeType.startsWith('text/')){
   const data=await file.text();
   if(data.length>10000)throw Error('Text files can contain up to 10,000 characters.');
   return {name:file.name,mimeType,data};
 }
 const data=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('File unreadable.'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.readAsDataURL(file);
 });
 return {name:file.name,mimeType,data};
}

// Turn-taking avoids transcribing the assistant's own voice. Closing the panel ends the call.
export function GuestCall({send,busy}:{send:(s:string)=>Promise<string|undefined>,busy:boolean}){
 const [status,setStatus]=useState(''),[calling,setCalling]=useState(false),[lang,setLang]=useState('en-US');
 const session=useRef(0),mic=useRef<any>(null),speaking=useRef(false);
 const latest=useRef(send);latest.current=send;
 function stop(reason=''){
  session.current++;
  mic.current?.abort();mic.current=null;
  if(speaking.current)window.speechSynthesis?.cancel();
  speaking.current=false;setCalling(false);setStatus(reason)
 }
 useEffect(()=>()=>stop(),[]);
 function start(){
  const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
  if(!Recognition||!window.speechSynthesis){setStatus('Voice calling needs speech recognition and playback. Try Chrome or Edge.');return}
  const key=++session.current;setCalling(true);
  function listen(){
   if(key!==session.current)return;
   const r=new Recognition();mic.current=r;
   r.lang=lang;r.interimResults=false;r.continuous=false;
   let used=false;
   r.onstart=()=>{if(key===session.current)setStatus('Listening…')};
   r.onerror=(e:any)=>{if(!used&&key===session.current)stop(e.error==='not-allowed'?'Allow microphone access to call.':'Microphone stopped. Start a call to retry.')};
   r.onend=()=>{if(!used&&key===session.current)stop('No speech detected. Call again to resume.')};
   r.onresult=async(e:any)=>{
    if(used||key!==session.current)return;
    used=true;r.stop();setStatus('Thinking…');
    const answer=await latest.current(e.results[0][0].transcript);
    if(key!==session.current)return;
    if(!answer){stop('See the chat for the result.');return}
    const line=new SpeechSynthesisUtterance(answer.slice(0,900));line.lang=lang;line.rate=speechRate();
    line.onend=()=>{if(key===session.current){speaking.current=false;listen()}};
    line.onerror=()=>{if(key===session.current)stop('Playback failed. The reply is in chat.')};
    speaking.current=true;setStatus('Speaking…');window.speechSynthesis.speak(line);
   };
   try{r.start()}catch{stop('Could not start microphone.')}
  }
  listen()
 }
 return <><button type="button" disabled={busy&&!calling} onClick={()=>calling?stop():start()}>{calling?'End call':'Voice call'}</button>
 <SpeechSpeed/><select aria-label="Call language" disabled={calling} value={lang} onChange={e=>setLang(e.target.value)} className="rounded-lg bg-slate-900 text-xs p-2"><option value="en-US">English</option><option value="ur-PK">اردو</option><option value="hi-IN">हिन्दी</option></select>
 <small role="status">{status}</small></>
}
