import { HandLandmarker } from "@mediapipe/tasks-vision";
import loader from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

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
          baseOptions: { modelAssetPath: "/assets/hand_landmarker-fbc2a30080c3c557.task" },
          runningMode: "VIDEO",
          numHands: 1,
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
