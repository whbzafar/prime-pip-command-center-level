import {agentApi} from '../../utils/agentCloud';
import React, { useEffect, useRef, useState } from 'react';
import { BoxGeometry, OctahedronGeometry, TorusGeometry, IcosahedronGeometry, TorusKnotGeometry, WireframeGeometry, Vector3, Euler } from 'three';
import { Download, Film, Pause, Play } from 'lucide-react';
import { saveBlob, soundtrack, tracks } from './primeAudio';

const palettes = {
  Aurora: ['#100a28','#9d7aff','#5ef0db'],
  Ocean: ['#021b29','#008ee2','#94fff0'],
  Ember: ['#280b18','#ff5066','#ffd194'],
};
type Theme = keyof typeof palettes;
function geometry(shape:number){
 return [
 ()=>new TorusKnotGeometry(.91,.285,96,9,2,3),
 ()=>new IcosahedronGeometry(1.4,2),
 ()=>new BoxGeometry(1.9,1.9,1.9,4,4,4),
 ()=>new TorusGeometry(1,.35,16,64),
 ()=>new OctahedronGeometry(1.5,0)
 ][shape]();
}
export function motionObj(shape:number){
 const source=geometry(shape);
 const mesh=source.index?source.toNonIndexed():source;
 const p=mesh.getAttribute('position');
 const lines=['o PrimeMotion'];
 for(let i=0;i<p.count;i++)lines.push('v '+p.getX(i)+' '+p.getY(i)+' '+p.getZ(i));
 for(let i=1;i<=p.count;i+=3)lines.push('f '+i+' '+(i+1)+' '+(i+2));
 if(mesh!==source)mesh.dispose();source.dispose();
 return lines.join('\n')+'\n';
}
function draw(canvas:HTMLCanvasElement, title:string, theme:Theme, shape:number) {
  const ctx = canvas.getContext('2d')!;
  const [dark, mid, light] = palettes[theme];
  const geom=geometry(shape);
  const wire = new WireframeGeometry(geom);
  const p = wire.getAttribute('position');
  const v = new Vector3();
  const projection = new Float32Array(p.count*3);
  const paint = (phase:number) => {
    const a = phase*Math.PI*2;
    const scenes=title.split(/\n/).map(line=>line.trim()).filter(Boolean).slice(0,8);
    const index=Math.floor(phase*scenes.length),step=phase*scenes.length-index;
    const caption=scenes[index]||'Prime';
    const bg = ctx.createRadialGradient(910,338,24,900,350,820);
    bg.addColorStop(0,mid+'66');bg.addColorStop(1,dark);
    ctx.fillStyle=dark;ctx.fillRect(0,0,1280,720);
    ctx.fillStyle=bg;ctx.fillRect(0,0,1280,720);
    ctx.fillStyle=light+'30';
    for(let x=40;x<1280;x+=40) for(let y=40;y<720;y+=40) ctx.fillRect(x,y,1.6,1.6);
    const euler = new Euler(.36*Math.sin(a)+.2,a,.28*Math.cos(a));
    for(let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i).applyEuler(euler);
      const k = 835/(4.8-v.z);
      projection[i*3]=938+v.x*k; projection[i*3+1]=360+v.y*k; projection[i*3+2]=v.z;
    }
    for(let layer=0;layer<6;layer++) {
      ctx.beginPath();
      for(let i=0;i<projection.length;i+=6) {
        if (Math.max(0,Math.min(5,Math.floor((projection[i+2]+projection[i+5])+3)))!==layer) continue;
        ctx.moveTo(projection[i],projection[i+1]);ctx.lineTo(projection[i+3],projection[i+4]);
      }
      ctx.strokeStyle = layer<3 ? mid : light;
      ctx.lineWidth=.8+layer*.23; ctx.globalAlpha=.10+layer*.15; ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.fillStyle=light;ctx.fillRect(76,104,40,4);
    ctx.font='600 21px monospace';ctx.fillText('P R I M E   /   S T U D I O',136,114);
    ctx.fillStyle='#f8faff';ctx.font='800 76px sans-serif';
    const lines:string[]=[];
    ctx.globalAlpha=Math.min(1,.25+step*6,.25+(1-step)*6);
    for(const word of caption.trim().split(/\s+/)) {
      const last=lines.at(-1);
      if(last && (lines.length>=4 || ctx.measureText(last+' '+word).width<590)) lines[lines.length-1]+=' '+word;
      else lines.push(word);
    }
    lines.forEach((l,i)=>ctx.fillText(l,74,386-(lines.length-1)*44+i*88+5*Math.sin(a),570));
    ctx.globalAlpha=1;ctx.fillStyle=light;ctx.font='500 18px monospace';
    ctx.fillText((index+1)+' / '+scenes.length+'    '+theme.toUpperCase(),78,635);
    ctx.fillRect(78,659,440*phase,2);
  };
  return {paint,dispose(){geom.dispose();wire.dispose();}};
}

export default function PrimeMotion({title,theme}:{title?:string;theme?:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const [text,setText]=useState(title||'A different perspective');
  const [prompt,brief]=useState(title||''),[pending,wait]=useState(false);
  const [seconds,duration]=useState(3);
  const length=Math.max(1,text.split('\n').filter(x=>x.trim()).slice(0,8).length)*seconds*1000;
  const [palette,setPalette]=useState<Theme>(theme && Object.hasOwn(palettes,theme)?theme as Theme:'Aurora');
  const [shape,setShape]=useState(0);
  const [frame,scrub]=useState(0);
  const [moving,setMoving]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [recording,setRecording]=useState(false);
  const [error,setError]=useState('');
  const stop = useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>()=>{
    stop.current?.();
  },[]);
  useEffect(()=>{
    const render=draw(ref.current!,text,palette,shape);
    let id=0,last=-100;
    const start=performance.now();
    const tick=(t:number)=>{
      if(t-last>=32){last=t;render.paint(!moving&&!recording?frame:((t-start)%length)/length);}
      if(moving || recording) id=requestAnimationFrame(tick);
    };
    tick(start);
    return ()=>{cancelAnimationFrame(id);render.dispose();};
  },[text,palette,shape,moving,recording,length,frame]);
  const clip=()=>{
    const canvas=ref.current;
    if(!canvas || recording) return;
    let stream:MediaStream|undefined;
    try {
      setError('');
      stream=canvas.captureStream(30);
      const mime=['video/webm;codecs=vp8','video/webm','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mime) throw new Error();
      const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
      const chunks:Blob[]=[];
      let disposed=false;
      rec.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      rec.onstop=()=>{
        stream?.getTracks().forEach(t=>t.stop());
        if(disposed) return;
        setRecording(false);
        if(chunks.length) saveBlob(new Blob(chunks,{type:mime}),'Prime.'+(mime.includes('mp4')?'mp4':'webm'));
        else setError('No frames were recorded. Keep this window visible or export a PNG.');
      };
      rec.start();setRecording(true);
      const timer=window.setTimeout(()=>{if(rec.state!=='inactive')rec.stop();},length);
      stop.current=()=>{disposed=true;clearTimeout(timer);if(rec.state!=='inactive')rec.stop();stream?.getTracks().forEach(t=>t.stop());};
    } catch {
      stream?.getTracks().forEach(t=>t.stop());
      setError('Recording is unavailable in this browser. You can still save an image.');
    }
  };
  const track=Object.keys(palettes).indexOf(palette);
  return <div className="prime-motion">
    <p>Create a short animated explainer. Describe a topic or write one caption per scene, then export the animation as a silent video.</p>
    <textarea aria-label="Video brief" placeholder="Explain my course in four scenes" value={prompt} maxLength={3000} onChange={e=>brief(e.target.value)}/>
    <div className="pa-actions"><button disabled={recording||pending||!prompt.trim()} onClick={async()=>{
      wait(true);setError('');
      try{const r=await agentApi('/course-bench',{mode:'motion',question:prompt});setText(r.text.split('\n').filter(Boolean).slice(0,8).join('\n'));setMoving(true)}
      catch(e:any){setError(e.message)}finally{wait(false)}
    }}>{pending?'Writing scenes…':'Draft scenes'}</button>
    {[2,3,5].map(n=><button disabled={recording} key={n} aria-pressed={n===seconds} onClick={()=>duration(n)}>{n}s per scene</button>)}</div>
    <label>Frame preview <input type="range" min="0" max="0.999" step="0.001" disabled={recording} value={frame} onChange={e=>{setMoving(false);scrub(+e.target.value)}}/> {(frame*length/1000).toFixed(1)}s</label>
    <canvas ref={ref} width={1280} height={720} aria-label="Animated 3D title preview"/>
    <label>Scenes · up to 8<textarea rows={5} value={text} disabled={recording} maxLength={800} onChange={e=>setText(e.target.value)}/></label>
    <div className="pa-actions">{(Object.keys(palettes) as Theme[]).map(p=><button key={p} aria-pressed={palette===p} disabled={recording} onClick={()=>setPalette(p)}><i style={{background:palettes[p][1]}}/>{p}</button>)}
    <select aria-label="3D object" disabled={recording} value={shape} onChange={e=>setShape(+e.target.value)}>{['Knot','Sphere','Cube','Ring','Crystal'].map((name,i)=><option key={name} value={i}>{name}</option>)}</select>
 <button onClick={()=>saveBlob(new Blob([motionObj(shape)],{type:'text/plain'}),'PrimeMotion.obj')}><Download/>OBJ mesh</button>
    <button disabled={recording} onClick={()=>setMoving(!moving)}>{moving?<Pause/>:<Play/>}{moving?'Pause':'Play'}</button></div>
    <div className="pa-actions"><button onClick={()=>ref.current?.toBlob(blob=>blob && saveBlob(blob,'Prime.png'))}><Download/>PNG</button>
    <button disabled={recording} onClick={clip}><Film/>{recording?'Recording…':(length/1000)+'s video'}</button>
    <button onClick={()=>saveBlob(soundtrack(track),tracks[track]+'.wav')}><Download/>WAV</button></div>
    <p>1280 × 720 · Import the image or silent clip into Canva. The instrumental loop downloads separately.</p>
    {error && <p role="alert">{error}</p>}
  </div>;
}
