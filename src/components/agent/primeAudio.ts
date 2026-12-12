/** Local, loopable instrumental tracks. No sample library, microphone or network. */
export const tracks = ['Still water', 'Daybreak', 'Monsoon'] as const;
export function soundtrack(style:number, seconds=12) {
  const hz = 22050, samples = new Int16Array(hz*seconds);
  const notes = [[0,7,14,16,11,7,14,7],[4,7,12,16,14,11,7,12],[0,3,10,7,14,12,7,3]][style] || [0];
  let noise = 0, seed = 314159;
  const tau = Math.PI*2;
  for(let i=0;i<samples.length;i++){
    const t = i/hz, beat = t/(style===1 ? .375 : .75), age = beat % 1;
    const tone = 220 * 2 ** (notes[Math.floor(beat)%notes.length]/12);
    const pluck = Math.sin(tau*tone*t)*Math.sin(age*Math.PI)*Math.exp(-age*3);
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    noise = noise*.94 + .06*(seed/2147483648-1);
    const pad = Math.sin(tau*110*t)+.55*Math.sin(tau*165*t)+.3*Math.sin(tau*220.25*t);
    const rain = style===2 ? 1.6 : .18;
    const fade = Math.min(1,t*5,(seconds-t)*5);
    samples[i] = Math.round(7500*fade*(.22*pad+pluck+rain*noise)*(.75+.25*Math.sin(tau*t/6)));
  }
  const buffer = new ArrayBuffer(44+samples.byteLength);
  const view = new DataView(buffer);
  const tag=(i:number,v:string)=>[...v].forEach((c,k)=>view.setUint8(i+k,c.charCodeAt(0)));
  tag(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);tag(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,hz,true);view.setUint32(28,hz*2,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,samples.byteLength,true);
  new Int16Array(buffer,44).set(samples);
  return new Blob([buffer],{type:'audio/wav'});
}

export function saveBlob(blob:Blob, name:string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href=url; a.download=name; a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
}
