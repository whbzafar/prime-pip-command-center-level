import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Hand,
  Maximize2,
  Mic,
  Move,
  Orbit,
  Pencil,
  Scan,
  Scaling,
  X,
  Undo2,
  Download,
  Trash2,
  ArrowUp,
} from "lucide-react";
import { assemble } from "../../utils/assemble";
import { agentApi } from "../../utils/agentCloud";
import {LanguagePicker} from "./PrimeVisual";
import {language} from "../../utils/primeVisual";
import { normalizeCommand, stage, cover, pinch, type Mode } from "./gestureStage";
import "./GestureStudio.css";

const modes = [
  ["Move", Move],
  ["Spin", Orbit],
  ["Size", Scaling],
  ["Write", Pencil],
] as const;
const hints = {
  Move: "Pinch over an object and drag. Release to drop.",
  Spin: "Pinch and sweep sideways or up and down.",
  Size: "Pinch and lift to enlarge. Lower to shrink.",
  Write: "Pinch thumb and index to draw. Open to lift the pen.",
};
export default function GestureStudio({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null),
    video = useRef<HTMLVideoElement>(null),
    surface = useRef<HTMLCanvasElement>(null),
    ink = useRef<HTMLCanvasElement>(null),
    cursor = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof stage>>(),
    mode = useRef<Mode>("Move"),
    pointer = useRef<number>(),
    session = useRef(0),
    stop = useRef(() => {}),
    hand = useRef<SVGPathElement>(null),
    speech = useRef<any>(null);
  const [tool, showTool] = useState<Mode>("Move"),
    [title, select] = useState(""),
    [status, setStatus] = useState("Camera off"),
    [live, setLive] = useState(false),
    [listening, listen] = useState(false),
    [prompt, setPrompt] = useState(""),
    [message, report] = useState(""),
    [busy, wait] = useState(false);
  const pending = useRef(false);
  function choose(m: Mode) {
    engine.current?.up();
    mode.current = m;
    showTool(m);
  }
  useEffect(() => {
    const el = dialog.current!,
      alreadyFull = !!document.fullscreenElement;
    el.showModal();
    try {
      engine.current = stage(surface.current!, ink.current!, select);
    } catch {
      report(
        "3D needs WebGL. Enable hardware acceleration and reopen Gesture AI.",
      );
    }
    const hide = () => {
      if (document.hidden) {
        stop.current();
        speech.current?.abort();
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop.current();
      speech.current?.abort();
      engine.current?.dispose();
      engine.current = undefined;
      el.close();
      if (
        !alreadyFull &&
        document.fullscreenElement === document.documentElement
      )
        void document.exitFullscreen().catch(() => {});
    };
  }, []);
  async function start() {
    stop.current();
    const id = ++session.current,
      v = video.current!,
      dot = cursor.current!;
    let stream: MediaStream | undefined,
      worker: Worker | undefined,
      frame = 0,
      timer = 0,
      held = false,
      x = 0,
      y = 0,
      seen = false;
    const stale = () => session.current !== id;
    function release() {
      if (held && pointer.current == null) engine.current?.up();
      held = false;
      seen = false;
      dot.hidden = true;
      hand.current?.removeAttribute("d");
    }
    stop.current = () => {
      if (stale()) return;
      session.current++;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      worker?.terminate();
      stream?.getTracks().forEach((t) => t.stop());
      v.srcObject = null;
      release();
      setLive(false);
      setStatus("Camera off");
    };
    function fail() {
      if (stale()) return;
      stop.current();
      setStatus("Tracking unavailable");
      report(
        "Camera or hand tracking could not start. Check permissions and retry, or drag with touch or mouse.",
      );
    }
    setLive(true);
    setStatus("Allow camera…");
    report("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (stale()) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = fail;
      v.srcObject = stream;
      await v.play();
      if (stale()) return;
      setStatus("Loading hand tracking…");
      worker = new Worker(new URL("./gesture.worker.ts", import.meta.url));
      worker.onerror = fail;
      let previous = -1;
      async function tick() {
        if (stale()) return;
        if (v.readyState < 2 || v.currentTime === previous) {
          frame = requestAnimationFrame(tick);
          return;
        }
        previous = v.currentTime;
        try {
          const bitmap = await createImageBitmap(v, {
            resizeWidth: 640,
            resizeHeight: Math.round((640 * v.videoHeight) / v.videoWidth),
          });
          if (stale()) bitmap.close();
          else worker!.postMessage(bitmap, [bitmap]);
        } catch {
          fail();
        }
      }
      worker.onmessage = ({ data: p }) => {
        if (stale()) return;
        clearTimeout(timer);
        if (p === "failed") {
          fail();
          return;
        }
        frame = requestAnimationFrame(tick);
        if (p === "ready" || !p.length || pointer.current != null) {
          release();
          setStatus("Show one hand");
          return;
        }
        const r = cover(
          v.clientWidth,
          v.clientHeight,
          v.videoWidth,
          v.videoHeight,true,
        );
        hand.current?.setAttribute("d",[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]].map(chain=>chain.map((j,i)=>(i?"L":"M")+(r.x+r.w*(1-p[j].x))+" "+(r.y+r.h*p[j].y)).join("")).join(""))
        const px = r.x + r.w * (1 - p[8].x),
          py = r.y + r.h * p[8].y;
        if (px < 0 || py < 0 || px > v.clientWidth || py > v.clientHeight) {
          release();
          return;
        }
        x = seen ? x * 0.35 + px * 0.65 : px;
        y = seen ? y * 0.35 + py * 0.65 : py;
        seen = true;
        const down = pinch(p, v.videoWidth / v.videoHeight, held);
        dot.hidden = false;
        dot.style.transform = "translate(" + x + "px," + y + "px)";
        dot.dataset.down = String(down);
        if (down) engine.current?.input(x, y, mode.current);
        else if (held) engine.current?.up();
        held = down;
        setStatus(down ? "Pinched" : "Hand detected");
      };
      timer = window.setTimeout(() => {
        if (stale()) return;
        setStatus("Still loading the hand model…");
        timer = window.setTimeout(fail, 105000);
      }, 15000);
      worker.postMessage(null);
    } catch {
      fail();
    }
  }
  async function run(raw: string, scan = false) {
    const e = engine.current,
      q = normalizeCommand(raw.slice(0,800));
    if (!e || pending.current || (!q && !scan)) return;
    if (!scan && e.command(q)) {
      setPrompt("");
      report("");
      return;
    }
    const pick = modes.find(([m]) => m.toLowerCase() === q.toLowerCase());
    if (!scan && pick) {
      choose(pick[0]);
      setPrompt("");
      return;
    }
    if (!scan && /^undo( stroke)?$/i.test(q)) {
      e.undo();
      setPrompt("");
      return;
    }
    pending.current = true;
    wait(true);
    report(scan ? "Reading this frame…" : "Building your scene…");
    try {
      if (scan) {
        const data = e
          .snapshot(video.current!)
          .toDataURL("image/jpeg", 0.78)
          .split(",")[1];
        const result = await agentApi("/course-bench", {
          mode: "ask",
          question:
            "Describe the visible setting and positions of the virtual objects and drawings concisely. Distinguish observation from inference. Virtual objects " +
            JSON.stringify(e.names()) +
            ". " +
            q,
          attachment: { mimeType: "image/jpeg", data },
        });
        report(result.text || "No description returned. Try a clearer frame.");
      } else {
        const parts =
          /^(?:(?:build|create|make|show) )?(?:a )?(?:saturn|ringed planet)$/i.test(
            q,
          )
            ? []
            : await assemble(q);
        if (engine.current !== e) return;
        e.add(q, parts);
        choose("Move");
        setPrompt("");
        report("");
      }
    } catch (error) {
      report(
        error instanceof Error ? error.message : "Request failed. Try again.",
      );
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  async function record(){
    if(speech.current)return
    let stream:MediaStream|undefined, timer=0
    const clear=()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())}
    const job={abort(){clear();if(speech.current===job){speech.current=null;listen(false)}},stop(){job.abort()}}
    speech.current=job;listen(true);report("")
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(speech.current!==job){clear();return}
      const mimeType=["audio/webm","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t))
      if(!mimeType)throw Error("Use Mic or type on this browser.")
      const rec=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:64000}), parts:Blob[]=[]
      rec.ondataavailable=e=>parts.push(e.data)
      job.stop=()=>{if(rec.state==="recording")rec.stop()}
      rec.onerror=()=>{job.abort();report("Microphone recording failed.")}
      rec.onstop=async()=>{
        clear()
        if(speech.current!==job)return
        try{
          const blob=new Blob(parts)
          if(!blob.size||blob.size>1000000)throw Error("Record a short spoken command.")
          const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(blob)})
          if(speech.current!==job)return
          const result=await agentApi("/course-bench",{mode:"voice",question:"",attachment:{mimeType,data}})
          if(speech.current!==job)return
          job.abort();setPrompt(result.text);void run(result.text)
        }catch{if(speech.current===job){job.abort();report("Could not understand the recording. Try a short command.")}}
      }
      rec.start();timer=window.setTimeout(job.stop,8000)
    }catch{if(speech.current===job){job.abort();report("Check microphone access or use Mic.")}}
  }
  function speak() {
    if (speech.current) {
      speech.current.stop();
      return;
    }
    const Recognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      report(
        "Use Record command for voice on this browser, or type below.",
      );
      return;
    }
    const rec = new Recognition();
    speech.current = rec;
    rec.lang = language()==="auto"?navigator.language||"en-US":language();
    rec.interimResults=true;report("");
    rec.onresult = (evt: any) => {
      if (speech.current !== rec || !engine.current || document.hidden) return;
      const text = Array.from(evt.results,(r:any)=>r[0].transcript).join(" ").trim();
      if(!evt.results[evt.results.length-1].isFinal){setPrompt(text);return}
      setPrompt(text);
      void run(text);
    };
    rec.onend = () => {
      if (speech.current === rec) {
        speech.current = null;
        listen(false);
      }
    };
    rec.onerror = (evt: any) => {
      if (evt.error !== "aborted")
        report("Speech service "+evt.error+". Try Record command or type instead.");
    };
    try {
      rec.start();
      listen(true);
    } catch {
      rec.onend();
      report("Could not start the microphone.");
    }
  }
  function move(ev: React.PointerEvent) {
    const rect = ink.current!.getBoundingClientRect();
    engine.current?.input(
      ev.clientX - rect.left,
      ev.clientY - rect.top,
      mode.current,
    );
  }
  function end(ev: React.PointerEvent) {
    if (pointer.current === ev.pointerId) {
      pointer.current = undefined;
      engine.current?.up();
    }
  }
  return createPortal(
    <dialog
      className="gesture-room"
      ref={dialog}
      aria-label="Gesture AI"
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
      onKeyDown={(ev) => ev.stopPropagation()}
    >
      <header>
        <Hand />
        <b>Gesture AI</b>
        <span role="status">{status}</span>
        <button
          aria-label="Full screen"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else
              document.documentElement
                .requestFullscreen?.()
                .catch(() => report("Full window mode active."));
          }}
        >
          <Maximize2 />
        </button>
        <button aria-label="Close Gesture AI" onClick={close}>
          <X />
        </button>
      </header>
      <div className="gesture-view">
        <video ref={video} muted playsInline />
        {!title && !live && tool !== "Write" && (
          <div className="gesture-welcome">
            <div>PRIME / SPATIAL STUDIO</div>
            <h1>Shape it by hand.</h1>
            <p>Describe an object or scene below, or start with a sample.</p>
            <button disabled={busy} onClick={() => run("Gold telescope")}>
              Build a gold telescope
            </button>
            <button
              style={{ marginTop: 8 }}
              disabled={busy}
              onClick={() => run("Saturn")}
            >
              Create Saturn
            </button>
            <p>
              Camera tracks one hand locally. Mic uses browser speech. Record command sends up to 8 seconds of audio to AI for transcription.
              Only “Analyze frame” sends an image to Prime.
            </p>
          </div>
        )}
        <canvas ref={surface} />
        <canvas
          ref={ink}
          aria-label="Interactive scene"
          style={{ touchAction: "none" }}
          onPointerDown={(ev) => {
            if (pointer.current != null) return;
            ev.currentTarget.setPointerCapture(ev.pointerId);
            pointer.current = ev.pointerId;
            engine.current?.up();
            move(ev);
          }}
          onPointerMove={(ev) => {
            if (pointer.current === ev.pointerId) move(ev);
          }}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
        />
        <svg className="gesture-hand" aria-hidden="true"><path ref={hand} fill="none" stroke="#5efce8" strokeWidth="2.5" strokeLinejoin="round"/></svg>
        <div className="gesture-dot" ref={cursor} hidden />
        <div className="gesture-tools">
          {modes.map(([m, Icon]) => (
            <button key={m} aria-pressed={tool === m} onClick={() => choose(m)}>
              <Icon />
              {m}
            </button>
          ))}
          <button
            aria-label="Undo last stroke"
            title="Undo last stroke"
            onClick={() => engine.current?.undo()}
          >
            <Undo2 />
          </button>
          <button
            aria-label="Remove selected model"
            title="Remove selected model"
            disabled={!title}
            onClick={() => engine.current?.remove()}
          >
            <Trash2 />
          </button>
        </div>
        {title && <div className="gesture-label">{title}</div>}
        {message && (
          <div className="gesture-note" role="status">
            {message}
            {!busy && (
              <button aria-label="Dismiss" onClick={() => report("")}>
                <X />
              </button>
            )}
          </div>
        )}
      </div>
      <footer>
        <small>
          {hints[tool]} Drag with touch or mouse, or say “move left” or
          “bigger”.
        </small>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void run(prompt);
          }}
        >
          <input
            maxLength={800}
            disabled={busy}
            aria-label="Scene description"
            placeholder="Describe a model or scene…"
            value={prompt}
            onChange={(ev) => setPrompt(ev.target.value)}
          />
          <LanguagePicker disabled={listening}/>
          <button type="button" disabled={busy||listening} onClick={record}>Record command</button>
          <button
            type="button"
            aria-pressed={listening}
            onClick={speak}
            disabled={busy && !listening}
          >
            <Mic />
            {listening ? "Stop" : "Mic"}
          </button>
          <button disabled={!prompt.trim() || busy} aria-label="Build scene">
            <ArrowUp />
          </button>
        </form>
        <div>
          <button
            aria-pressed={live}
            onClick={() => (live ? stop.current() : start())}
          >
            <Camera />
            {live ? "Stop camera" : "Start camera"}
          </button>
          <button
            disabled={busy || !live}
            onClick={() => {
              if (
                confirm(
                  "Send this single camera frame, plus visible objects, ink and your prompt to Prime for analysis?",
                )
              )
                void run(prompt, true);
            }}
          >
            <Scan />
            Analyze frame
          </button>
          <button
            onClick={() => {
              const c = engine.current?.snapshot(video.current!);
              if (c) {
                const a = document.createElement("a");
                a.href = c.toDataURL();
                a.download = "prime-scene.png";
                a.click();
              }
            }}
          >
            <Download />
            PNG
          </button>
        </div>
      </footer>
    </dialog>,
    document.body,
  );
}
