import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { bufferedMediaBody } from '../mediaUpload.js';

const { parse, memory } = vi.hoisted(() => ({
  parse: vi.fn(),
  memory: { limit: 512, free: 180 },
}));
vi.mock('express', () => ({ default: { raw: () => parse } }));
vi.mock('../runtimeMemory.js', () => ({ containerMemory: () => memory }));

function response() {
  const res = new EventEmitter();
  return Object.assign(res, {
    set: vi.fn(() => res),
    status: vi.fn(() => res),
    json: vi.fn(),
  });
}

describe('buffered media admission', () => {
  it('rejects overflow before parsing and frees each slot exactly once', () => {
    parse.mockClear();
    const body = bufferedMediaBody('20mb');
    const handle = (res: ReturnType<typeof response>) => body({} as Request, res as unknown as Response, vi.fn());
    const first = response();
    const second = response();
    const overflow = response();
    handle(first);
    handle(second);
    handle(overflow);
    expect(parse).toHaveBeenCalledTimes(2);
    expect(overflow.status).toHaveBeenCalledWith(503);
    expect(overflow.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'MEDIA_UPLOAD_BUSY' }));

    first.emit('finish');
    first.emit('close');
    const next = response();
    handle(next);
    handle(response());
    expect(parse).toHaveBeenCalledTimes(3);
    next.emit('finish');
    second.emit('close');
  });

  it('leaves memory headroom before accepting an upload', () => {
    memory.free = 95;
    parse.mockClear();
    const res = response();
    bufferedMediaBody('20mb')({} as Request, res as unknown as Response, vi.fn());
    expect(parse).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
    memory.free = 180;
  });
});
