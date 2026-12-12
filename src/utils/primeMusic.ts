
export const songs = [
  {title:'Midnight Crossing', style:'Electronic', bpm:112, tonic:146.83, scale:[0,2,3,5,7,8,10], roots:[0,5,2,6], hook:[7,9,11,9,7,4,5,6]},
  {title:'Punjab Skies', style:'Folk pop', bpm:124, tonic:164.81, scale:[0,1,4,5,7,8,10], roots:[0,3,0,6], hook:[7,8,9,11,10,9,8,7]},
  {title:'After the Rain', style:'Lo-fi', bpm:88, tonic:130.81, scale:[0,2,3,5,7,9,10], roots:[0,3,5,4], hook:[11,9,8,9,7,5,4,6]},
  {title:'Glass Choir',style:'Synthesized vowel vocals',bpm:96,tonic:130.81,scale:[0,2,3,5,7,8,10],roots:[0,5,3,4],hook:[7,9,11,12,11,9,8,7]},
] as const;
const hz=22050;
const tau=2*Math.PI;
export function composeSong(index:number) {
  const song=songs[index] || songs[0];
  const beat=60/song.bpm;
  const n=Math.ceil(beat*4*12*hz);
  const mix=new Float32Array(n);
  const pitch=(degree:number)=>song.tonic*2**(Math.floor(degree/7)+song.scale[degree%7]/12);
  function note(start:number, length:number, frequency:number, amount:number, type:'pad'|'bass'|'pluck'){
    const at=Math.round(start*beat*hz), duration=length*beat;
    for(let j=0;j<duration*hz && at+j<n;j++){
      const t=j/hz, phase=t*frequency*tau;
      const gain=amount*Math.min(1,t/(type==='pad' ? .11:.006),(duration-t)/.04);
      mix[at+j]+=gain*(type==='pluck'
        ?(Math.sin(phase+Math.sin(phase*2.01)*1.3*Math.exp(-9*t))+.22*Math.sin(phase*2))*Math.exp(-4*t)
        :type==='bass' ? Math.sin(phase)+.19*Math.sin(phase*2)
        :.55*Math.sin(phase)+.45*Math.sin(phase*1.005));
    }
  }
  let seed=19337;
  function drum(start:number, kick:boolean, snare:boolean){
    const at=Math.round(start*beat*hz);
    for(let j=0;j<hz*.34 && at+j<n;j++){
      const t=j/hz;
      seed=Math.imul(seed,16807)>>>0;
      mix[at+j]+=(kick ? .39*Math.sin(tau*(46*t+1.52*(1-Math.exp(-54*t))))*Math.exp(-12*t):0)
        +(seed/2147483648-1)*(snare ? .155*Math.exp(-21*t):.069*Math.exp(-95*t));
    }
  }
  for(let bar=0;bar<12;bar++){
    const root=song.roots[bar%4], time=bar*4;
    for(const d of [0,2,4]) note(time,3.96,pitch(root+d),.094,'pad');
    for(let i=0;i<8;i++){
      const step=time+i*.5+(i%2 && index===2 ? .0625:0);
      if(bar>=2 && bar<11) drum(step,i===0||i===4||i===3&&index===1,i===2||i===6);
      if(i===0 || i===4 || i===7) note(step,i===7 ? .38:1.45,pitch(root)/2,.205,'bass');
      if(bar===11 && i>0 || i===3 && bar%2===0)continue;
      const d=bar===11?7:song.hook[(i+(bar%2)*3)%8]+(bar>=8 && bar<10?2:0);
      if(index===3&&i%2===0){
        const f=pitch(d),at=Math.round(step*beat*hz);
        const vowels=[[730,1090,2440],[270,2290,3010],[450,800,2830],[530,1840,2480]][(bar+i/2)%4];
        for(let k=1;k<=13;k++){
          const weight=.035/k+vowels.reduce((v,a,j)=>v+.105/(j+1)*Math.exp(-(((f*k-a)/150)**2)),0);
          if(weight<.004)continue;
          for(let j=0;j<beat*hz&&at+j<n;j++){
            const t=j/hz;
            mix[at+j]+=weight*Math.sin(k*(tau*f*t+.21*Math.sin(5.3*tau*t)))*Math.min(1,t/.07,(beat-t)/.13);
          }
        }
      }
      note(step,bar===11?2.8:.74,pitch(d),.245,'pluck');
      if(i%2===0)note(step+.75,.52,pitch(d),.065,'pluck');
    }
  }
  const data=new ArrayBuffer(44+n*2), v=new DataView(data);
  const ascii=(i:number,s:string)=>[...s].forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)));
  ascii(0,'RIFF');v.setUint32(4,36+n*2,true);ascii(8,'WAVEfmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,hz,true);v.setUint32(28,hz*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++) v.setInt16(44+2*i,Math.tanh(mix[i]*1.5)*Math.min(1,(n-i)/hz)*31500,true);
  return new Blob([data],{type:'audio/wav'});
}
export function pickSong(text:string) {
  return /punjabi|saraiki|desi|folk|bhangra|پنجابی/i.test(text)?1:/lo.?fi|slow|relax|study|calm|sad/i.test(text)?2:0;
}

const player = () => new Audio();
let audio: HTMLAudioElement | null=null;
let url='';
let current=-1;
export function stopMusic(){
  if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null;}
  if(url.startsWith('blob:')) URL.revokeObjectURL(url);
  url='';current=-1;
}
export function getMusic(){return {audio,url,current};}
export function startMusic(input:number|File|{id:string}) {
  stopMusic();
  const next=player();
  current=typeof input==='number'?input:'id' in input?-2:-1;
  url=typeof input==='object'&&'id' in input?'https://api.audius.co/v1/tracks/'+encodeURIComponent(input.id)+'/stream':URL.createObjectURL(typeof input==='number'?composeSong(input):input);
  audio=next;next.src=url;next.volume=.42;next.loop=current!==-2;
  return next.play().then(()=>audio===next&&!next.paused).catch(()=>false);
}
