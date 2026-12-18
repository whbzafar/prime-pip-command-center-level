// Pin Google's MediaPipe Hand Landmarker (float16 v1) so clients load it from our origin.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const path = new URL("../public/hand_landmarker.task", import.meta.url);
const valid = (bytes) =>
  createHash("sha256").update(bytes).digest("hex") ===
  "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";
if (!valid(await readFile(path).catch(() => ""))) {
  const response = await fetch(
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    { signal: AbortSignal.timeout(90000) },
  );
  if (!response.ok)
    throw Error("Hand model download failed " + response.status);
  const model = Buffer.from(await response.arrayBuffer());
  if (!valid(model)) throw Error("Unexpected hand model checksum");
  await writeFile(path, model);
}
