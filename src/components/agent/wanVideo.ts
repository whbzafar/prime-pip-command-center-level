// A fixed, typed graph. User input is only ever a text encoder value.
export function wanGraph(brief:string, portrait:boolean, seed:number) {
  const node=(class_type:string,inputs:Record<string,unknown>)=>({class_type,inputs});
  return {
    '1':node('UNETLoader',{unet_name:'wan2.1_t2v_1.3B_fp16.safetensors',weight_dtype:'default'}),
    '2':node('CLIPLoader',{clip_name:'umt5_xxl_fp8_e4m3fn_scaled.safetensors',type:'wan',device:'default'}),
    '3':node('VAELoader',{vae_name:'wan_2.1_vae.safetensors'}),
    '4':node('CLIPTextEncode',{text:brief.trim()+', photorealistic cinematography, coherent motion, natural lighting',clip:['2',0]}),
    '5':node('CLIPTextEncode',{text:'static image, captions, watermark, distortion, blurry, flickering',clip:['2',0]}),
    '6':node('EmptyHunyuanLatentVideo',{width:portrait?480:832,height:portrait?832:480,length:81,batch_size:1}),
    '7':node('ModelSamplingSD3',{model:['1',0],shift:8}),
    '8':node('KSampler',{seed,steps:30,cfg:6,sampler_name:'uni_pc',scheduler:'simple',denoise:1,model:['7',0],positive:['4',0],negative:['5',0],latent_image:['6',0]}),
    '9':node('VAEDecode',{samples:['8',0],vae:['3',0]}),
    '10':node('CreateVideo',{images:['9',0],fps:16}),
    '11':node('SaveVideo',{video:['10',0],filename_prefix:'video/PrimeMotion',format:'mp4',codec:'h264'})
  };
}

const host='http://127.0.0.1:8188';
export async function wanVideo(brief:string,portrait:boolean,signal:AbortSignal,status:(s:string)=>void) {
  const request=async(path:string,body?:string)=>{
    const response=await fetch(host+path,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),
      credentials:'omit',redirect:'error',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body}:{})});
    if(!response.ok) throw Error('Check the local Wan weights and ComfyUI video nodes.');
    return response;
  };
  status('Checking your local renderer…');
  await request('/system_stats');
  const prompt=wanGraph(brief,portrait,crypto.getRandomValues(new Uint32Array(1))[0]);
  const {prompt_id:id}=await (await request('/prompt',JSON.stringify({prompt}))).json();
  if(typeof id!=='string'||!/^[a-z0-9-]+$/i.test(id))throw Error('Missing render ID');
  const started=Date.now();
  while(!signal.aborted&&Date.now()-started<3600000){
    status('Rendering locally · '+Math.floor((Date.now()-started)/1000)+'s');
    await new Promise(resolve=>setTimeout(resolve,3000));
    const job=(await (await request('/history/'+id)).json())[id];
    if(!job)continue;
    if(job.status?.status_str==='error')throw Error('Local render failed. Check GPU memory and ComfyUI logs.');
    const out=job.outputs?.['11'];
    const clip=(out?.images??out?.videos??out?.gifs)?.[0];
    if(!clip||!clip.filename?.endsWith('.mp4')||clip.type!=='output')throw Error('No MP4 returned');
    const blob=await (await request('/view?'+new URLSearchParams({filename:clip.filename,subfolder:clip.subfolder||'',type:'output'}))).blob();
    if(await blob.slice(4,8).text()!=='ftyp')throw Error('Invalid MP4');
    return blob;
  }
  throw Error('Check the queue on your local renderer.');
}
