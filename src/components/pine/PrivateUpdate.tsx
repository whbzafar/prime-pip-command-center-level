import React,{useState} from 'react';
import {getStoredToken} from '../../utils/authClient';
import {loadLibrary} from './pineLibrary';

export function PrivateUpdate(){
 const [busy,setBusy]=useState(false), [message,setMessage]=useState('');
 async function upload(file:File){
  setBusy(true);setMessage('Checking private SBT…');
  try{
   if(file.size>1500000)throw Error();
   const token=getStoredToken();
   const response=await fetch('/api/sbt/strategy',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({source:await file.text(),probe:'BTCUSDT'})});
   const data=await response.json();
   if(!response.ok||!data.ok) throw Error();
   setMessage(data.version+' installed privately. '+(data.levelsOnly?'Chart and H1 announcements updated. Level alerts only.':data.chartOnly?'Chart updated. H1 scanner unchanged.':data.test?.ok?'H1 scan passed.':'H1 check pending.'));
   await loadLibrary(true);
  }catch{setMessage('Update could not be verified. Check your administrator session and file.')}
  finally{setBusy(false)}
 }
 return <label className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-indigo-950 p-2 text-xs text-indigo-100 cursor-pointer">
  {busy?'Testing…':'Update private SBT'}
  <input aria-label="Update private SBT" type="file" accept=".txt,.pine" disabled={busy} className="sr-only" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void upload(f)}}/>
  <span role="status">{message}</span></label>
}
