import {useMotionLayout,type Layout} from './MotionLayout';
import WanStudio from './WanStudio';
import {assemble} from '../../utils/assemble';
import {modelFilm} from './modelFilm';
import { agentApi } from '../../utils/agentCloud';
import React, { useEffect, useRef, useState } from 'react';
import {
  BoxGeometry,
  OctahedronGeometry,
  TorusGeometry,
  IcosahedronGeometry,
  TorusKnotGeometry,
  WireframeGeometry,
  Vector3,
  Euler,
} from 'three';
import { Download, Film, Pause, Play } from 'lucide-react';
import { saveBlob, soundtrack, tracks } from './primeAudio';

const palettes = {
  Aurora: ['#100a28', '#9d7aff', '#5ef0db'],
  Ocean: ['#021b29', '#008ee2', '#94fff0'],
  Ember: ['#280b18', '#ff5066', '#ffd194'],
};
type Theme = keyof typeof palettes;
function geometry(shape: number) {
  return [
    () => new TorusKnotGeometry(0.91, 0.285, 96, 9, 2, 3),
    () => new IcosahedronGeometry(1.4, 2),
    () => new BoxGeometry(1.9, 1.9, 1.9, 4, 4, 4),
    () => new TorusGeometry(1, 0.35, 16, 64),
    () => new OctahedronGeometry(1.5, 0),
  ][shape]();
}
export function motionObj(shape: number) {
  const source = geometry(shape);
  const mesh = source.index ? source.toNonIndexed() : source;
  const p = mesh.getAttribute('position');
  const lines = ['o PrimeMotion'];
  for (let i = 0; i < p.count; i++) lines.push('v ' + p.getX(i) + ' ' + p.getY(i) + ' ' + p.getZ(i));
  for (let i = 1; i <= p.count; i += 3) lines.push('f ' + i + ' ' + (i + 1) + ' ' + (i + 2));
  if (mesh !== source) mesh.dispose();
  source.dispose();
  return lines.join('\n') + '\n';
}
function draw(
  canvas: HTMLCanvasElement,
  title: string,
  theme: Theme,
  shape: number,
  layout: {current:Layout},
  footage?: HTMLVideoElement | HTMLImageElement,
  film?:ReturnType<typeof modelFilm>,
) {
  const ctx = canvas.getContext('2d')!;
  const [dark, mid, light] = palettes[theme];
  const geom = geometry(shape);
  const wire = new WireframeGeometry(geom);
  const p = wire.getAttribute('position');
  const v = new Vector3();
  const projection = new Float32Array(p.count * 3);
  const paint = (phase: number) => {
    const tall = canvas.width < canvas.height;
    const w = canvas.width,
      h = canvas.height;
    ctx.setTransform(w / 1280, 0, 0, h / 720, 0, 0);
    const a = phase * Math.PI * 2 * Math.max(1, title.split('\n').length);
    const scenes = title
      .split(/\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);
    const index = Math.floor(phase * scenes.length),
      step = phase * scenes.length - index;
    const caption = scenes[index] || 'Prime';
    const bg = ctx.createRadialGradient(910, 338, 24, 900, 350, 820);
    bg.addColorStop(0, mid + '66');
    bg.addColorStop(1, dark);
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1280, 720);
    const {title:label,object}=layout.current
    if(film){film.paint(ctx,w,h,phase,object);return;}
    const iw = footage instanceof HTMLVideoElement ? footage.videoWidth : footage?.naturalWidth;
    const ih = footage instanceof HTMLVideoElement ? footage.videoHeight : footage?.naturalHeight;
    if (footage && iw && ih) {
      const k = Math.max(w / iw, h / ih) * (footage instanceof HTMLVideoElement ? 1 : 1 + 0.12 * phase);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(footage, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
      const shade = ctx.createLinearGradient(0, 0, tall ? 0 : w, tall ? h : 0);
      shade.addColorStop(0, tall ? '#02061008' : '#020610bc');
      shade.addColorStop(1, tall ? '#020610d9' : '#02061012');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = light + '30';
      for (let x = 40; x < 1280; x += 40) for (let y = 40; y < 720; y += 40) ctx.fillRect(x, y, 1.6, 1.6);
      ctx.setTransform(
        w / 1280,
        0,
        0,
        w / 1280,
        0,
        tall ? h * 0.28 - (360 * w) / 1280 : (h - (720 * w) / 1280) / 2,
      );
      if (tall) ctx.translate(-298, 0);
      ctx.translate(938+object.x*1280,360+object.y*h*1280/w)
      ctx.scale(object.scale,object.scale)
      ctx.translate(-938,-360)
      const euler = new Euler(0.36 * Math.sin(a) + 0.2, a, 0.28 * Math.cos(a));
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyEuler(euler);
        const k = 835 / (4.8 - v.z);
        projection[i * 3] = 938 + v.x * k;
        projection[i * 3 + 1] = 360 + v.y * k;
        projection[i * 3 + 2] = v.z;
      }
      for (let layer = 0; layer < 6; layer++) {
        ctx.beginPath();
        for (let i = 0; i < projection.length; i += 6) {
          if (Math.max(0, Math.min(5, Math.floor(projection[i + 2] + projection[i + 5] + 3))) !== layer)
            continue;
          ctx.moveTo(projection[i], projection[i + 1]);
          ctx.lineTo(projection[i + 3], projection[i + 4]);
        }
        ctx.strokeStyle = layer < 3 ? mid : light;
        ctx.lineWidth = 0.8 + layer * 0.23;
        ctx.globalAlpha = 0.1 + layer * 0.15;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(
      w / 1280,
      0,
      0,
      w / 1280,
      0,
      tall ? h * 0.7 - (360 * w) / 1280 : (h - (720 * w) / 1280) / 2,
    );
    if (tall) {
      ctx.translate(566, 0);
      ctx.textAlign = 'center';
    }
    ctx.save()
    const pivot=tall?74:358
    ctx.translate(pivot+label.x*1280,360+label.y*h*1280/w)
    ctx.scale(label.scale,label.scale)
    ctx.translate(-pivot,-360)
    ctx.fillStyle = light;
    ctx.fillRect(tall ? 54 : 76, 104, 40, 4);
    ctx.fillStyle = '#f8faff';
    ctx.font = '800 76px sans-serif';
    const lines: string[] = [];
    ctx.globalAlpha = Math.min(1, 0.25 + step * 6, 0.25 + (1 - step) * 6);
    for (const word of caption.trim().split(/\s+/)) {
      const last = lines.at(-1);
      if (last && (lines.length >= 4 || ctx.measureText(last + ' ' + word).width < (tall ? 1010 : 590)))
        lines[lines.length - 1] += ' ' + word;
      else lines.push(word);
    }
    lines.forEach((l, i) =>
      ctx.fillText(l, 74, 386 - (lines.length - 1) * 44 + i * 88 + 5 * Math.sin(a), tall ? 1010 : 570),
    );
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.fillStyle = light;
    ctx.font = '500 18px monospace';
    ctx.fillText(index + 1 + ' / ' + scenes.length + '    ' + theme.toUpperCase(), 78, 635);
    ctx.fillRect(tall ? -142 : 78, 659, 440 * phase, 2);
  };
  return {
    paint,
    dispose() {
      geom.dispose();
      wire.dispose();
    },
  };
}

export default function PrimeMotion({ title, theme }: { title?: string; theme?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [film,setFilm]=useState<ReturnType<typeof modelFilm>>();
  useEffect(()=>()=>film?.dispose(),[film]);
  const [text, setText] = useState(title || 'A different perspective');
  const [prompt, brief] = useState(title || ''),
    [pending, wait] = useState(false);
  const [seconds, duration] = useState(3);
  const [total, change] = useState('0'),
    [custom, enter] = useState(90),
    [format, size] = useState('1280x720'),
    [music, sound] = useState(true),
    [voice, upload] = useState<File>(),
    [lang, language] = useState('Auto');
  const [width, height] = format.split('x').map(Number);
  const [backdrop, choose] = useState('mesh'),
    [media, setMedia] = useState<File>();
  const draftButton=useRef<HTMLButtonElement>(null),modelButton=useRef<HTMLButtonElement>(null),started=useRef(false)
  useEffect(()=>{
    if(started.current||!title||!/(?:\b(?:video|animation|animated|motion graphics|cinematic|reel|movie|film|trailer|animate)\b|\u0648\u06cc\u0688\u06cc\u0648)/i.test(title)||/^(?:open|launch)\b/i.test(title))return
    started.current=true
    const button=/\b[34]d\b/i.test(title)?modelButton:draftButton
    button.current?.click()
  },[title])
  const [footage, ready] = useState<HTMLVideoElement | HTMLImageElement>();
  useEffect(() => {
    ready(undefined);
    if (backdrop === 'mesh' || (backdrop === 'local' && !media)) return;
    const src = backdrop === 'local' ? URL.createObjectURL(media!) : '/scenes/' + backdrop + '.webp';
    const node =
      backdrop === 'local' && media?.type.startsWith('video/')
        ? document.createElement('video')
        : new Image();
    node.onerror = () => setError('Cannot decode background. Pick a supported image or video.');
    if (node instanceof HTMLVideoElement) {
      node.muted = true;
      node.loop = true;
      node.playsInline = true;
      node.onloadeddata = () => ready(node);
    } else node.onload = () => ready(node);
    node.src = src;
    return () => {
      node.onerror = node.onload = null;
      if (node instanceof HTMLVideoElement) {
        node.onloadeddata = null;
        node.pause();
        node.removeAttribute('src');
        node.load();
      }
      if (backdrop === 'local') URL.revokeObjectURL(src);
    };
  }, [media, backdrop]);
  const finish = useRef<() => void>(() => {});
  const length =
    total !== '0'
      ? (total === 'custom' ? Math.min(1800, Math.max(1, custom || 1)) : +total) * 1000
      : Math.max(
          1,
          text
            .split('\n')
            .filter((x) => x.trim())
            .slice(0, 8).length,
        ) *
        seconds *
        1000;
  const [palette, setPalette] = useState<Theme>(
    theme && Object.hasOwn(palettes, theme) ? (theme as Theme) : 'Aurora',
  );
  const [shape, setShape] = useState(0);
  const [frame, scrub] = useState(0);
  const [moving, setMoving] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [recording, setRecording] = useState(false);
  const layout=useMotionLayout(width<height,!!film,!!footage&&!film,recording)
  const pose=useRef(layout.layout)
  const redraw=useRef<(()=>void)|null>(null)
  React.useLayoutEffect(()=>{pose.current=layout.layout;redraw.current?.()},[layout.layout])
  const [error, setError] = useState('');
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );
  useEffect(() => {
    if (footage instanceof HTMLVideoElement) {
      if (recording) footage.currentTime = 0;
      if (moving || recording) void footage.play().catch(() => setError('Background playback was blocked.'));
      else {
        footage.pause();
        if (Number.isFinite(footage.duration))
          footage.currentTime = ((frame * length) / 1000) % footage.duration;
      }
    }
    const render = draw(ref.current!, text, palette, shape, pose, footage,film);
    let id = 0,
      last = -100;
    const start = performance.now();
    const tick = (t: number) => {
      if (t - last >= 32) {
        last = t;
        render.paint(!moving && !recording ? frame : ((t - start) % length) / length);
      }
      if (moving || recording) id = requestAnimationFrame(tick);
    };
    redraw.current=moving||recording?null:()=>render.paint(frame);
    tick(start);
    return () => {
      cancelAnimationFrame(id);
      redraw.current=null;render.dispose();
    };
  }, [text, palette, shape, moving, recording, length, frame, format, footage,film]);
  const clip = async () => {
    const canvas = ref.current;
    if (!canvas || recording) return;
    let stream: MediaStream | undefined, audio: AudioContext | undefined;
    let cancelled = false;
    setRecording(true);
    stop.current = () => {
      cancelled = true;
      void audio?.close();
      stream?.getTracks().forEach((t) => t.stop());
    };
    try {
      setError('');
      stream = canvas.captureStream(30);
      if (music || voice) {
        audio = new AudioContext();
        await audio.resume();
        const src = audio.createBufferSource();
        src.buffer = await audio.decodeAudioData(await (voice || soundtrack(track)).arrayBuffer());
        if (cancelled) return;
        src.loop = !voice;
        const dest = audio.createMediaStreamDestination();
        src.connect(dest);
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        src.start();
      }
      const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      if (!mime) throw new Error();
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
      const chunks: Blob[] = [];
      let disposed = false;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream?.getTracks().forEach((t) => t.stop());
        void audio?.close();
        if (disposed) return;
        setRecording(false);
        if (chunks.length)
          saveBlob(new Blob(chunks, { type: mime }), 'Prime.' + (mime.includes('mp4') ? 'mp4' : 'webm'));
        else setError('No frames were recorded. Keep this window visible or export a PNG.');
      };
      rec.start(1000);
      scrub(0);
      setMoving(true);
      finish.current = () => {
        if (rec.state !== 'inactive') rec.stop();
      };
      const timer = window.setTimeout(() => {
        if (rec.state !== 'inactive') rec.stop();
      }, length);
      stop.current = () => {
        disposed = true;
        void audio?.close();
        clearTimeout(timer);
        if (rec.state !== 'inactive') rec.stop();
        stream?.getTracks().forEach((t) => t.stop());
      };
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (cancelled) return;
      void audio?.close();
      setRecording(false);
      setError('Recording is unavailable in this browser. You can still save an image.');
    }
  };
  const track = Object.keys(palettes).indexOf(palette);
  return (
    <div className="prime-motion">
      <h3>Motion Studio</h3>
      <p>
        Generate a rotating 3D assembly or draft an animated storyboard. Use the video button below to export. Add a recording or instrumental
        track. Export runs in real time. Keep this panel open.
      </p>
      <fieldset disabled={recording} className="flex flex-wrap gap-2">
        <label>
          Background{' '}
          <select value={backdrop} onChange={(e) => {setFilm(undefined);choose(e.target.value)}}>
            <option value="mesh">3D graphics</option>
            <option value="local">My footage or photo</option>
            {[
              'Mountain',
              'Sunrise',
              'Lake',
              'Forest',
              'Dawn',
              'Space',
              'Night',
              'Valley',
              'Road',
              'City',
              'Stars',
              'Pines',
              'Sea',
              'Garden',
              'Milky Way',
              'Hills',
              'Flowers',
              'Dunes',
              'Highlands',
              'Desert',
            ].map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {backdrop === 'local' && (
          <label>
            Local media · loops muted, use a separate audio track
            <input
              type="file"
              accept="video/*,image/jpeg,image/webp,image/png"
              onChange={(e) => setMedia(e.target.files?.[0])}
            />
          </label>
        )}
        <label>
          Length{' '}
          <select value={total} onChange={(e) => change(e.target.value)}>
            <option value="0">By scene</option>
            {[1, 3, 5, 10, 30].map((n) => (
              <option key={n} value={n * 60}>
                {n} min
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
        </label>
        {total === 'custom' && (
          <label>
            Seconds{' '}
            <input type="number" min={1} max={1800} value={custom} onChange={(e) => enter(+e.target.value)} />
          </label>
        )}
        <label>
          Format{' '}
          <select value={format} onChange={(e) => size(e.target.value)}>
            <option value="1280x720">YouTube HD</option>
            <option value="1920x1080">Full HD</option>
            <option value="1080x1920">TikTok · Snapchat · Reels</option>
            <option value="1080x1080">Instagram square</option>
          </select>
        </label>
        <label>
          Captions{' '}
          <select value={lang} onChange={(e) => language(e.target.value)}>
            {[
              'Auto',
              'Punjabi',
              'Urdu',
              'Saraiki',
              'Hindi',
              'English',
              'Chinese',
              'Russian',
              'French',
              'Arabic',
              'Spanish',
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Voice or audio track{' '}
          <input type="file" accept="audio/*" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {!voice && (
          <label>
            <input type="checkbox" checked={music} onChange={(e) => sound(e.target.checked)} /> Instrumental
            loop
          </label>
        )}
      </fieldset>
      <textarea
        aria-label="Video brief"
        placeholder="Describe a 3D subject such as a blue telescope, or draft a caption sequence"
        value={prompt}
        maxLength={3000}
        onChange={(e) => brief(e.target.value)}
      />
      <WanStudio brief={prompt} portrait={height>width} disabled={recording||pending}/>
      <div className="pa-actions">
        <button
          ref={modelButton} disabled={recording||pending||!prompt.trim()} onClick={async()=>{wait(true);setError('');try{
 const built=modelFilm(await assemble(prompt));choose('mesh');setFilm(built);setText('Orbit');setMoving(true);scrub(0);
 }catch(e:any){setError(e.message||'3D rendering unavailable')}finally{wait(false)}}}>
 {pending?'Preparing…':'Generate 3D video preview'}</button>
 {film&&<button disabled={recording} onClick={()=>setFilm(undefined)}>Return to captions</button>}
 <button ref={draftButton} disabled={recording || pending || !prompt.trim()}
          onClick={async () => {
            wait(true);
            setError('');
            try {
              const r = await agentApi('/course-bench', {
                mode: 'motion',
                question:
                  lang === 'Auto' ? prompt : 'Caption language ' + lang + '. ' + prompt.slice(0, 2900),
              });
              setFilm(undefined);setText(r.text.split('\n').filter(Boolean).slice(0, 8).join('\n'));
              setMoving(true);
            } catch (e: any) {
              setError(e.message);
            } finally {
              wait(false);
            }
          }}
        >
          {pending ? 'Writing scenes…' : 'Draft scenes'}
        </button>
        {total === '0' &&
          [2, 3, 5].map((n) => (
            <button disabled={recording} key={n} aria-pressed={n === seconds} onClick={() => duration(n)}>
              {n}s per scene
            </button>
          ))}
      </div>
      <label>
        Frame preview{' '}
        <input
          type="range"
          min="0"
          max="0.999"
          step="0.001"
          disabled={recording}
          value={frame}
          onChange={(e) => {
            setMoving(false);
            scrub(+e.target.value);
          }}
        />{' '}
        {((frame * length) / 1000).toFixed(1)}s
      </label>
      <canvas
        {...layout.events}
        ref={ref}
        width={width}
        height={height}
        style={{ touchAction:recording?'auto':'none',cursor:recording?'default':'grab',aspectRatio: width + '/' + height, height: 'auto', maxHeight: '55vh', objectFit: 'contain' }}
        aria-label="Animated 3D title preview"
      />
      {layout.controls}
      <label>
        Scenes · up to 8
        <textarea
          rows={5}
          value={text}
          disabled={recording}
          maxLength={800}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="pa-actions">
        {(Object.keys(palettes) as Theme[]).map((p) => (
          <button key={p} aria-pressed={palette === p} disabled={recording} onClick={() => setPalette(p)}>
            <i style={{ background: palettes[p][1] }} />
            {p}
          </button>
        ))}
        <select
          aria-label="3D object"
          disabled={recording}
          value={shape}
          onChange={(e) => setShape(+e.target.value)}
        >
          {['Knot', 'Sphere', 'Cube', 'Ring', 'Crystal'].map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <button
          onClick={() => saveBlob(new Blob([motionObj(shape)], { type: 'text/plain' }), 'PrimeMotion.obj')}
        >
          <Download />
          OBJ mesh
        </button>
        <button disabled={recording} onClick={() => setMoving(!moving)}>
          {moving ? <Pause /> : <Play />}
          {moving ? 'Pause' : 'Play'}
        </button>
      </div>
      <div className="pa-actions">
        <button onClick={() => ref.current?.toBlob((blob) => blob && saveBlob(blob, 'Prime.png'))}>
          <Download />
          PNG
        </button>
        {recording && <button onClick={() => finish.current()}>Finish now</button>}
        <button disabled={recording || (backdrop !== 'mesh' && !footage)} onClick={clip}>
          <Film />
          {recording ? 'Recording…' : length / 1000 + 's video'}
        </button>
        <button onClick={() => saveBlob(soundtrack(track), tracks[track] + '.wav')}>
          <Download />
          WAV
        </button>
      </div>
      <p>
        {width} × {height} · Audio starts with the first frame. Longer recordings need more memory.
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
