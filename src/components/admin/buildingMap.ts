// Browser distribution from maplibre-gl 5.24.2 (BSD license alongside the assets).
// Keep these files out of the small VM's runtime dependency installation.
type Point = [number, number];
interface Bounds { extend(p:Point):void; contains(p:Point):boolean }
interface View {
  addControl(c:unknown):void;
  on(event:string,handler:()=>void):void;
  isStyleLoaded():boolean;
  fitBounds(b:Bounds,options:Record<string,number>):void;
  getBounds():Bounds;
  panTo(p:Point):void;
  remove():void;
}
interface Popup { setText(s:string):Popup }
interface Marker {
  setLngLat(p:Point):Marker;
  addTo(map:View):Marker;
  remove():void;
  getElement():HTMLElement;
  setPopup(p:Popup):void;
  getPopup():Popup|undefined;
}
interface Library {
  Map:new(options:Record<string,unknown>)=>View;
  NavigationControl:new()=>unknown;
  LngLatBounds:new()=>Bounds;
  Marker:new(options:{color:string})=>Marker;
  Popup:new()=>Popup;
}
export type {View,Marker};
let pending:Promise<Library>|undefined;
export function loadBuildings(){
  if(pending)return pending;
  const root='/assets/maplibre-5.24.2/maplibre-gl.';
  const css=document.createElement('link');
  const script=document.createElement('script');
  css.rel='stylesheet';
  css.href=root+'css';
  script.src=root+'js';
  const load=(el:HTMLLinkElement|HTMLScriptElement)=>new Promise<void>((resolve,reject)=>{
    el.onload=()=>resolve();
    el.onerror=()=>reject(new Error('Building map asset unavailable'));
    document.head.appendChild(el);
  });
  pending=Promise.all([load(css),load(script)]).then(()=>{
    const lib=(window as Window & {maplibregl?:Library}).maplibregl;
    if(!lib)throw new Error('Map library unavailable');
    return lib;
  }).catch(error=>{
    pending=undefined;
    css.remove();
    script.remove();
    throw error;
  });
  return pending;
}
