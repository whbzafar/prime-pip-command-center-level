import express, { type Express, type Request, type Response, type RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { askJson, aiProvidersAvailable } from '../aiText.js';
import { PLATFORMS, isPlatform, type PlatformId } from './platforms.js';
import { STYLES, STYLE_IDS, isStyle, recommendStyle, type StyleId } from './styles.js';
import { applyAi, directPlan, directorPrompt, retimeFromNarration, validatePlan, type Plan } from './plan.js';
import { analyzeBuffer, repairAudio, scoreQc } from './qc.js';
import { bufferedMediaBody } from '../mediaUpload.js';

/* Admin-only routes of the AI Director: plan, platform/style lists, quality control (+ audio repair) and a traceable job list. */
type Job = { id: string; kind: 'plan' | 'qc' | 'repair'; status: 'running' | 'done' | 'failed'; startedAt: string; endedAt?: string; ms?: number; detail?: string };
const jobs: Job[] = []; const plans = new Map<string, Plan>();
const startJob = (kind: Job['kind']): Job => { const j: Job = { id: randomUUID().slice(0, 8), kind, status: 'running', startedAt: new Date().toISOString() }; jobs.unshift(j); jobs.length = Math.min(jobs.length, 60); return j; };
const endJob = (j: Job, status: 'done' | 'failed', detail?: string) => { j.status = status; j.endedAt = new Date().toISOString(); j.ms = Date.parse(j.endedAt) - Date.parse(j.startedAt); j.detail = detail?.slice(0, 200); };
const hits: number[] = [];
const limited = () => { const n = Date.now(); while (hits.length && n - hits[0] > 60_000) hits.shift(); if (hits.length >= 10) return true; hits.push(n); return false; };

export function registerDirectorRoutes(app: Express, auth: RequestHandler, getAi: () => any | null) {
  const A = '/api/admin/director';
  app.get(`${A}/catalog`, auth, (_req, res) => res.json({ ok: true, ai: aiProvidersAvailable(getAi()), platforms: Object.values(PLATFORMS), styles: STYLE_IDS.map((id) => ({ id, name: STYLES[id].name, blurb: STYLES[id].blurb, grade: STYLES[id].grade, voiceTone: STYLES[id].voiceTone, music: STYLES[id].music, captionStyle: STYLES[id].captionStyle })) }));
  app.get(`${A}/jobs`, auth, (_req, res) => res.json({ ok: true, jobs }));

  app.post(`${A}/plan`, auth, express.json({ limit: '200kb' }), async (req: Request, res: Response) => {
    const b = req.body || {}; const script = String(b.script || '').trim().slice(0, 6000);
    if (script.length < 20) return res.status(400).json({ ok: false, error: 'Paste a script of at least a couple of sentences.' });
    const platform: PlatformId = isPlatform(b.platform) ? b.platform : 'reels';
    const rec = recommendStyle(script, platform); const style: StyleId = isStyle(b.style) ? b.style : rec.id;
    const job = startJob('plan');
    try {
      let plan = validatePlan(directPlan(script, { style, platform, brandName: typeof b.brandName === 'string' ? b.brandName.slice(0, 40) : undefined })).plan;
      let aiNote = 'Rules only (AI not requested).'; let aiModel: string | undefined;
      if (b.useAi !== false) {
        if (limited()) aiNote = 'AI skipped (too many requests this minute); rule plan used.';
        else {
          const ans = await askJson(getAi(), directorPrompt(plan, PLATFORMS[platform].name), 0.3);
          if (!ans) aiNote = 'No free AI answered right now; the rule-based plan was used. Plan timing and structure are unaffected.';
          else { try { plan = applyAi(plan, JSON.parse(ans.text)); aiModel = ans.model; aiNote = `AI chose visuals and emphasis (${ans.model}); timing and limits are enforced by rules.`; } catch { aiNote = 'The AI reply could not be read; the rule-based plan was used.'; } }
        }
      }
      endJob(job, 'done', aiNote); return res.json({ ok: true, jobId: job.id, plan, recommendation: rec, styleUsed: style, aiNote, aiModel });
    } catch (e: any) { endJob(job, 'failed', String(e?.message || e)); return res.status(500).json({ ok: false, error: 'Could not build the plan.' }); }
  });
  /** Re-checks a hand-edited plan and returns the safe version plus what was fixed. */
  app.post(`${A}/plan/validate`, auth, express.json({ limit: '400kb' }), (req, res) => {
    const p = req.body?.plan as Plan | undefined; if (!p || !Array.isArray(p.scenes) || !p.scenes.length || p.scenes.length > 80 || !isStyle(p.style) || !isPlatform(p.platform)) return res.status(400).json({ ok: false, error: 'That is not a valid plan.' });
    const v = validatePlan(p); const s = req.body?.narrationSeconds; return res.json({ ok: true, ...(Array.isArray(s) ? { plan: retimeFromNarration(v.plan, s.map(Number)), fixes: v.fixes } : v) });
  });
  /** Stores the plan on the server so the rendered video can be checked against it. */
  app.post(`${A}/qc/plan`, auth, express.json({ limit: '400kb' }), (req, res) => {
    const p = req.body?.plan as Plan | undefined; if (!p || !Array.isArray(p.scenes) || !p.scenes.length || !isStyle(p.style) || !isPlatform(p.platform)) return res.status(400).json({ ok: false, error: 'That is not a valid plan.' });
    const id = randomUUID().slice(0, 10); plans.set(id, validatePlan(p).plan); while (plans.size > 40) plans.delete(plans.keys().next().value as string); return res.json({ ok: true, planId: id });
  });
  const raw = bufferedMediaBody('25mb');
  app.post(`${A}/qc`, auth, raw, async (req: Request, res: Response) => {
    const body = req.body as Buffer; if (!Buffer.isBuffer(body) || body.length < 1000) return res.status(400).json({ ok: false, error: 'No video received.' });
    const platform: PlatformId = isPlatform(req.query.platform) ? (req.query.platform as PlatformId) : 'reels'; const plan = plans.get(String(req.query.planId || '')) || null;
    const job = startJob('qc');
    try { const metrics = await analyzeBuffer(body, String(req.query.ext || 'mp4')); const report = scoreQc(metrics, platform, plan); endJob(job, 'done', `${report.decision} ${report.score}/100`); return res.json({ ok: true, jobId: job.id, planChecked: !!plan, report }); }
    catch (e: any) { endJob(job, 'failed', String(e?.message || e)); return res.status(500).json({ ok: false, jobId: job.id, error: `The check could not run: ${String(e?.message || e).slice(0, 160)}` }); }
  });
  app.post(`${A}/qc/repair`, auth, raw, async (req: Request, res: Response) => {
    const body = req.body as Buffer; if (!Buffer.isBuffer(body) || body.length < 1000) return res.status(400).json({ ok: false, error: 'No video received.' });
    const job = startJob('repair');
    try { const out = await repairAudio(body, String(req.query.ext || 'mp4')); endJob(job, 'done'); res.set('Content-Type', 'video/mp4'); res.set('X-Job-Id', job.id); return res.send(out); }
    catch (e: any) { endJob(job, 'failed', String(e?.message || e)); return res.status(500).json({ ok: false, error: `Repair failed: ${String(e?.message || e).slice(0, 160)}` }); }
  });
}
