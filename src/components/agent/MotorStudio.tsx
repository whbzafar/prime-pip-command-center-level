import {sceneParts,type Part} from '../../utils/sceneParts';
import {agentApi} from '../../utils/agentCloud';

import React,{useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

export default function MotorStudio({initial=''}:{initial?:string}){
  const [prompt,describe]=useState(initial),[parts,setParts]=useState<Part[]>([]),[busy,wait]=useState(false),[message,report]=useState('');
  async function create(){
    wait(true);report('');
    try{const r=await agentApi('/course-bench',{mode:'object',question:prompt});setParts(sceneParts(r.text));}
    catch(e:any){report(e.message||'Could not assemble this model.')}finally{wait(false)}
  }
  const canvas=useRef<HTMLCanvasElement>(null),paint=useRef<T.MeshPhysicalMaterial|null>(null),spin=useRef(true);
  const [failed,error]=useState(false),[moving,move]=useState(true);
  useEffect(()=>{
    if(!canvas.current)return;
    let renderer:T.WebGLRenderer;
    try{renderer=new T.WebGLRenderer({canvas:canvas.current,antialias:true,preserveDrawingBuffer:true})}catch{error(true);return}
    const r=renderer,scene=new T.Scene(), cam=new T.PerspectiveCamera(35,1,.05,80);
    cam.position.set(5.7,2.5,6.6);
    const controls=new OrbitControls(cam,r.domElement);
    controls.target.set(0,.73,0);controls.minDistance=4;controls.maxDistance=14;controls.maxPolarAngle=1.53;controls.enablePan=false;controls.enableDamping=true;controls.autoRotateSpeed=1;
    r.setPixelRatio(Math.min(devicePixelRatio,2));r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
    const pm=new T.PMREMGenerator(r),room=new RoomEnvironment(),env=pm.fromScene(room,.04);
    scene.environment=env.texture;scene.background=new T.Color('#141c2c');scene.fog=new T.FogExp2('#141c2c',.083);
    const lacquer=paint.current=new T.MeshPhysicalMaterial({color:'#ef4224',metalness:.7,roughness:.21,clearcoat:1,clearcoatRoughness:.09});
    const mat=(c:string,m=.35,h=.3)=>new T.MeshStandardMaterial({color:c,metalness:m,roughness:h});
    const tyre=mat('#181921',0,.89),chrome=mat('#c6d4e3',.94,.18),glass=mat('#142132',.68,.09),black=mat('#080b11'),trim=mat('#434956',.8);
    function put(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
      const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;
    }
    function box(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number){return put(new T.BoxGeometry(w,h,d),m,x,y,z)}
    function shell(path:number[][],m:T.Material){
      const pos:number[]=[],indices:number[]=[];
      path.forEach(([x,w,t,b],i)=>{
        for(let j=0;j<48;j++){
          const a=j*Math.PI/24,s=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.52);
          pos.push(x,(b+t)/2+s(Math.sin(a))*(t-b)/2,w*s(Math.cos(a)));
          const k=48*i+j,l=48*i+(j+1)%48;
          if(i)indices.push(k-48,k,l,l,l-48,k-48);
        }
      });
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals();put(g,m);
    }
    shell([[-2.27,0,.6,.6],[-2.25,.78,.83,.27],[-2,.92,.92,.23],[-1.45,.96,.97,.23],[-.65,.91,.91,.2],[.5,.9,.89,.2],[1.4,.96,.91,.24],[1.95,.9,.76,.22],[2.24,.8,.58,.22],[2.26,0,.4,.4]],lacquer);
    shell([[-1.85,0,.91,.91],[-1.48,.69,1.02,.83],[-.75,.78,1.37,.82],[-.48,.77,1.43,.8],[.21,.73,1.41,.81],[1.08,.77,.89,.79],[1.13,0,.84,.84]],glass);
    shell([[-.91,0,1.33,1.33],[-.67,.6,1.4,1.32],[-.42,.63,1.452,1.35],[.18,.58,1.435,1.34],[.32,0,1.39,1.39]],lacquer);
    const head=new T.MeshBasicMaterial({color:0xeaffff}),tail=new T.MeshBasicMaterial({color:0xff1429});
    for(const side of [-1,1]){
      box(2.36,.087,.13,black,0,.205,side*.92);
      box(.075,.5,.048,trim,-.42,1.09,side*.77).rotation.z=-.1;
      put(new T.SphereGeometry(.12,24,16),lacquer,.56,1,side*.99).scale.set(1.35,.53,.84);
      box(.23,.043,.35,head,2.107,.644,side*.56).rotation.z=-.48;
      box(.055,.054,.67,tail,-2.24,.715,side*.39);
      for(const x of [-1.42,1.42]){
        const wheel=(rad:number,width:number,m:T.Material,z:number)=>{const o=put(new T.CylinderGeometry(rad,rad,width,64),m,x,.43,z*side);o.rotation.x=Math.PI/2};
        wheel(.455,.075,black,.946);wheel(.43,.24,tyre,.98);wheel(.324,.03,trim,1.099);wheel(.254,.015,black,1.12);
        put(new T.TorusGeometry(.31,.018,8,64),chrome,x,.43,1.12*side);
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5;
          box(.027,.284,.02,chrome,x+.15*Math.sin(a),.43+.15*Math.cos(a),side*1.14).rotation.z=-a+.14;
        }
        wheel(.071,.03,chrome,1.15);
      }
    }
    box(.055,.14,1.24,black,2.237,.39,0);box(.25,.05,1.75,black,2.15,.228,0);
    if(parts.length){
      for(const o of scene.children)o.visible=false;
      const model=new T.Group();scene.add(model);
      for(const p of parts){
        const geometry=p.kind==='box'?new T.BoxGeometry():p.kind==='cone'?new T.ConeGeometry(.5,1,32):p.kind==='cylinder'?new T.CylinderGeometry(.5,.5,1,32):p.kind==='ring'?new T.TorusGeometry(.4,.1,12,48):new T.SphereGeometry(.5,32,18);
        const mesh=new T.Mesh(geometry,mat(p.color,.32,.35));
        mesh.position.fromArray(p.at);mesh.scale.fromArray(p.size);
        mesh.rotation.set(...p.rotation.map(T.MathUtils.degToRad) as [number,number,number]);
        mesh.castShadow=true;mesh.receiveShadow=true;model.add(mesh);
      }
      const bounds=new T.Box3().setFromObject(model),d=bounds.getSize(new T.Vector3()),k=3.2/Math.max(d.x,d.y,d.z);
      model.scale.setScalar(k);model.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-k);model.position.y+=d.y*k/2;
      controls.target.y=d.y*k/2;
    }
    const floor=put(new T.PlaneGeometry(80,80),mat('#323c50',.4,.46));floor.rotation.x=-Math.PI/2;floor.castShadow=false;
    const key=new T.DirectionalLight(0xffebda,3);key.position.set(3,6,3);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key);
    const rim=new T.DirectionalLight(0x73bfff,4);rim.position.set(-4,3,-4);scene.add(rim);
    const resize=new ResizeObserver(([e])=>{const {width,height}=e.contentRect;if(!width||!height)return;cam.aspect=width/height;cam.updateProjectionMatrix();r.setSize(width,height,false)});resize.observe(r.domElement);
    r.setAnimationLoop(()=>{if(document.hidden)return;controls.autoRotate=spin.current;controls.update();r.render(scene,cam)});
    return ()=>{r.setAnimationLoop(null);resize.disconnect();controls.dispose();scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});key.shadow.dispose();room.dispose();env.dispose();pm.dispose();r.dispose();paint.current=null};
  },[parts]);
  if(failed)return <p>3D requires WebGL 2 and graphics acceleration.</p>;
  return <><p>Describe a model. Prime assembles geometric parts you can rotate and inspect. The coupe is a sample.</p>
    <textarea aria-label="Object description" value={prompt} onChange={e=>describe(e.target.value)} placeholder="A brass telescope on a walnut tripod" maxLength={600}/>
    <div className="pa-actions"><button disabled={busy||!prompt.trim()} onClick={create}>{busy?'Modeling…':'Build 3D object'}</button><button disabled={busy} onClick={()=>setParts([])}>Sample coupe</button></div>
    {message&&<p role="alert">{message}</p>}<canvas ref={canvas} aria-label="Interactive 3D model" style={{width:'100%',height:'min(52vh,520px)',display:'block',borderRadius:14}}/>
    <p>Drag to orbit. Pinch or scroll to zoom.</p><div className="pa-actions"><input hidden={!!parts.length} aria-label="Body paint" type="color" defaultValue="#ef4224" onChange={e=>paint.current?.color.set(e.target.value)}/>
    <button onClick={()=>move(spin.current=!spin.current)}>{moving?'Pause rotation':'Rotate'}</button><button onClick={()=>{const a=document.createElement('a');a.href=canvas.current!.toDataURL();a.download='Prime-Model.png';a.click()}}>Save PNG</button></div></>;
}
