import { describe, expect, it } from 'vitest';
import { MemKv } from './persist';
import { KnowledgeBase } from './knowledge';
import { SkillVault, userScope } from './skillVault';
import { TeachingService, maskSensitive, detectAmbiguity, detectContradictions, alignMoments, type TEvent } from './teaching';
import { downsampleGray, change, AdaptiveSampler } from './vision';
import { ModelRouter } from './modelRouter';
import type { Bar } from '../backtest';

const mk = (router?: ModelRouter) => { const kv = new MemKv(); const kb = new KnowledgeBase(kv); const vault = new SkillVault(kv); return { kv, kb, vault, svc: new TeachingService(kv, kb, vault, router) }; };
const all = { acknowledged: true, screen: true, mic: true, storeRecording: false, maskSensitive: true };

/** Test-only synthetic candles with deliberate breakouts at known indices. */
function candles(n = 320, spikes = [150, 190, 230, 270]): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < n; i++) { const base = 2000 + Math.sin(i / 3) * 2; const spike = spikes.includes(i); out.push({ timestamp: 1_700_000_000_000 + i * 300_000, open: base, high: spike ? 2020 : base + 1, low: base - 1, close: spike ? 2020 : base }); }
  return out;
}
const rule = { name: 'Range breakout', direction: 'long', entry: [{ type: 'breakout_high', lookback: 20 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 };

describe('consent, masking and capture limits', () => {
  it('refuses capture without explicit consent and without any input', async () => {
    const { svc } = mk();
    await expect(svc.start('u', 'x', { screen: true })).rejects.toThrow(/consent/i);
    await expect(svc.start('u', 'x', { acknowledged: true })).rejects.toThrow(/at least one/);
  });
  it('rejects events the user did not consent to, masks secrets, never keeps pixels unless recording was allowed, isolates users', async () => {
    const { svc, kv } = mk(); const s = await svc.start('u1', 'Lesson', { ...all, mic: false });
    const r = await svc.addEvents(s.id, 'u1', [{ t: 1, kind: 'speech', text: 'hello' }, { t: 2, kind: 'keyframe', frame: { w: 100, h: 50, score: 0.5, jpegB64: 'AAAA' } }, { t: 3, kind: 'note', text: 'my email is bob@example.com and password hunter2' }]);
    expect(r).toEqual({ accepted: 2, rejected: 1 });
    const stored: any = await kv.get(`teach/${s.id}`); expect(stored.events.find((e: TEvent) => e.kind === 'keyframe').frame.jpegB64).toBeUndefined();
    expect(JSON.stringify(stored.events)).not.toMatch(/bob@example|hunter2/);
    await expect(svc.addEvents(s.id, 'u2', [])).rejects.toThrow(/not found/);
    await svc.delete(s.id, 'u1'); await expect(svc.get(s.id, 'u1')).rejects.toThrow(/not found/);
  });
  it('purges expired sessions after the consented retention', async () => {
    const { svc, kv } = mk(); const s = await svc.start('u', 'L', { ...all, retentionDays: 1 }); await svc.addEvents(s.id, 'u', [{ t: 1, kind: 'speech', text: 'when price sweeps the low then buys' }]); await svc.end(s.id, 'u');
    expect(await svc.purgeExpired(Date.now() + 3 * 86_400_000)).toBe(1); expect(((await kv.get(`teach/${s.id}`)) as any).events).toEqual([]);
  });
  it('masks emails, card-like numbers, key-like strings', () => { const m = maskSensitive('mail a@b.co card 4111 1111 1111 1111 key sk_live_abcdefghijklmnop'); expect(m).not.toMatch(/a@b\.co|4111|abcdefghij/); });
});

describe('understanding: alignment, ambiguity, contradictions', () => {
  it('ties speech to the nearest keyframe and keeps loose speech', () => {
    const ev: TEvent[] = [{ t: 1000, kind: 'keyframe', frame: { w: 1, h: 1, score: 1, description: 'XAUUSD M5 chart' } }, { t: 3000, kind: 'speech', text: 'price swept the low' }, { t: 60000, kind: 'speech', text: 'later remark' }];
    const m = alignMoments(ev); expect(m[0].speech).toEqual(['price swept the low']); expect(m[0].visual).toMatch(/XAUUSD/); expect(m[1].frameIndex).toBeUndefined();
  });
  it('asks about vague words, missing stop/target numbers and timeframe; flags contradictions', () => {
    const q = detectAmbiguity('Wait for a strong move away from the level. Then put the stop somewhere sensible and aim for the target at the next zone. This is the whole idea of the setup I use daily.');
    expect(q.some((x) => /strong/.test(x))).toBe(true); expect(q.some((x) => /stop/.test(x))).toBe(true); expect(q.some((x) => /target/.test(x))).toBe(true);
    expect(detectAmbiguity('Enter after a 25 pip move on the M5 with stop 10 pips and target 20 pips')).toEqual([]);
    expect(detectContradictions('stop 10 pips. later I use stop 15 pips')[0]).toMatch(/10 and 15/);
  });
});

describe('vision sampling', () => {
  const frame = (v: number, patch?: { x: number; y: number }) => { const w = 64, h = 36, px = new Uint8ClampedArray(w * h * 4).fill(v); for (let i = 3; i < px.length; i += 4) px[i] = 255; if (patch) for (let y = patch.y; y < patch.y + 16; y++) for (let x = patch.x; x < patch.x + 16; x++) { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = 255; } return downsampleGray(px, w, h); };
  it('locates the changed region and ignores identical frames', () => {
    const a = frame(20), b = frame(20, { x: 40, y: 16 });
    expect(change(a, a).score).toBe(0); const c = change(a, b); expect(c.score).toBeGreaterThan(0.01); expect(c.bbox!.x).toBeGreaterThan(15);
  });
  it('sends a keyframe first, then only after a change has settled, and backs off while still', () => {
    const s = new AdaptiveSampler(); const base = frame(20), moved = frame(20, { x: 8, y: 8 });
    expect(s.push(base)).toBe(true); expect(s.push(base)).toBe(false); const d1 = s.nextDelayMs; s.push(base); expect(s.nextDelayMs).toBeGreaterThan(d1);
    expect(s.push(moved)).toBe(false); // still changing: wait
    expect(s.push(moved)).toBe(true);  // settled: keyframe
  });
});

describe('extraction', () => {
  const speech = [{ t: 1000, kind: 'speech', text: 'I buy when price closes above the highest high of the last 20 candles on the five minute chart.' }, { t: 5000, kind: 'speech', text: 'Stop is 1.5 ATR and the target is 2R.' }] as TEvent[];
  it('without a model keeps only the teacher’s own words and says so', async () => {
    const { svc } = mk(); const s = await svc.start('u', 'L', all); await svc.addEvents(s.id, 'u', speech); const out = await svc.end(s.id, 'u');
    expect(out.usedModel).toBe(false); expect(out.rules).toEqual([]); expect(out.questions.join(' ')).toMatch(/No AI model/); expect(out.concepts[0].text).toMatch(/closes above/);
  });
  it('with a model validates rules against the strict schema and routes bad ones into questions', async () => {
    const router = new ModelRouter();
    router.register({ id: 'stub', provider: 't', tier: 3, local: true, contextTokens: 50000, vision: true, json: true, costPer1kUsd: 0, complete: async () => JSON.stringify({ concepts: [{ title: 'Breakout entry', text: 'Buy a close above the 20-candle high', moments: [0] }], steps: ['Wait for a close above the 20-candle high', 'Stop 1.5 ATR, target 2R'], rules: [rule, { name: 'bad', direction: 'long', entry: [{ type: 'made_up' }] }] }) });
    const { svc, kb } = mk(router); const s = await svc.start('u', 'Breakouts', all); await svc.addEvents(s.id, 'u', speech); const out = await svc.end(s.id, 'u');
    expect(out.usedModel).toBe(true); expect(out.rules).toHaveLength(1); expect(out.questions.length).toBeGreaterThan(0);
    expect((await svc.saveConcepts(s.id, 'u')).saved).toBe(1); expect(kb.search('u', 'breakout entry')[0].item.provenance.source).toMatch(new RegExp(`teaching:${s.id}`));
  });
});

describe('practical assessment on unseen labelled examples', () => {
  const setup = async () => {
    const router = new ModelRouter(); router.register({ id: 'stub', provider: 't', tier: 3, local: true, contextTokens: 50000, vision: true, json: true, costPer1kUsd: 0, complete: async () => JSON.stringify({ concepts: [{ title: 'c', text: 't' }], rules: [rule] }) });
    const ctx = mk(router); const s = await ctx.svc.start('u', 'Breakouts', all); await ctx.svc.addEvents(s.id, 'u', [{ t: 1, kind: 'speech', text: 'Buy a close above the 20 candle high.' }]); await ctx.svc.end(s.id, 'u'); return { ...ctx, s };
  };
  const bars = candles(); const T = (i: number) => bars[i].timestamp;
  it('validates and permanently stores a rule that agrees with the teacher; the skill survives a reload', async () => {
    const { svc, s, vault } = await setup();
    const ex = [150, 190, 230, 270].map((i) => ({ time: T(i), expected: true })).concat([100, 160, 200, 240, 280].map((i) => ({ time: T(i), expected: false })));
    const r = await svc.assess(s.id, 'u', 0, bars, ex as any);
    expect(r.status).toBe('validated'); expect(r.results.every((x) => x.ok)).toBe(true); expect(r.results.some((x) => x.heldOut)).toBe(true);
    const lib = await vault.load('u'); const sk = lib.get(r.skillId)!; expect(sk.state).toBe('validated');
    expect(lib.execute(sk.id, { bars: bars.slice(0, 231), index: 230 }).value).toBe(true); expect(lib.execute(sk.id, { bars: bars.slice(0, 211), index: 210 }).value).toBe(false);
    expect((await vault.load('other')).list()).toHaveLength(0); // isolation
  });
  it('reports exactly which labels disagree and does not validate', async () => {
    const { svc, s, vault } = await setup();
    const ex = ([150, 190, 230, 270].map((i) => ({ time: T(i), expected: true })) as Array<{ time: number; expected: boolean; note?: string }>).concat([100, 160, 200, 240].map((i) => ({ time: T(i), expected: false })), [{ time: T(205), expected: true, note: 'I thought this was a setup' }]);
    const r: any = await svc.assess(s.id, 'u', 0, bars, ex as any);
    expect(r.status).toBe('needs_correction'); expect(r.mismatches[0].time).toBe(T(205)); expect(r.mismatches[0].conditions.length).toBeGreaterThan(0);
    expect((await vault.load('u')).get(r.skillId)!.state).not.toBe('validated');
  });
  it('requires enough varied examples and real candle times', async () => {
    const { svc, s } = await setup();
    await expect(svc.assess(s.id, 'u', 0, bars, [{ time: T(150), expected: true }] as any)).rejects.toThrow(/at least 6/);
    const ex = [1, 2, 3].map((i) => ({ time: i, expected: true })).concat([4, 5, 6].map((i) => ({ time: i, expected: false })));
    await expect(svc.assess(s.id, 'u', 0, bars, ex as any)).rejects.toThrow(/candle open times/);
    await expect(svc.assess(s.id, 'someone-else', 0, bars, ex as any)).rejects.toThrow(/not found/);
  });
});

describe('answers after the lesson', () => {
  it('accepts typed notes (clarification answers) but no new capture once ended, and re-extracts', async () => {
    const { svc } = mk(); const s = await svc.start('u', 'L', all); await svc.addEvents(s.id, 'u', [{ t: 1, kind: 'speech', text: 'Buy when there is a strong move after the sweep.' }]); await svc.end(s.id, 'u');
    const r = await svc.addEvents(s.id, 'u', [{ t: 9000, kind: 'note', text: 'Strong means at least 15 pips in one candle' }, { t: 9001, kind: 'speech', text: 'late speech' }]);
    expect(r).toEqual({ accepted: 1, rejected: 1 });
    const again = await svc.end(s.id, 'u'); expect(again.concepts.map((c) => c.text).join(' ')).toMatch(/15 pips|strong move/);
  });
});
