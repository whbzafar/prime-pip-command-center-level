
import React,{useEffect,useRef,useState} from 'react';
import {Download,Pause,Play,SkipForward,Upload} from 'lucide-react';
import {getMusic,songs,startMusic,stopMusic} from '../../utils/primeMusic';
import {youtubeId} from '../../utils/primeVideo';

const clock=(v:number)=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
function Wave({url,position}:{url:string;position:number}){
  const [bars,set]=useState<number[]>([]);
  useEffect(()=>{
    set([]);
    if(!url.startsWith('blob:')||!window.AudioContext)return;
    let valid=true;
    const ctx=new AudioContext();
    fetch(url).then(r=>r.blob()).then(async blob=>{
      if(!valid||blob.size>3000000)return;
      const data=(await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
      if(!valid)return;
      const stride=Math.max(1,Math.floor(data.length/96));
      set(Array.from({length:96},(_,i)=>{
        let hi=0;
        for(let k=i*stride;k<Math.min(data.length,(i+1)*stride);k+=7)hi=Math.max(hi,Math.abs(data[k]));
        return Math.max(1,Math.min(23,hi*23));
      }));
    }).catch(()=>{}).finally(()=>ctx.close().catch(()=>{}));
    return ()=>{valid=false;};
  },[url]);
  return bars.length?<svg aria-label="Audio waveform" viewBox="0 0 384 48" style={{width:'100%',height:48}}>{bars.map((v,i)=><rect key={i} x={4*i} width="2.5" y={24-v} height={2*v} rx="1.25" fill={i<position*96?'#43e3dd':'#7866be'}/>)}</svg>:null;
}
export default function PrimePlayer({query='',source=''}:{query?:string;source?:string}){
  const [name,setName]=useState('');
  const [link,setLink]=useState(source);
  const [title,setTitle]=useState(query);
  const [embed,setEmbed]=useState('');
  const [state,sync]=useState({playing:false,t:0,total:0,index:0,url:''});
  const [warning,warn]=useState('');
  type Track={id:string;title:string;artist:string};
  const [matches,results]=useState<Track[]>([]);
  const [status,report]=useState('');
  const [term,searchFor]=useState(query);
  const [attempt,retry]=useState(0);
  const sequence=useRef(0);
  const stream=async(track:Track)=>{
    const id=++sequence.current;
    setEmbed('');setName(track.title+' · '+track.artist);warn('');report('Opening stream…');
    const started=await startMusic(track);
    if(id===sequence.current)report(started?'':'Press Play to retry or select a different recording.');
  };
  useEffect(()=>{
    if(!term.trim())return;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),11000);
    const job=++sequence.current;
    report('Searching Audius…');results([]);
    fetch('https://api.audius.co/v1/tracks/search?limit=12&query='+encodeURIComponent(term.trim()),{signal:controller.signal})
      .then(async r=>{if(!r.ok)throw Error();return r.json()})
      .then(r=>{
        if(job!==sequence.current)return;
        const list:Track[]=r.data.filter((t:any)=>t.is_streamable&&!t.is_stream_gated&&!t.is_delete&&/^[\w-]+$/.test(t.id)).slice(0,6).map((t:any)=>({id:t.id,title:t.title,artist:t.user?.name||'Audius'}));
        results(list);
        if(!list.length)report('No public streams found. Try a different spelling or artist.');
        else void stream(list[0]);
      }).catch(()=>{if(job===sequence.current)report('Search unavailable. Try again or play a local song.');})
      .finally(()=>clearTimeout(timer));
    return ()=>{sequence.current++;clearTimeout(timer);controller.abort();};
  },[term,attempt]);
  const file=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const update=()=>{
      const {audio:a,url,current}=getMusic();
      sync({playing:!!a&&!a.paused,t:a?.currentTime||0,total:a?.duration&&Number.isFinite(a.duration)?a.duration:0,index:a?current:0,url});
    };
    update();
    const id=setInterval(update,250);
    return ()=>{clearInterval(id);};
  },[]);
  const play=async (s:number|File)=>{
    sequence.current++;report('');setEmbed('');warn('');
    if(typeof s!=='number')setName(s.name);
    if(!await startMusic(s))warn('Playback was blocked or this format is unavailable. Press Play or choose another file.');
  };
  const toggle=async()=>{
    const {audio:a}=getMusic();warn('');
    if(!a)return play(0);
    if(!a.paused)return a.pause();
    try{await a.play();}catch{warn('Cannot play this file. Try an MP3 or WAV.');}
  };
  const selected=songs[state.index];
  const yt=youtubeId(link);
  const search='https://www.youtube.com/results?search_query='+encodeURIComponent(title);
  return <>
    {embed?<iframe title="YouTube player" className="pa-film" src={'https://www.youtube-nocookie.com/embed/'+embed+'?autoplay=1'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>:
    <div className={'pa-record pa-record-'+state.index}>
      <div className={'pa-vinyl '+(state.playing?'is-playing':'')}/>
      <div><small>{state.playing?'NOW PLAYING':'PRIME AUDIO'}</small><h3>{selected?.title||name}</h3>
      <span>{selected?selected.style+' · '+selected.bpm+' BPM · Original instrumental':state.index===-2?'Streaming from Audius':'Local audio'}</span></div>
    </div>}
    {!embed&&<>
      <Wave url={state.url} position={state.t/(state.total||1)}/>
      <input type="range" aria-label="Seek" min={0} max={state.total||1} step={.01} value={state.t} onChange={e=>{const a=getMusic().audio;if(a&&state.total)a.currentTime=Number(e.target.value);}}/>
      <div className="pa-actions">
        <button onClick={toggle}>{state.playing?<Pause/>:<Play/>}{state.playing?'Pause':'Play'}</button>
        <button onClick={()=>void play((state.index+1)%songs.length)}><SkipForward/>Next</button>
        <small>{clock(state.t)} / {clock(state.total)}</small>
        {selected && state.url && <a download={selected.title+'.wav'} href={state.url}><Download/>Save WAV</a>}
      </div></>}
    {warning&&<p role="alert">{warning}</p>}
    <form onSubmit={e=>{e.preventDefault();if(title.trim()){searchFor(title.trim());retry(x=>x+1);}}}>
      <label>Song or artist<input value={title} placeholder="Search songs on Audius" maxLength={180} onChange={e=>setTitle(e.target.value)}/></label>
      <div className="pa-actions"><button disabled={!title.trim()}>Search & play</button>{title.trim()&&<a href={search} target="_blank" rel="noreferrer">Find on YouTube ↗</a>}</div>
    </form>
    {status&&<p role="status">{status}</p>}
    {matches.map(t=><div className="pa-result" key={t.id}><span>{t.title}<small>{t.artist} · Audius</small></span><div className="pa-actions"><button onClick={()=>void stream(t)}>Play</button></div></div>)}
    <small>PRIME ORIGINALS</small>
    {songs.map((s,i)=><div className="pa-result" key={s.title}><span>{s.title}<small>{s.style} · {s.bpm} BPM</small></span>
    <div className="pa-actions"><button aria-label={'Play '+s.title} aria-pressed={i===state.index && state.playing} onClick={()=>void play(i)}><Play/>Play</button></div></div>)}
    <input type="file" ref={file} hidden accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f)void play(f);e.target.value='';}}/>
    <div className="pa-actions"><button onClick={()=>file.current?.click()}><Upload/>Play my audio file</button></div>
    <details><summary>Optional YouTube player</summary><label>Play a specific video<input value={link} onChange={e=>setLink(e.target.value.trim())} placeholder="Paste a YouTube video link"/></label>
    <div className="pa-actions"><button disabled={!yt} onClick={()=>{if(yt){sequence.current++;stopMusic();setEmbed(yt);}}}>Load player</button>
    {yt && <a href={'https://www.youtube.com/watch?v='+yt} rel="noreferrer" target="_blank">Open on YouTube ↗</a>}</div>
    <p>Audio files stay on your device. The embedded player connects to YouTube only when you load it.</p></details>
  </>;
}
