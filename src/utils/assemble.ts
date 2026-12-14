import {agentApi} from './agentCloud';
import {sceneParts,type Part} from './sceneParts';
export function telescope(brief:string){
 const parts:Part[]=[];
 const metal=/walnut|wood/i.test(brief)?'#7f492d':'#64748b',black='#172133',glass='#52c7df',gold='#e7ae53';
 const shell=/brass|gold/i.test(brief)?gold:/red/i.test(brief)?'#b62942':/blue/i.test(brief)?'#185ea8':'#edf2f7';
 function add(name:string,kind:string,color:string,size:number[],at:number[],rotation=[0,0,0]){parts.push({name,kind,color,size,at,rotation})}
 function axial(name:string,color:string,d:number,length:number,z:number,y=2.3,x=0){
 add(name,'cylinder',color,[d,length,d],[x,y,z],[90,0,0])}
 for(let i=0;i<3;i++){
 const a=i*Math.PI*2/3;
 for(let j=0;j<14;j++){
 const t=j/13;
 add(j===0?'Rubber foot':j<6?'Lower strut':'Tripod rail','cylinder',j===0?black:j===6?gold:metal,[.106,.165,.106],[Math.sin(a)*(.94-.83*t),.07+1.43*t,Math.cos(a)*(.94-.83*t)],[Math.cos(a)*-30,0,Math.sin(a)*30])}}
 add('Azimuth base','cylinder',black,[.54,.18,.54],[0,1.56,0]);
 add('Fork','box',metal,[.18,.5,.3],[0,1.87,0]);
 axial('Optical tube',shell,.6,2.25,0);
 for(const z of [-1.08,-.45,.45,1.08])axial('Clamping band',black,.64,.08,z);
 for(const z of [-.45,.45]) add('Saddle','box',black,[.28,.17,.14],[0,1.95,z]);
 axial('Objective housing',black,.71,.32,1.27);
 axial('Objective lens',glass,.63,.04,1.43);
 axial('Aperture ring',gold,.72,.025,1.39);
 axial('Focuser',metal,.4,.34,-1.25);
 axial('Eyepiece',black,.23,.32,-1.55);
 axial('Eye lens',glass,.18,.02,-1.72);
 axial('Finder',black,.126,.76,-.6,2.77);
 axial('Finder lens',glass,.11,.02,-.214,2.77);
 add('Finder bracket','box',metal,[.06,.22,.1],[0,2.68,-.65]);
 for(let j=0;j<6;j++)axial('Internal baffle',metal,.49,.026,-.89+j*.35);
 for(let j=0;j<12;j++)axial('Retaining screw',metal,.025,.024,1.436,2.3+.334*Math.sin(j*Math.PI/6),.334*Math.cos(j*Math.PI/6));
 return parts;
}
export async function assemble(prompt:string,image?:string){
 if(!image&&/\btelescope\b/i.test(prompt)&&prompt.length<85&&!/space telescope|hubble|webb|radio|observatory|reflector|satellite/i.test(prompt))return telescope(prompt);
 const get=async(question:string)=>(await agentApi('/course-bench',{mode:'object',question,image})).text;
 const first=await get(prompt);
 try{return sceneParts(first)}catch{
 return sceneParts(await get('Regenerate as compact valid JSON with 14-20 named parts. Include rotation [0,0,0] where unrotated. Object '+prompt.slice(0,1600)))}
}