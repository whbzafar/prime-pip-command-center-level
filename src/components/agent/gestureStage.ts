import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Part } from "../../utils/sceneParts";

export type Mode = "Move" | "Spin" | "Size" | "Write";
type Point = { x: number; y: number };
export function pinch(points: Point[], aspect: number, held: boolean) {
  const dist = (i: number, j: number) =>
    Math.hypot((points[i].x - points[j].x) * aspect, points[i].y - points[j].y);
  return dist(4, 8) < dist(5, 17) * (held ? 0.58 : 0.34);
}
// Convert the mirrored camera frame to the same cover crop used by CSS.
export function cover(w: number, h: number, vw: number, vh: number) {
  const k = Math.max(w / vw, h / vh);
  return { x: (w - vw * k) / 2, y: (h - vh * k) / 2, w: vw * k, h: vh * k };
}
export function stage(
  surface: HTMLCanvasElement,
  ink: HTMLCanvasElement,
  notify: (v: string) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas: surface,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10000);
  camera.position.z = 5000;
  const env = new RoomEnvironment(),
    gen = new T.PMREMGenerator(renderer),
    map = gen.fromScene(env);
  scene.environment = map.texture;
  env.dispose();
  gen.dispose();
  const light = new T.DirectionalLight(0xfff1da, 2.3);
  light.position.set(4, 6, 7);
  scene.add(light);
  const rim = new T.DirectionalLight(0x86dfff, 3);
  rim.position.set(-5, 3, -4);
  scene.add(rim);
  const ctx = ink.getContext("2d")!;
  const objects: T.Group[] = [],
    strokes: Point[][] = [],
    ray = new T.Raycaster();
  let w = 1,
    h = 1,
    active: T.Group | undefined,
    last: Point | undefined,
    drag: Mode | undefined;
  const draw = () => renderer.render(scene, camera);
  function paint() {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#80fff3";
    ctx.lineWidth = 4;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.shadowColor = "#009798";
    ctx.shadowBlur = 5;
    for (const line of strokes) {
      ctx.beginPath();
      for (const p of line) ctx.lineTo(p.x * w, p.y * h);
      ctx.stroke();
    }
  }
  function resize() {
    const a = surface.clientWidth || 1,
      b = surface.clientHeight || 1,
      d = Math.min(devicePixelRatio, 2);
    for (const g of objects) {
      g.position.x *= a / w;
      g.position.y *= b / h;
      g.scale.multiplyScalar(Math.min(a, b) / Math.min(w, h));
    }
    w = a;
    h = b;
    renderer.setPixelRatio(d);
    renderer.setSize(w, h, false);
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    camera.updateProjectionMatrix();
    ink.width = w * d;
    ink.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paint();
    draw();
  }
  const watch = new ResizeObserver(resize);
  watch.observe(surface);
  resize();
  function select(g?: T.Group) {
    active = g;
    notify(g?.name || "");
  }
  function add(name: string, parts: Part[]) {
    if (objects.length >= 10)
      throw Error("Remove an object first. This scene holds ten.");
    const g = new T.Group(),
      body = new T.Group();
    for (const p of parts) {
      const geo =
        p.kind === "box"
          ? new T.BoxGeometry()
          : p.kind === "cone"
            ? new T.ConeGeometry(0.5, 1, 36)
            : p.kind === "ring"
              ? new T.TorusGeometry(0.4, 0.1, 24, 64)
              : p.kind === "cylinder"
                ? new T.CylinderGeometry(0.5, 0.5, 1, 36)
                : new T.SphereGeometry(0.5, 40, 24);
      const m = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          color: p.color,
          roughness: 0.3,
          metalness: 0.38,
        }),
      );
      m.position.fromArray(p.at);
      m.scale.fromArray(p.size);
      m.rotation.set(
        ...(p.rotation.map(T.MathUtils.degToRad) as [number, number, number]),
      );
      body.add(m);
    }
    const box = new T.Box3().setFromObject(body);
    body.position.copy(box.getCenter(new T.Vector3())).negate();
    g.add(body);
    g.name = name;
    g.rotation.set(0.24, -0.64, /saturn|ringed planet/i.test(name) ? -0.36 : 0);
    g.userData.base = 0.5 / box.getSize(new T.Vector3()).length();
    g.scale.setScalar(g.userData.base * Math.min(w, h));
    g.position.x = objects.length
      ? (objects.length % 2 ? 1 : -1) * w * 0.21
      : 0;
    objects.push(g);
    scene.add(g);
    select(g);
    draw();
  }
  function up() {
    last = undefined;
    drag = undefined;
  }
  function input(x: number, y: number, mode: Mode) {
    if (!last) {
      drag = mode;
      if (mode === "Write") strokes.push([]);
      else {
        ray.setFromCamera(
          new T.Vector2((2 * x) / w - 1, 1 - (2 * y) / h),
          camera,
        );
        const hit = ray.intersectObjects(objects, true)[0]?.object.parent
          ?.parent;
        if (hit) select(hit as T.Group);
        else if (mode === "Move") {
          drag = undefined;
        }
      }
    }
    const dx = x - (last?.x ?? x),
      dy = y - (last?.y ?? y);
    last = { x, y };
    if (drag === "Write") {
      const line = strokes[strokes.length - 1];
      line.push({ x: x / w, y: y / h });
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + 0.01, y);
      ctx.stroke();
    } else if (active && drag) {
      if (drag === "Move") {
        active.position.x = T.MathUtils.clamp(
          active.position.x + dx,
          -w * 0.49,
          w * 0.49,
        );
        active.position.y = T.MathUtils.clamp(
          active.position.y - dy,
          -h * 0.49,
          h * 0.49,
        );
      }
      if (drag === "Spin") {
        active.rotation.y += dx * 0.014;
        active.rotation.x += dy * 0.014;
      }
      if (drag === "Size") {
        const base = active.userData.base * Math.min(w, h);
        active.scale.setScalar(
          T.MathUtils.clamp(
            active.scale.x * Math.exp(-dy * 0.009),
            base * 0.18,
            base * 4,
          ),
        );
      }
      draw();
    }
  }
  function remove() {
    if (!active) return;
    scene.remove(active);
    objects.splice(objects.indexOf(active), 1);
    active.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
    select(objects.at(-1));
    draw();
  }
  return {
    add,
    input,
    up,
    remove,
    undo() {
      up();
      strokes.pop();
      paint();
    },
    names: () => objects.map((o) => o.name),
    snapshot(v?: HTMLVideoElement) {
      const out = document.createElement("canvas"),
        k = Math.min(1.5, 1280 / Math.max(w, h));
      out.width = w * k;
      out.height = h * k;
      const c = out.getContext("2d")!;
      c.scale(k, k);
      c.fillStyle = "#10192e";
      c.fillRect(0, 0, w, h);
      if (v?.videoWidth) {
        const r = cover(w, h, v.videoWidth, v.videoHeight);
        c.save();
        c.translate(w, 0);
        c.scale(-1, 1);
        c.drawImage(v, r.x, r.y, r.w, r.h);
        c.restore();
      }
      draw();
      c.drawImage(surface, 0, 0, w, h);
      c.drawImage(ink, 0, 0, w, h);
      return out;
    },
    dispose() {
      watch.disconnect();
      while (objects.length) remove();
      map.dispose();
      renderer.dispose();
    },
  };
}
