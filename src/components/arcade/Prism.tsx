import React,{useState} from 'react'
function flip(a:boolean[],i:number,size:number){
 return a.map((v,k)=>Math.abs(k%size-i%size)+Math.abs(Math.floor(k/size)-Math.floor(i/size))<=1?!v:v)
}
function puzzle(n:number){
 let grid=Array<boolean>(n*n).fill(true)
 for(let j=0;j<n*2;j++)grid=flip(grid,Math.floor(Math.random()*grid.length),n)
 return grid.every(Boolean)?flip(grid,0,n):grid
}
export default function Prism(){
 const [n,size]=useState(3),[stack,set]=useState(()=>[puzzle(3)])
 const a=stack[stack.length-1],won=a.every(Boolean)
 return <div className="mx-auto max-w-lg rounded-2xl bg-gradient-to-br from-indigo-950 via-slate-950 to-violet-950 p-5 text-center">
 <p className="text-xs uppercase tracking-widest text-cyan-300">Prism Grid · {a.filter(Boolean).length}/{a.length} lit · {stack.length-1} moves</p>
 <h2 className="my-4 text-xl font-bold">{won?'Circuit complete!':'Light every crystal'}</h2>
 <p className="text-sm text-slate-300">Tap a tile to switch it and its neighbours above, below, left and right. Every puzzle starts from a solved board.</p>
 <div className="my-6 grid gap-2" style={{gridTemplateColumns:'repeat('+n+',1fr)'}}>{a.map((on,i)=><button key={i} disabled={won} aria-label={'Crystal '+(i+1)} aria-pressed={on} onClick={()=>set([...stack,flip(a,i,n)])} className="aspect-square rounded-xl border border-white/20 transition-all active:scale-90" style={{background:on?'conic-gradient(from 45deg,#164e63,#38bdf8,#e0ffff,#0891b2,#164e63)':'conic-gradient(from 45deg,#15142c,#382a62,#15142c)',boxShadow:on?'0 0 16px #22d3ee66':'none'}}/>)}</div>
 <div className="flex flex-wrap justify-center gap-4 text-sm text-cyan-200"><button disabled={stack.length<2} onClick={()=>set(stack.slice(0,-1))}>Undo</button><button onClick={()=>set([stack[0]])}>Restart</button><button onClick={()=>set([puzzle(n)])}>New grid</button><button onClick={()=>{const k=n===6?3:n+1;size(k);set([puzzle(k)])}}>{n===6?'Back to 3×3':'Larger grid'}</button></div></div>
}