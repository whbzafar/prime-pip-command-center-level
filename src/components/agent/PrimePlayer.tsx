
import React,{useEffect,useRef,useState} from 'react';
import {Download,Pause,Play,SkipForward,Upload} from 'lucide-react';
import {getMusic,songs,startMusic,stopMusic} from '../../utils/primeMusic';
import {youtubeId} from '../../utils/primeVideo';

const clock=(v:number)=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
export default function PrimePlayer({query='',source=''}:{query?:string;source?:string}){
  const [name,setName]=useState('');
  const [link,setLink]=useState(source);
  const [title,setTitle]=useState(query);
  const [embed,setEmbed]=useState('');
  const [state,sync]=useState({playing:false,t:0,total:0,index:0,url:''});
  const [warning,warn]=useState('');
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
    setEmbed('');warn('');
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
      <span>{selected?selected.style+' · '+selected.bpm+' BPM · Original instrumental':'Local audio'}</span></div>
    </div>}
    {!embed&&<>
      <input type="range" aria-label="Seek" min={0} max={state.total||1} step={.01} value={state.t} onChange={e=>{const a=getMusic().audio;if(a&&state.total)a.currentTime=Number(e.target.value);}}/>
      <div className="pa-actions">
        <button onClick={toggle}>{state.playing?<Pause/>:<Play/>}{state.playing?'Pause':'Play'}</button>
        <button onClick={()=>void play((state.index+1)%songs.length)}><SkipForward/>Next</button>
        <small>{clock(state.t)} / {clock(state.total)}</small>
        {selected && state.url && <a download={selected.title+'.wav'} href={state.url}><Download/>Save WAV</a>}
      </div></>}
    {warning&&<p role="alert">{warning}</p>}
    {songs.map((s,i)=><div className="pa-result" key={s.title}><span>{s.title}<small>{s.style} · {s.bpm} BPM</small></span>
    <div className="pa-actions"><button aria-label={'Play '+s.title} aria-pressed={i===state.index && state.playing} onClick={()=>void play(i)}><Play/>Play</button></div></div>)}
    <input type="file" ref={file} hidden accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f)void play(f);e.target.value='';}}/>
    <div className="pa-actions"><button onClick={()=>file.current?.click()}><Upload/>Play my audio file</button></div>
    <label>Song or artist<input value={title} placeholder="Find an existing recording" maxLength={180} onChange={e=>setTitle(e.target.value)}/></label>
    {title.trim()&&<div className="pa-actions"><a href={search} target="_blank" rel="noreferrer">Find on YouTube ↗</a></div>}
    <label>Play a specific video<input value={link} onChange={e=>setLink(e.target.value.trim())} placeholder="Paste a YouTube video link"/></label>
    <div className="pa-actions"><button disabled={!yt} onClick={()=>{if(yt){stopMusic();setEmbed(yt);}}}>Load player</button>
    {yt && <a href={'https://www.youtube.com/watch?v='+yt} rel="noreferrer" target="_blank">Open on YouTube ↗</a>}</div>
    <p>Audio files stay on your device. The embedded player connects to YouTube only when you load it.</p>
  </>;
}
