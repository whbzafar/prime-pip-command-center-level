import { HandLandmarker } from "@mediapipe/tasks-vision";
import loader from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

const modelUrl = "/assets/hand_landmarker-fbc2a30080c3c557.task";
const checksum = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";

async function validated(response?: Response) {
  if (!response?.ok) return;
  const bytes = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(hash, n => n.toString(16).padStart(2, "0")).join("");
  if (hex === checksum) return new Uint8Array(bytes);
}

// Store only the public model. Never write camera frames to persistent storage.
async function modelBytes() {
  let cache: Cache | undefined;
  try {
    cache = await caches.open("prime-hand-model-v1");
    const saved = await validated(await cache.match(modelUrl));
    if (saved) return saved;
  } catch { /* Storage may be disabled in a private session. */ }
  const bytes = await validated(await fetch(modelUrl, {cache:"reload"}));
  if (!bytes) throw Error("Invalid hand model");
  if (cache) await cache.put(modelUrl, new Response(bytes.buffer)).catch(() => {});
  return bytes;
}

let hand: HandLandmarker;
self.onmessage = async ({ data }: { data: ImageBitmap | null }) => {
  try {
    if (!data) {
      hand = await HandLandmarker.createFromOptions(
        {
          wasmLoaderPath: new URL(loader, self.location.href).href,
          wasmBinaryPath: new URL(binary, self.location.href).href,
        },
        {
          baseOptions: { modelAssetBuffer: await modelBytes() },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: .38,
          minHandPresenceConfidence: .38,
          minTrackingConfidence: .42,
        },
      );
      self.postMessage("ready");
    } else {
      const points = hand.detectForVideo(data, performance.now()).landmarks[0];
      self.postMessage(points || []);
    }
  } catch {
    self.postMessage("failed");
  } finally {
    data?.close();
  }
};
