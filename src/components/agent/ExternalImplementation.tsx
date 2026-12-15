import React,{useState,useRef,useEffect} from 'react'
import {agentApi} from '../../utils/agentCloud'
import {getStoredUser} from '../../utils/authClient'

export function deploymentStatus(job:any){
  if(job?.status==='done'&&job.result?.compiled===true)return 'Compiled in MetaEditor. Select this EA under Experts → PrimeAgent in Strategy Tester. No test has run yet.'
  if(job?.status==='failed'||job?.status==='done')return 'Compilation not confirmed. Review the MetaEditor log or compile manually.'
  return 'Waiting for MetaEditor…'
}

export function ExternalImplementation({code,mt5,strategy,member,disabled,correct}:{
  code:string;mt5:boolean;strategy:boolean;member:boolean;disabled:boolean;correct:(s:string)=>void
}){
  const [message,status]=useState(''),[log,details]=useState(''),[running,wait]=useState(false)
  const [filename,file]=useState('')
  const epoch=useRef(0)
  useEffect(()=>{
    status('');details('');file('');wait(false)
    return ()=>{epoch.current++}
  },[code,mt5,strategy])
  async function tradingView(){
    const id=epoch.current
    try{
      const copied=navigator.clipboard.writeText(code)
      window.open('https://www.tradingview.com/chart/','_blank','noopener,noreferrer')
      await copied
      if(epoch.current===id)status('Pine source copied. Paste it into a new script in TradingView.')
    }catch{
      if(epoch.current===id)status('Clipboard unavailable. Select and copy the source above, then open TradingView.')
    }
  }
  async function compile(){
    if(running||disabled||!member)return
    const user=getStoredUser()?.id
    if(!user)return status('Sign in to use your MT5 bridge.')
    const id=++epoch.current
    const current=()=>epoch.current===id&&getStoredUser()?.id===user
    wait(true);details('');status('Checking your paired PC…')
    try{
      const bridge=await agentApi('/bridge/status')
      if(!current())return
      if(!bridge.connected)throw Error('Open Prime Agent → MT5 bridge and connect your PC, or download the MQ5 file for MetaEditor.')
      const filename='Lesson_'+crypto.randomUUID()+'.mq5'
      if(!window.confirm('Send this reviewed source to your connected MT5 PC as '+filename+' and compile it in MetaEditor? This does not start the EA or place trades.')){
        status('Cancelled before transfer.');return
      }
      file(filename);status('Sending source to the paired PC…')
      const {jobId}=await agentApi('/bridge/deploy',{filename,code})
      for(let i=0;i<65&&current();i++){
        await new Promise(resolve=>setTimeout(resolve,2000))
        if(!current())return
        const {job}=await agentApi('/bridge/job/'+encodeURIComponent(jobId))
        if(!current())return
        status(deploymentStatus(job))
        if(job.status==='failed'||job.status==='done'){
          details(String(job.result?.log||job.result?.error||job.result?.note||'').slice(-1500))
          return
        }
      }
      if(current())status('Still unconfirmed. Check the MT5 bridge job history before retrying.')
    }catch(e:any){if(current())status(e.message||'Check MT5 bridge history before retrying.')}
    finally{if(current())wait(false)}
  }
  return <article>
    <small>EXTERNAL IMPLEMENTATION</small>
    {mt5?<><h3>MetaTrader 5 · Strategy Tester</h3>
      <p>Review the EA, then compile on your paired PC or download the MQ5 file and compile in MetaEditor. Run the compiled EA in Strategy Tester only.</p>
      {member&&<button disabled={running||disabled||!code.trim()} onClick={compile}>Send to MT5 &amp; compile</button>}
      {filename&&<p>{filename}</p>}
      {log&&<details><summary>Compiler feedback</summary><pre style={{whiteSpace:'pre-wrap'}}>{log}</pre>
        <button onClick={()=>correct('Fix these MetaEditor errors. Keep the tester restriction.\n'+log)}>Use in correction</button></details>}
    </>:<><h3>TradingView · {strategy?'Strategy':'Indicator'}</h3>
      <button disabled={disabled||!code.trim()} onClick={tradingView}>Copy Pine &amp; open TradingView ↗</button>
      <p>In Pine Editor choose Create new → {strategy?'Strategy':'Indicator'}. Replace the starter code, save, then select Add to chart. Paste any compiler error into the correction box above.</p>
      <a href="https://www.tradingview.com/chart/" target="_blank" rel="noreferrer">Open TradingView separately ↗</a>
    </>}
    {message&&<p role="status">{message}</p>}
  </article>
}
