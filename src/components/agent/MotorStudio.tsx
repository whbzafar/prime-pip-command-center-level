import {assemble} from '../../utils/assemble';
import { type Part } from '../../utils/sceneParts';


import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export default function MotorStudio({ initial = '' }: { initial?: string }) {
  const [reference,setReference]=useState<string>();
  const [prompt, describe] = useState(initial),
    [parts, setParts] = useState<Part[]>([]),
    [busy, wait] = useState(false),
    [message, report] = useState('');
  const view = useRef<HTMLDivElement>(null),
    exporter = useRef<() => Promise<void>>(async () => {}),
    reset = useRef(() => {});
  const [cut,cutaway]=useState(false);
  const section=useRef(false);section.current=cut;
  const [part, inspect] = useState(''),
    [time, setTime] = useState(0),
    [animated, animate] = useState(false),
    [solo, isolate] = useState(false);
  const state = useRef({ time, animated, solo });
  state.current = { time, animated, solo };
  const started=useRef(false)
  useEffect(()=>{
    if(started.current||!initial.trim()||/^(?:open|launch)\b/i.test(initial))return
    started.current=true
    void create()
  },[initial])
  async function create() {
    wait(true);
    report('');
    try {
      setParts(await assemble(prompt,reference));
    } catch (e: any) {
      report(e.message || 'Could not assemble this model.');
    } finally {
      wait(false);
    }
  }
  const canvas = useRef<HTMLCanvasElement>(null),
    paint = useRef<T.MeshPhysicalMaterial | null>(null),
    spin = useRef(true);
  const [failed, error] = useState(false),
    [moving, move] = useState(true);
  useEffect(() => {
    if (!canvas.current) return;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas: canvas.current,
        antialias: true,
        preserveDrawingBuffer: true,
      });
    } catch {
      error(true);
      return;
    }
    const r = renderer,
      scene = new T.Scene(),
      cam = new T.PerspectiveCamera(35, 1, 0.05, 80);
    cam.position.set(5.7, 2.5, 6.6);
    const controls = new OrbitControls(cam, r.domElement);
    controls.target.set(0, 0.73, 0);
    controls.minDistance = 0.12;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI;
    controls.enablePan = true;
    controls.enableDamping = true;
    controls.autoRotateSpeed = 1;
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = T.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    const pm = new T.PMREMGenerator(r),
      room = new RoomEnvironment(),
      env = pm.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.background = new T.Color('#141c2c');
    scene.fog = new T.FogExp2('#141c2c', 0.083);
    const lacquer = (paint.current = new T.MeshPhysicalMaterial({
      color: '#ef4224',
      metalness: 0.7,
      roughness: 0.21,
      clearcoat: 1,
      clearcoatRoughness: 0.09,
    }));
    const mat = (c: string, m = 0.35, h = 0.3) =>
      new T.MeshStandardMaterial({ color: c, metalness: m, roughness: h });
    const tyre = mat('#181921', 0, 0.89),
      chrome = mat('#c6d4e3', 0.94, 0.18),
      glass = mat('#142132', 0.68, 0.09),
      black = mat('#080b11'),
      trim = mat('#434956', 0.8);
    function put(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
      const o = new T.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      scene.add(o);
      return o;
    }
    function box(w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number) {
      return put(new T.BoxGeometry(w, h, d), m, x, y, z);
    }
    function shell(path: number[][], m: T.Material) {
      const pos: number[] = [],
        indices: number[] = [];
      path.forEach(([x, w, t, b], i) => {
        for (let j = 0; j < 48; j++) {
          const a = (j * Math.PI) / 24,
            s = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.52);
          pos.push(x, (b + t) / 2 + (s(Math.sin(a)) * (t - b)) / 2, w * s(Math.cos(a)));
          const k = 48 * i + j,
            l = 48 * i + ((j + 1) % 48);
          if (i) indices.push(k - 48, k, l, l, l - 48, k - 48);
        }
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      put(g, m);
    }
    shell(
      [
        [-2.27, 0, 0.6, 0.6],
        [-2.25, 0.78, 0.83, 0.27],
        [-2, 0.92, 0.92, 0.23],
        [-1.45, 0.96, 0.97, 0.23],
        [-0.65, 0.91, 0.91, 0.2],
        [0.5, 0.9, 0.89, 0.2],
        [1.4, 0.96, 0.91, 0.24],
        [1.95, 0.9, 0.76, 0.22],
        [2.24, 0.8, 0.58, 0.22],
        [2.26, 0, 0.4, 0.4],
      ],
      lacquer,
    );
    shell(
      [
        [-1.85, 0, 0.91, 0.91],
        [-1.48, 0.69, 1.02, 0.83],
        [-0.75, 0.78, 1.37, 0.82],
        [-0.48, 0.77, 1.43, 0.8],
        [0.21, 0.73, 1.41, 0.81],
        [1.08, 0.77, 0.89, 0.79],
        [1.13, 0, 0.84, 0.84],
      ],
      glass,
    );
    shell(
      [
        [-0.91, 0, 1.33, 1.33],
        [-0.67, 0.6, 1.4, 1.32],
        [-0.42, 0.63, 1.452, 1.35],
        [0.18, 0.58, 1.435, 1.34],
        [0.32, 0, 1.39, 1.39],
      ],
      lacquer,
    );
    const head = new T.MeshBasicMaterial({ color: 0xeaffff }),
      tail = new T.MeshBasicMaterial({ color: 0xff1429 });
    for (const side of [-1, 1]) {
      box(2.36, 0.087, 0.13, black, 0, 0.205, side * 0.92);
      box(0.075, 0.5, 0.048, trim, -0.42, 1.09, side * 0.77).rotation.z = -0.1;
      put(new T.SphereGeometry(0.12, 24, 16), lacquer, 0.56, 1, side * 0.99).scale.set(1.35, 0.53, 0.84);
      box(0.23, 0.043, 0.35, head, 2.107, 0.644, side * 0.56).rotation.z = -0.48;
      box(0.055, 0.054, 0.67, tail, -2.24, 0.715, side * 0.39);
      for (const x of [-1.42, 1.42]) {
        const wheel = (rad: number, width: number, m: T.Material, z: number) => {
          const o = put(new T.CylinderGeometry(rad, rad, width, 64), m, x, 0.43, z * side);
          o.rotation.x = Math.PI / 2;
        };
        wheel(0.455, 0.075, black, 0.946);
        wheel(0.43, 0.24, tyre, 0.98);
        wheel(0.324, 0.03, trim, 1.099);
        wheel(0.254, 0.015, black, 1.12);
        put(new T.TorusGeometry(0.31, 0.018, 8, 64), chrome, x, 0.43, 1.12 * side);
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5;
          box(
            0.027,
            0.284,
            0.02,
            chrome,
            x + 0.15 * Math.sin(a),
            0.43 + 0.15 * Math.cos(a),
            side * 1.14,
          ).rotation.z = -a + 0.14;
        }
        wheel(0.071, 0.03, chrome, 1.15);
      }
    }
    box(0.055, 0.14, 1.24, black, 2.237, 0.39, 0);
    box(0.25, 0.05, 1.75, black, 2.15, 0.228, 0);
    scene.children.forEach(
      (o, i) =>
        (o.name =
          ['Body shell', 'Canopy', 'Roof'][i] ||
          (['Side skirt', 'Pillar', 'Mirror', 'Headlight', 'Tail light'][(i - 3) % 37] || 'Wheel assembly') +
            ' ' +
            i),
    );
    const skin = scene.children.slice(0, 3);
    for (const z of [-0.4, 0.4]) {
      box(0.52, 0.14, 0.53, trim, -0.15, 0.48, z).name = 'Seat base';
      box(0.12, 0.62, 0.5, black, -0.42, 0.78, z).name = 'Seat back';
      box(0.13, 0.2, 0.3, trim, -0.45, 1.15, z).name = 'Head restraint';
      box(1.21, 0.58, 0.06, lacquer, 0, 0.57, 2.27 * z).name = z > 0 ? 'Left door' : 'Right door';
    }
    box(1.85, 0.08, 1.5, black, 0, 0.24, 0).name = 'Cabin floor';
    box(0.28, 0.18, 1.45, trim, 0.61, 0.86, 0).name = 'Dashboard';
    put(new T.TorusGeometry(0.17, 0.025, 12, 40), black, 0.37, 0.92, 0.4).rotation.y = Math.PI / 2;
    scene.children.at(-1)!.name = 'Steering wheel';
    box(0.73, 0.29, 0.72, trim, 1.42, 0.48, 0).name = 'Engine block';
    for (let i = 0; i < 4; i++)
      for (const z of [-0.17, 0.17]) {
        put(new T.CylinderGeometry(0.074, 0.074, 0.16, 32), chrome, 1.14 + i * 0.18, 0.69, z).name =
          'Piston ' + (1 + i + (z > 0 ? 4 : 0));
      }
    scene.children.forEach((o, i) => {
      if (o.name.startsWith('Wheel assembly')) o.name = 'Wheel component ' + i;
    });
    scene.children[77].name = 'Grille';
    scene.children[78].name = 'Splitter';
    if (parts.length) {
      for (const o of scene.children) o.visible = false;
      const model = new T.Group();
      scene.add(model);
      for (const p of parts) {
        const geometry =
          p.kind === 'box'
            ? new T.BoxGeometry()
            : p.kind === 'cone'
              ? new T.ConeGeometry(0.5, 1, 32)
              : p.kind === 'cylinder'
                ? new T.CylinderGeometry(0.5, 0.5, 1, 32)
                : p.kind === 'ring'
                  ? new T.TorusGeometry(0.4, 0.1, 12, 48)
                  : new T.SphereGeometry(0.5, 32, 18);
        const mesh = new T.Mesh(geometry, mat(p.color, 0.32, 0.35));
        mesh.position.fromArray(p.at);
        mesh.scale.fromArray(p.size);
        mesh.rotation.set(...(p.rotation.map(T.MathUtils.degToRad) as [number, number, number]));
        mesh.name =
          (typeof p.name === 'string' ? p.name.slice(0, 60) : p.kind) + ' ' + (model.children.length + 1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        model.add(mesh);
      }
      const bounds = new T.Box3().setFromObject(model),
        d = bounds.getSize(new T.Vector3()),
        k = 3.2 / Math.max(d.x, d.y, d.z);
      model.scale.setScalar(k);
      model.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-k);
      model.position.y += (d.y * k) / 2;
      controls.target.y = (d.y * k) / 2;
    }
    const plane=new T.Plane(new T.Vector3(-1,0,0),0); const planes=[plane];
    renderer.localClippingEnabled=true;
    const models: T.Mesh[] = [];
    scene.traverseVisible((o) => {
      if (o instanceof T.Mesh) models.push(o);
    });
    let selected: T.Mesh | undefined;
    const initial = controls.target.clone(),
      starts = models.map((m) => m.position.clone());
    const outline = new T.BoxHelper(models[0], 0x56eeff);
    outline.visible = false;
    scene.add(outline);
    inspect('');
    isolate(false);
    setTime(0);
    animate(false);
    reset.current = () => {cutaway(false);
      selected = undefined;
      inspect('');
      isolate(false);
      setTime(0);
      animate(false);
      cam.position.set(5.7, 2.5, 6.6);
      controls.target.copy(initial);
    };
    let down = [0, 0];
    const start = (e: PointerEvent) => {
      down = [e.clientX, e.clientY];
    };
    const pick = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const b = r.domElement.getBoundingClientRect(),
        ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(((e.clientX - b.left) * 2) / b.width - 1, 1 - ((e.clientY - b.top) * 2) / b.height),
        cam,
      );
      const hit = ray.intersectObjects(
        models.filter((m) => m.visible),
        false,
      )[0]?.object as T.Mesh;
      if (!hit) return;
      if (hit === selected) isolate((a) => !a);
      else if (hit.name.endsWith('door')) setTime(55);
      selected = hit;
      inspect(hit.name);
      move((spin.current = false));
      controls.target.copy(hit.getWorldPosition(new T.Vector3()));
    };
    r.domElement.addEventListener('pointerdown', start);
    r.domElement.addEventListener('pointerup', pick);
    exporter.current = async () => {
      const group = new T.Group();
      for (const m of models.filter((o) => o.visible)) {
        const clone = m.clone();
        m.updateWorldMatrix(true, false);
        m.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        group.add(clone);
      }
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const bytes = (await new GLTFExporter().parseAsync(group, { binary: true })) as ArrayBuffer;
      const a = document.createElement('a');
      a.download = 'Prime-Model.glb';
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    const floor = put(new T.PlaneGeometry(80, 80), mat('#323c50', 0.4, 0.46));
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    const key = new T.DirectionalLight(0xffebda, 3);
    key.position.set(3, 6, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new T.DirectionalLight(0x73bfff, 4);
    rim.position.set(-4, 3, -4);
    scene.add(rim);
    const resize = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (!width || !height) return;
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      r.setSize(width, height, false);
    });
    resize.observe(r.domElement);
    r.setAnimationLoop(() => {
      if (document.hidden) return;
      const { time, animated, solo } = state.current;
      const amount = animated ? (1 - Math.cos(performance.now() / 1250)) / 2 : time / 100;
      models.forEach((m, i) => {
        if(parts.length){const mat=m.material as T.Material;mat.side=T.DoubleSide;mat.clippingPlanes=section.current&&!solo?planes:null;}
        const base = starts[i],
          door = m.name.endsWith('door');
        m.visible = solo ? m === selected : parts.length > 0 || !skin.includes(m) || amount < 0.03;
        m.position.copy(base);
        if (door) {
          m.position.z += Math.sign(base.z) * amount * 0.75;
          m.rotation.y = Math.sign(base.z) * amount * 1.3;
        } else if (parts.length) {m.position.multiplyScalar(1 + amount);m.position.x+=((i%3)-1)*amount*.45;}
        else if (m.name.startsWith('Piston')) m.position.y += amount * 0.55;
      });
      floor.visible = cam.position.y > 0 && !solo;
      outline.visible = !!selected?.visible;
      if (selected?.visible) outline.setFromObject(selected);
      controls.autoRotate = spin.current;
      controls.update();
      r.render(scene, cam);
    });
    return () => {
      r.setAnimationLoop(null);
      resize.disconnect();
      r.domElement.removeEventListener('pointerdown', start);
      r.domElement.removeEventListener('pointerup', pick);
      outline.dispose();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      key.shadow.dispose();
      room.dispose();
      env.dispose();
      pm.dispose();
      r.dispose();
      paint.current = null;
    };
  }, [parts]);
  if (failed) return <p>3D requires WebGL 2 and graphics acceleration.</p>;
  return (
    <div ref={view} style={{ background: '#0a1222', padding: 12, overflow: 'auto', color: 'white' }}>
      <h3>3D Object Studio</h3>
      <p>
        Describe a model. Prime assembles geometric parts you can rotate and inspect. The coupe is a sample.
      </p>
      <textarea
        aria-label="Object description"
        value={prompt}
        onChange={(e) => describe(e.target.value)}
        placeholder="A brass telescope on a walnut tripod"
        maxLength={600}
      />
      <label>Reference photo (optional) · shared with the model when you build
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{
        const file=e.target.files?.[0];setReference(undefined);e.target.value='';report('');if(!file)return;
        wait(true);try{
         if(file.size>10000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error();
         const img=await createImageBitmap(file), canvas=document.createElement('canvas'),k=Math.min(1,960/Math.max(img.width,img.height));
         canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
         canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);img.close();
         const data=canvas.toDataURL('image/jpeg',.78);if(data.length>1450000)throw Error();setReference(data);
        }catch{report('Choose a smaller PNG, JPEG or WebP under 10 MB.')}finally{wait(false)}
        }}/></label>
        {reference&&<div><img width="90" src={reference} alt="Model reference"/><button disabled={busy} onClick={()=>setReference(undefined)}>Remove reference</button></div>}
      <div className="pa-actions">
        <button disabled={busy || !prompt.trim()} onClick={create}>
          {busy ? 'Modeling…' : 'Build 3D object'}
        </button>
        <button disabled={busy} onClick={() => setParts([])}>
          Sample coupe
        </button>
      </div>
      {message && <p role="alert">{message}</p>}
      <canvas
        ref={canvas}
        aria-label="Interactive 3D model"
        style={{ width: '100%', height: 'min(52vh,520px)', display: 'block', borderRadius: 14 }}
      />
      <div className="pa-actions">
        <button
          onClick={() => {
            animate(false);
            setTime(0);
          }}
        >
          3D
        </button>
        <button aria-pressed={animated} onClick={() => animate(!animated)}>
          4D · {animated ? 'Pause' : 'Animate assembly'}
        </button>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : view.current?.requestFullscreen?.().catch(() => report('Fullscreen unavailable'))
          }
        >
          Full screen ↗
        </button>
        <button onClick={() => reset.current()}>Reset</button>
        <button onClick={() => exporter.current().catch(() => report('GLB export failed'))}>
          Download GLB
        </button>
      </div>
      <label>
        Explore assembly{' '}
        <input
          type="range"
          value={time}
          onChange={(e) => {
            animate(false);
            setTime(+e.target.value);
          }}
        />
      </label>
      {parts.length>0&&<button aria-pressed={cut} onClick={()=>cutaway(!cut)}>{cut?'Show exterior':'Cutaway view'} · {parts.length} parts</button>}
      <p>Drag to orbit, scroll or pinch to zoom. Tap a part to inspect it, tap again to isolate. Cutaway is preview only. Export saves the visible pose.</p>
      {part && (
        <button onClick={() => isolate(!solo)}>
          {part} · {solo ? 'Show assembly' : 'Isolate'}
        </button>
      )}
      <div className="pa-actions">
        <input
          hidden={!!parts.length}
          aria-label="Body paint"
          type="color"
          defaultValue="#ef4224"
          onChange={(e) => paint.current?.color.set(e.target.value)}
        />
        <button onClick={() => move((spin.current = !spin.current))}>
          {moving ? 'Pause rotation' : 'Rotate'}
        </button>
        <button
          onClick={() => {
            const a = document.createElement('a');
            a.href = canvas.current!.toDataURL();
            a.download = 'Prime-Model.png';
            a.click();
          }}
        >
          Save PNG
        </button>
      </div>
    </div>
  );
}
