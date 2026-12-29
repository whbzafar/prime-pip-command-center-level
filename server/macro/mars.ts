// Perseverance raw-image archive. Only retain public URLs, dates and credits.
const source='https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=12&page=0&order=sol%20desc'
const seed=[{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/meda/WSM_2081_0851698153_000ECM_N0940000MEDA00000_0000LUJ01_800.jpg"},"camera":{"instrument":"SKYCAM"},"credit":"NASA/JPL-Caltech/CAB","sol":2081,"date_taken_utc":"2026-12-28T03:15:11.918","date_received":"2026-12-28T14:39:58Z","caption":"NASA's Mars Perseverance rover acquired this image using the SkyCam, an upward-facing camera located on the top deck of the rover."},{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR7_2081_0851694158_488EBY_N0940000ZCAM01019_0340LMJ01_800.jpg"},"camera":{"instrument":"MCZ_RIGHT"},"credit":"NASA/JPL-Caltech/ASU","sol":2081,"date_taken_utc":"2026-12-28T02:08:50.895","date_received":"2026-12-28T06:22:58Z","caption":"NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera."},{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR7_2081_0851694158_488ECM_N0940000ZCAM01019_0340LMJ01_800.jpg"},"camera":{"instrument":"MCZ_RIGHT"},"credit":"NASA/JPL-Caltech/ASU","sol":2081,"date_taken_utc":"2026-12-28T02:08:50.895","date_received":"2026-12-28T06:13:03Z","caption":"NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera."},{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZL7_2081_0851694158_488EBY_N0940000ZCAM01019_0340LMJ01_800.jpg"},"camera":{"instrument":"MCZ_LEFT"},"credit":"NASA/JPL-Caltech/ASU","sol":2081,"date_taken_utc":"2026-12-28T02:08:49.903","date_received":"2026-12-28T06:22:58Z","caption":"NASA's Mars Perseverance rover acquired this image using its Left Mastcam-Z camera."},{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZL7_2081_0851694158_488ECM_N0940000ZCAM01019_0340LMJ01_800.jpg"},"camera":{"instrument":"MCZ_LEFT"},"credit":"NASA/JPL-Caltech/ASU","sol":2081,"date_taken_utc":"2026-12-28T02:08:49.903","date_received":"2026-12-28T06:13:03Z","caption":"NASA's Mars Perseverance rover acquired this image using its Left Mastcam-Z camera."},{"image_files":{"medium":"https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR2_2081_0851694113_488ECM_N0940000ZCAM01019_034080J01_800.jpg"},"camera":{"instrument":"MCZ_RIGHT"},"credit":"NASA/JPL-Caltech/ASU","sol":2081,"date_taken_utc":"2026-12-28T02:08:06.901","date_received":"2026-12-28T06:13:03Z","caption":"NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera."}]
export function validatedMars(rows:any[],now:number){
 if(!Array.isArray(rows))return []
 return rows.filter(r=>{
   const date=Date.parse(String(r?.date_taken_utc).replace(/Z?$/,'Z')),received=Date.parse(r?.date_received)
   return Number.isInteger(r?.sol)&&typeof r.camera?.instrument==='string'&&typeof r.credit==='string'&&date<=received&&received<=now&&
    /^https:\/\/mars\.nasa\.gov\/mars2020-raw-images\/[\w./-]+\.jpg$/.test(r.image_files?.medium)
 }).map(r=>({sol:r.sol,date_taken_utc:r.date_taken_utc,date_received:r.date_received,credit:r.credit,
    image_files:{medium:r.image_files.medium},camera:{instrument:r.camera.instrument},caption:String(r.caption||'').slice(0,1000)}))
 .sort((a,b)=>String(b.date_taken_utc).localeCompare(a.date_taken_utc)).slice(0,12)
}
let images=validatedMars(seed,Date.now()),next=0,checked=0,failed=false,pending:Promise<void>|undefined
export async function mars(){
 if(Date.now()>=next){
   pending??=(async()=>{
     try{
       const r=await fetch(source,{signal:AbortSignal.timeout(35000)})
       if(!r.ok)throw Error()
       const fresh=validatedMars((await r.json()).images,Date.now())
       if(!fresh.length||images.length&&fresh[0].date_taken_utc<images[0].date_taken_utc)throw Error()
       images=fresh;checked=Date.now();failed=false;next=checked+240000
     }catch{failed=true;next=Date.now()+60000}
   })().finally(()=>{pending=undefined})
   if(!checked)await Promise.race([pending,new Promise<void>(resolve=>setTimeout(resolve,1800))])
 }
 return {images,checked,delayed:failed||!checked}
}
