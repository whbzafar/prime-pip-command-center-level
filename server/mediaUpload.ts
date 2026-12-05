import express, { type RequestHandler } from 'express';
import { containerMemory } from './runtimeMemory.js';

let bufferedUploads = 0;

/** Reserve capacity before express.raw starts collecting a video in memory. */
export function bufferedMediaBody(limit: string): RequestHandler {
  const parse = express.raw({ type: () => true, limit });
  return (req, res, next) => {
    const memory = containerMemory();
    if (!memory || memory.limit > 768) return parse(req, res, next);
    if (bufferedUploads >= 2 || memory.free < 110) {
      res.set('Retry-After', '3').status(503).json({
        ok: false,
        code: 'MEDIA_UPLOAD_BUSY',
        error: 'Video uploads are busy. Please try again in a moment.',
      });
      return;
    }
    bufferedUploads++;
    const release = () => {
      res.off('finish', release);
      res.off('close', release);
      bufferedUploads--;
    };
    res.once('finish', release);
    res.once('close', release);
    parse(req, res, next);
  };
}
