import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { screenEdge, startMicrophone, WORKLET } from './primeLiveMedia';

it('transfers 40 ms of audio at a time and discards partial speech on mute', () => {
  const sent: Int16Array[] = [];
  let processor: any;
  runInNewContext(WORKLET, {
    AudioWorkletProcessor: class {
      port = { postMessage(buffer: ArrayBuffer, transfer: ArrayBuffer[]) {
        expect(transfer[0]).toBe(buffer);
        sent.push(new Int16Array(buffer));
      } };
    },
    registerProcessor: (_: string, P: any) => { processor = new P(); }
  });
  const feed = (n: number, value: number) => processor.process([[new Float32Array(n).fill(value)]]);
  for(let i=0;i<4;i++) feed(128,1);
  expect(sent).toHaveLength(0);
  feed(128,1);
  expect(sent[0]).toHaveLength(640);
  expect(sent[0][639]).toBe(32767);
  feed(100,1);
  processor.port.onmessage({data:true});
  feed(640,1);
  processor.port.onmessage({data:false});
  feed(1280,-1);
  expect(sent).toHaveLength(3);
  expect(sent[1][0]).toBe(-32768);
  expect(sent[2][639]).toBe(-32768);
});

it('leaves room for speech while the screen stream is congested', () => {
  expect(screenEdge(100000,true)).toBe(0);
  expect(screenEdge(32000,true)).toBe(896);
  expect(screenEdge(0,false)).toBe(1280);
  expect(screenEdge(0,true)).toBe(2048);
});

it('releases a late microphone grant after the processor failed', async () => {
  const stop = vi.fn();
  let grant!: (value:MediaStream)=>void;
  const permission = new Promise<MediaStream>(resolve=>{grant=resolve});
  await expect(startMicrophone(permission,Promise.reject(new Error('module failed')))).rejects.toThrow('module failed');
  grant({getTracks:()=>[{stop}]} as unknown as MediaStream);
  await permission;
  expect(stop).toHaveBeenCalledOnce();
});
