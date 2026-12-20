import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { getStoredUser } from '../utils/authClient';
import './TerminalThemes.css';
export const palettes = [
  ['Carbon', '080b12', '1f2937', 'cbd5e1'],
  ['Atlantic', '031329', '124479', '80ceff'],
  ['Steel', '141d27', '364656', 'accdf5'],
  ['Emerald', '031a18', '07564c', '66f2ca'],
  ['Gold reserve', '15110a', '584222', 'ffdd89'],
  ['Laser', '080521', '542584', '56ffff'],
  ['Hot pink', '1b0522', '891164', 'ff92db'],
  ['Electric lime', '071405', '325110', 'baff54'],
  ['Ultraviolet', '100625', '40209d', 'c5abff'],
  ['Arcade', '090a28', '0a5379', 'ff92dd'],
  ['Glacier', '071727', '22586e', 'bdf8ff'],
  ['Forest', '061911', '1a462c', '98f6b6'],
  ['Lagoon', '031c27', '006570', '71eae3'],
  ['Amethyst', '1e142e', '582e72', 'dfb7ff'],
  ['Midnight', '040719', '1a2770', '91a8ff'],
  ['Ember', '1c0b09', '722612', 'ffaf76'],
  ['Rosewood', '210d18', '642637', 'fca4b9'],
  ['Espresso', '19110e', '493022', 'efcea9'],
  ['Dusk', '171027', '613462', 'ffbe9b'],
  ['Copper', '1d1513', '59372c', 'fabb94'],
  ['March 23', '031815','00664b','a6ffda'],
];
const scenes=['Alpine rise','Beyond the horizon','Still waters','Canopy','First light','Cosmic dust','Nightfall','Mist valley','Open road','City pulse','Starlight','Pine trails','Ocean swell','Wild garden','Milky Way','Rolling hills','In bloom','Silk dunes','Highlands','Desert sun','Winds of Pakistan'];
export function TerminalThemes() {
  const key = 'prime:palette:' + (getStoredUser()?.id || 'guest');
  const [name, set] = useState(() => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });
  const [scene,setScene]=useState(()=>{try{return localStorage.getItem(key+':scene')==='yes'}catch{return false}})
  const [compact,setCompact]=useState(()=>{try{return localStorage.getItem(key+':density')==='compact'}catch{return false}})
  useEffect(()=>{
    try{
      localStorage.setItem(key+':scene',scene?'yes':'no')
      localStorage.setItem(key+':density',compact?'compact':'regular')
    }catch{}
  },[scene,compact,key])
  const [contrast,setContrast]=useState(()=>{try{return Number(localStorage.getItem(key+':shade')||55)}catch{return 55}})
  useEffect(()=>{
    document.documentElement.style.setProperty('--pp-shade',contrast+'%')
    try{localStorage.setItem(key+':shade',String(contrast))}catch{}
    return ()=>document.documentElement.style.removeProperty('--pp-shade')
  },[contrast,key])
  const [show, open] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const h = document.documentElement,
      p = palettes.find((t) => t[0] === name);
    if (p) {
      const i=palettes.indexOf(p);
      h.dataset.primePalette = name;
      h.dataset.sceneStyle=['editorial','neon','natural','cinema','breeze'][Math.floor(i/5)];
      h.dataset.density=compact?'compact':'regular';
      h.style.setProperty('--pp-landscape', !scene?'radial-gradient(ellipse at 80% 0%,var(--pp-tint),transparent 75%)':'url("/scenes/'+(i===20?15:i)+'.webp")');
      h.style.setProperty('--pp-radius',[12,22,16,26,9][i%5]+'px');
      ['--pp-base', '--pp-tint', '--pp-focus'].forEach((v, i) => h.style.setProperty(v, '#' + p[i + 1]));
    }
    return () => {
      delete h.dataset.density; delete h.dataset.primePalette; delete h.dataset.sceneStyle;h.style.removeProperty('--pp-landscape');h.style.removeProperty('--pp-radius');
      ['--pp-base', '--pp-tint', '--pp-focus'].forEach((v) => h.style.removeProperty(v));
    };
  }, [name,scene,compact]);
  useEffect(() => {
    if (show) dialog.current?.showModal();
  }, [show]);
  const pick = (s: string) => {
    set(s);
    try {
      localStorage.setItem(key, s);
    } catch {}
  };
  return (
    <>
      <button
        type="button"
        title="Themes"
        aria-label="Themes"
        onClick={() => open(true)}
        className="rounded-xl border border-white/20 bg-slate-950 p-2 text-white"
      >
        <Palette size={16} />
      </button>
      {show &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label="Choose a theme"
            className="pp-pal"
            onClose={() => open(false)}
            onClick={(e) => {
              if (e.target === dialog.current) dialog.current.close();
            }}
          >
            <div className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Terminal themes</h2>
                <button onClick={() => dialog.current?.close()} aria-label="Close themes">
                  <X />
                </button>
              </div>
              <div className="my-3 flex flex-wrap gap-4 text-sm">
                <label><input type="checkbox" checked={scene} onChange={e=>setScene(e.target.checked)}/> Wallpaper</label>
                <label><input type="checkbox" checked={compact} onChange={e=>setCompact(e.target.checked)}/> Compact panels</label>
              </div>
              {scene && <label className="pp-shade">Scene dimming <input type="range" min="25" max="90" value={contrast} onChange={e=>setContrast(Number(e.target.value))}/> {contrast}%</label>}
              {['Professional', 'Neon', 'Elements', 'Warm tones','Pakistan Day'].map((group, i) => (
                <section className="mt-4" key={group}>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">{group}</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {palettes.slice(i * 5, i * 5 + 5).map(([label, a, b, c], j) => (
                      <button
                        key={label}
                        aria-pressed={name === label}
                        onClick={() => pick(label)}
                        style={{
                          background:'#'+b,minHeight:128,boxShadow:name===label?'0 0 0 2px #'+c:'',
                          borderColor: name === label ? '#' + c : '#ffffff26',
                        }}
                        className="pp-scene-tile rounded-xl border p-3 text-left text-xs text-white"
                      >
                        {scene ? <img alt="" loading="lazy" decoding="async" src={'/scenes/'+(i===4?15:i*5+j)+'.webp'}/> : <span aria-hidden className="mb-3 block border p-2" style={{background:'#'+a,borderColor:'#'+c+'55',borderRadius:[6,14,9,18,4][j]}}><span className="block h-1 w-3/4 rounded" style={{background:'#'+c}}/><span className="mt-2 block h-1 w-1/2 rounded bg-white/50"/></span>}
                        <span style={{ color: '#' + c }} className="mb-2 flex justify-between">
                          <i className="h-1.5 w-7 rounded-full bg-current" />
                          {name === label && <Check size={12} />}
                        </span>
                        <b>{scenes[i*5+j]}</b><br/>{label}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <div className="mt-5 flex justify-between">
                <button onClick={() => pick('')}>Restore original</button>
                <button
                  className="rounded-lg bg-white px-4 py-2 font-bold text-black"
                  onClick={() => dialog.current?.close()}
                >
                  Done
                </button>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
