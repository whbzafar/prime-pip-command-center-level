import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ memory: { limit: 512, free: 256 }, active: false }));
vi.mock('../runtimeMemory.js', () => ({
  containerMemory: () => state.memory,
  setMediaActive: (value: boolean) => { state.active = value; },
}));
vi.mock('../pine/pineRunner.js', () => ({ trimIdlePineWorkers: async () => {} }));

import { oneAtATime } from '../finish.js';

describe('admission for video processing', () => {
  it('serializes processing and limits the wait to one job', async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const first = oneAtATime(async () => { await gate; return 'first'; });
    const second = oneAtATime(async () => {
      expect(state.active).toBe(true);
      return 'second';
    });
    await expect(oneAtATime(async () => 'overflow')).rejects.toThrow(/busy/);
    release();
    await expect(Promise.all([first, second])).resolves.toEqual(['first', 'second']);
    expect(state.active).toBe(false);
  });
  it('declines an encode during memory pressure and can resume when capacity returns', async () => {
    state.memory.free = 120;
    const encode = vi.fn(async () => 'ready');
    await expect(oneAtATime(encode)).rejects.toThrow(/paused/);
    expect(encode).not.toHaveBeenCalled();
    expect(state.active).toBe(false);
    state.memory.free = 240;
    await expect(oneAtATime(encode)).resolves.toBe('ready');
  });
});
