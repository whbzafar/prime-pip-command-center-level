// 640 samples at 16 kHz is 40 ms. Transfer the PCM buffer without a second copy.
export const WORKLET = `class P extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(640);
    this.used = 0;
    this.muted = false;
    this.port.onmessage = e => {
      this.muted = !!e.data;
      if (this.muted) this.used = 0;
    };
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || this.muted) return true;
    for (let i = 0; i < channel.length; i++) {
      const x = Math.max(-1, Math.min(1, channel[i]));
      this.samples[this.used++] = x < 0 ? x * 32768 : x * 32767;
      if (this.used === this.samples.length) {
        const buffer = this.samples.buffer;
        this.port.postMessage(buffer, [buffer]);
        this.samples = new Int16Array(640);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm16', P);`;

// Audio and video share the socket. Skip images while pending writes drain.
export function screenEdge(pending: number, sharp: boolean) {
  if (pending > 64000) return 0;
  if (pending > 16000) return 896;
  return sharp ? 2048 : 1280;
}

export async function startMicrophone(request: Promise<MediaStream>, moduleReady: Promise<void>) {
  try {
    const [stream] = await Promise.all([request, moduleReady]);
    return stream;
  } catch (error) {
    // The browser permission prompt can finish after the audio module fails.
    void request.then(stream => stream.getTracks().forEach(track => track.stop()), () => {});
    throw error;
  }
}
