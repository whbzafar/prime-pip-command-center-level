import * as T from 'three';
import type {Part} from '../../utils/sceneParts';
export function modelFilm(parts:Part[]){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setSize(960,960,false);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,100),group=new T.Group();
 const key=new T.DirectionalLight(0xffefd8,3),rim=new T.DirectionalLight(0x8fcfff,4);
 key.position.set(5,6,3);rim.position.set(-4,2,-5);
 scene.add(group,key,rim,new T.HemisphereLight(0xffffff,0x697994,1.6));
 const meshes=parts.map(p=>{
 const geo=p.kind==='box'?new T.BoxGeometry():p.kind==='ring'?new T.TorusGeometry(.4,.1,14,48):p.kind==='cone'?new T.ConeGeometry(.5,1,36):p.kind==='cylinder'?new T.CylinderGeometry(.5,.5,1,36):new T.SphereGeometry(.5,32,24);
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:p.color,roughness:.32,metalness:.36}));
 m.position.fromArray(p.at);m.scale.fromArray(p.size);m.rotation.set(...p.rotation.map(T.MathUtils.degToRad) as [number,number,number]); group.add(m);return m});
 const bounds=new T.Box3().setFromObject(group),center=bounds.getCenter(new T.Vector3()),radius=bounds.getSize(new T.Vector3()).length()/2;
 const pos=meshes.map(m=>m.position.clone().sub(center).divideScalar(radius));
 meshes.forEach(m=>m.scale.divideScalar(radius));
 return {paint(ctx:CanvasRenderingContext2D,w:number,h:number,t:number,pose={x:0,y:0,scale:1}){
 const angle=t*Math.PI*2, spread=Math.pow(Math.sin(angle/2),8);
 meshes.forEach((m,i)=>{m.position.copy(pos[i]).multiplyScalar(1+.27*spread);m.position.x+=spread*(i%3-1)*.12});
 camera.position.set(3.6*Math.cos(angle),.65+.72*Math.sin(2*angle),3.6*Math.sin(angle));camera.lookAt(0,0,0);
 renderer.render(scene,camera);
 const size=Math.min(w,h)*pose.scale*(1.06+.08*Math.cos(angle));
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(renderer.domElement,(w-size)/2+w*pose.x,(h-size)/2+h*pose.y,size,size);
 },dispose(){meshes.forEach(m=>{m.geometry.dispose();m.material.dispose()});renderer.dispose();renderer.forceContextLoss()}};
}