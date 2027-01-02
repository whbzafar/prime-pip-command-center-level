import { describe, expect, it } from 'vitest';
import { liveSession } from './liveSession';

// Gemini Live delivers its messages as binary frames in browsers. The mic must start flowing once setup is complete.
describe('voice call readiness', () => {
  it('holds microphone audio until setupComplete, then sends it (binary frame)', async () => {
    const sent: string[] = [];
    const s: any = liveSession;
    s.ws = { readyState: 1, send: (x: string) => sent.push(x) };
    s.liveReady = false;
    s.send({ realtimeInput: { audio: { data: 'AAAA', mimeType: 'audio/pcm;rate=16000' } } });
    expect(sent).toHaveLength(0);
    await s.onMessage({ data: new Blob([JSON.stringify({ setupComplete: {} })]) });
    expect(s.liveReady).toBe(true);
    s.send({ realtimeInput: { audio: { data: 'AAAA', mimeType: 'audio/pcm;rate=16000' } } });
    expect(sent).toHaveLength(1);
    s.liveReady = false;
    await s.onMessage({ data: new TextEncoder().encode('{"setupComplete":{}}').buffer });
    expect(s.liveReady).toBe(true);
    s.ws = null;
    s.liveReady = false;
  });
});
