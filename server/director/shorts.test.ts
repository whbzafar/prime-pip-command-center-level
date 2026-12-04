import express from 'express';
import { describe, expect, it } from 'vitest';
import { groundedEvidence, makeShort, registerShortRoutes } from './shorts.js';
import { studioAudioFilter } from '../finish.js';

const topic = { title: 'Risk Management', overview: 'Plan risk before making decisions', tags: ['position sizing'], features: ['Risk Budget', 'Daily Drawdown', 'Position Size'] };
const candidate = {
  hooks: [
    { say: 'Guaranteed profit in every trade', headline: 'Guaranteed profit' },
    { say: 'Before your next trade, check your risk budget.', headline: 'Check your risk budget' },
    { say: 'Where does your drawdown limit show up?', headline: 'Find your limit' }
  ],
  scenes: [
    { feature: 1, say: 'Review the daily drawdown panel before planning another trade.', headline: 'Review drawdown' },
    { feature: 1, say: 'Duplicate feature', headline: 'Duplicate' },
    { feature: 5, say: 'Unsupported feature', headline: 'Skip this' },
    { feature: 0, say: 'Check the risk budget first.', headline: 'Risk budget' }
  ]
};

describe('researched social short', () => {
  it('skips repeated and unsupported claims and binds scenes to known features', () => {
    const script = makeShort(topic, candidate, ['Before your next trade, check your risk budget.']);
    expect(script.hook).toBe('Where does your drawdown limit show up?');
    expect(script.scenes.map(s => s.target)).toEqual(['Daily Drawdown', 'Risk Budget']);
  });
  it('uses only platform citations, including official grounding redirect URLs', () => {
    const youtube = { web: { title: 'Risk management basics', uri: 'https://www.youtube.com/watch?v=abcdefghijk' } };
    const tiktok = { web: { title: 'tiktok.com', uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/tk' } };
    const unrelated = { web: { title: 'Not TikTok', uri: 'https://tiktok.com.example.org/123' } };
    expect(groundedEvidence([youtube, tiktok, unrelated, tiktok], 'TikTok')).toHaveLength(1);
    expect(groundedEvidence([youtube, tiktok], 'YouTube')[0].title).toBe('Risk management basics');
  });
  it('creates a category script when the research and AI return no evidence', async () => {
    const app = express();
    app.use(express.json());
    registerShortRoutes(app, (_req, _res, next) => next(), () => null);
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address() as { port: number };
      const response = await fetch('http://127.0.0.1:' + address.port + '/api/admin/director/short', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic }),
      });
      const json = await response.json();
      expect(json.script.scenes).toHaveLength(3);
      expect(json.evidence).toEqual([]);
    } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  });
  it('uses measured loudness only for finite FFmpeg observations', () => {
    const log = '{"input_i":"-19.25","input_tp":"-7.40","input_lra":"1.40","input_thresh":"-31.41","target_offset":"0.01"}';
    expect(studioAudioFilter(log)).toContain('measured_I=-19.25');
    expect(studioAudioFilter(log.replace('-19.25', '-inf'))).not.toContain('measured_I=');
  });
});
