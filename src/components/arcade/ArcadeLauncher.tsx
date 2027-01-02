import React from 'react'
import {Gamepad2,X} from 'lucide-react'
const Games=React.lazy(()=>import('./Arcade'))
export default function ArcadeLauncher(){
 const ref=React.useRef<HTMLDialogElement>(null)
 const [open,set]=React.useState(false)
 return <><button type="button" title="Games" aria-label="Games" className="grid size-8 shrink-0 place-items-center rounded-xl border border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-600" onClick={()=>{ref.current?.showModal();set(true)}}><Gamepad2 size={18}/></button>
 <dialog ref={ref} aria-label="Prime Arcade" onClose={()=>set(false)} className="fixed inset-0 m-auto max-h-[94dvh] w-[960px] max-w-[96vw] overflow-auto rounded-2xl border border-slate-700 bg-slate-950 p-2 text-white backdrop:bg-black/80">
 <button type="button" className="ml-auto flex items-center gap-2 p-2 text-xs" onClick={()=>ref.current?.close()}>Close <X size={16}/></button>
 {open&&<React.Suspense fallback="Opening arcade…"><Games/></React.Suspense>}</dialog></>
}