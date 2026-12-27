import React,{useState} from 'react'

export function WindowsSetup(){
  const [message,set]=useState('')
  const [busy,wait]=useState(false)
  async function prepare(){
    wait(true);set('Preparing the Windows package…')
    try{
      const {default:Zip}=await import('jszip')
      const zip=new Zip()
      await Promise.all(['prime-companion.mjs','prime-drive.mjs','prime-hands.ps1'].map(async name=>{
        const r=await fetch('/companion/'+name,{cache:'no-store',redirect:'error'})
        const source=await r.text()
        if(!r.ok||source.length<500||source.trimStart().startsWith('<'))throw Error('Download failed. Try again.')
        zip.file(name,source)
      }))
      zip.file('Start Prime.cmd',[
        '@echo off','cd /d "%~dp0"','where node.exe >nul 2>&1',
        'if errorlevel 1 (','  echo Install Node.js LTS from https://nodejs.org and reopen this starter.','  pause','  exit /b 1',')',
        'node.exe "%~dp0prime-companion.mjs" --guided','pause',''
      ].join('\r\n'))
      const url=URL.createObjectURL(await zip.generateAsync({type:'blob'}))
      const a=document.createElement('a')
      a.download='Prime-Windows.zip';a.href=url;a.click()
      setTimeout(()=>URL.revokeObjectURL(url),60000)
      set('Extract all files and open Start Prime.cmd on Windows.')
    }catch{set('Could not prepare the package. Check your connection and try again.')}
    finally{wait(false)}
  }
  async function pair(){
    wait(true);set('')
    try{
      const r=await fetch('/api/agent/core/companion/pair',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:'{}'})
      const data=await r.json()
      if(!r.ok||!data.ok||!/^[A-Z2-9]{8}$/.test(data.code))throw Error()
      set('Enter '+data.code+' on your own PC within '+Math.floor(data.expiresInSec/60)+' minutes. Keep the code private.')
    }catch{set('Pairing unavailable. Check your owner sign-in and retry.')}
    finally{wait(false)}
  }
  return <details className="rounded-xl border border-cyan-400/30 p-3">
    <summary className="cursor-pointer text-cyan-200">Connect a Windows PC</summary>
    <p className="my-2">Requires Node.js LTS. Extract the ZIP and open Start Prime.cmd. Enter a new code once. Leave the window open while connected. Ctrl+C disconnects.</p>
    <p className="mb-2">Pairs with primepipfx.site. File tools use Prime Workspace in your home folder. Shell commands stay off. Desktop tasks can see other windows with local approval.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg bg-cyan-300 text-black px-3 py-2" disabled={busy} onClick={prepare}>1 · Download ZIP</button>
      <button type="button" className="rounded-lg border px-3 py-2" disabled={busy} onClick={pair}>2 · Get pairing code</button>
    </div>
    <p role="status" className="mt-2 font-mono text-cyan-200">{message}</p>
  </details>
}
