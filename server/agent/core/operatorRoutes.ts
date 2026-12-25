import express, { type Request, type Response, type Router } from 'express';
import { Operator, keepFile, type OperatorTool, type Role, type RunView } from './operator.js';
import { FairUse } from './fairUse.js';
import { guide, ocrStatus, MAX_IMAGE } from './screenGuide.js';
import { fetchPublic, type GetFn, type ResolveFn } from './safeFetch.js';
import { parse, evaluate, exact, showQ } from './mathEngine.js';
import { ADAPTERS, SourceFetcher } from './discoverySources.js';
import { quarantine } from './discovery.js';
import { agentById, chooseAgent, GROUPS, MEMBER_AGENTS, TEAM, type AgentDef } from './team.js';
import { proNote, type ProStudio } from './pro.js';
import { formatIn, routeByRules } from './askPrime.js';
import { teamTools, type TeamHelpers } from './teamTools.js';
import { cleanTrades } from './tradeQuery.js';

/**
 * OPERATOR + SCREEN GUIDE routes (/api/agent/core/operator/*, /api/agent/core/guide/*). New file; wired into routes.ts with one call.
 * Sign-in and rate limits on everything. The computer tools exist only for staff who ask for them, and every change on the computer is
 * approved twice: once here (this exact action) and once on the computer itself by Prime Companion.
 */
export interface OperatorHelpers {
  member: (req: Request, res: Response) => Promise<string>;
  staffMember: (req: Request, res: Response) => Promise<string>;
  limited: (key: string, perMin: number) => boolean;
  fail: (res: Response, e: any, code?: number) => unknown;
  router: () => any;
  /** What Prime Sight sees of the terminal itself; offered to the owner only. */
  sight?: () => unknown;
  isStaff?: (req: Request) => boolean;
  modelReady: (vision?: boolean) => boolean;
  saveDocument: (userId: string, title: string, markdown: string, format: string) => Promise<{ id: string; name: string; bytes: number; pages?: number; /** What was really written, so a check can see the contents and not only that a file exists. */ text?: string }>;
  computer: { devices: (userId: string) => Promise<Array<{ id: string; name: string; online: boolean; roots: string[] }>>; run: (userId: string, deviceId: string, action: string, args: Record<string, unknown>, signal: AbortSignal) => Promise<unknown> };
  net?: { resolve?: ResolveFn; get?: GetFn; fetch?: typeof fetch };
  /** What Prime's team needs beyond the basic tools; without it the team is not offered. */
  team?: Omit<TeamHelpers, 'operator' | 'role'>;
  /** Prime's way of making finished work: two versions, reviewers, improvement. */
  pro?: () => ProStudio;
}
const SOURCES = ['arxiv', 'github', 'huggingface', 'openalex', 'crossref', 'semanticscholar', 'zenodo'] as const;
const READ_ACTIONS = ['list', 'stat', 'read', 'search'];
const DO_ACTIONS = ['write', 'mkdir', 'move', 'copy', 'delete', 'open_file', 'open_url', 'browse', 'run', 'screenshot'];
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);

export function buildTools(h: OperatorHelpers, userId: string, flags: Record<string, boolean>): OperatorTool[] {
  const t: OperatorTool[] = [
    { name: 'calculate', description: 'Exact arithmetic and algebra values (fractions stay exact).', args: '{"expression": string}', risk: 'read', run: (a) => { const n = parse(str(a.expression, 300)); const q = exact(n); return q ? showQ(q) : String(evaluate(n)); } },
    { name: 'read_url', description: 'Read one public https web page as plain text (private networks are refused).', args: '{"url": string}', risk: 'read', run: async (a, c) => { const f = await fetchPublic(str(a.url, 2000), { resolve: h.net?.resolve, get: h.net?.get, signal: c.signal }); return `${f.title ? `Title: ${f.title}\n` : ''}URL: ${f.url}\n\n${f.text}${f.truncated ? '\n[page cut here]' : ''}`; } },
    { name: 'search_sources', description: `Search research and code sources. source is one of: ${SOURCES.join(', ')}. Returns names, links, short descriptions and licences.`, args: '{"source": string, "query": string}', risk: 'read', run: async (a, c) => {
      const id = str(a.source, 20); const ad = ADAPTERS.find((x) => x.id === id && (SOURCES as readonly string[]).includes(id)); if (!ad) throw new Error(`source must be one of ${SOURCES.join(', ')}`); if (ad.needsKey) throw new Error(`${ad.label} needs an API key that is not configured.`);
      const found = await ad.search(new SourceFetcher({ fetch: h.net?.fetch || fetch, maxRetries: 1 }), str(a.query, 200), {}); if (c.signal.aborted) throw new Error('stopped');
      return found.slice(0, 8).map(quarantine).map((f) => ({ name: f.name, url: f.url, description: str(f.description, 240), license: f.license })); } },
    { name: 'wikipedia_search', description: 'Look up encyclopedia articles on Wikipedia (English). Returns titles and short extracts with links.', args: '{"query": string}', risk: 'read', run: async (a, c) => {
      const q = encodeURIComponent(str(a.query, 150)); const f = h.net?.fetch || fetch; const r = await f(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&srlimit=5&format=json&origin=*`, { signal: c.signal, headers: { 'User-Agent': 'PrimePipOperator/1.0' } });
      if (!r.ok) throw new Error(`Wikipedia answered ${r.status}`); const j: any = await r.json(); return (j?.query?.search || []).slice(0, 5).map((x: any) => ({ title: str(x.title, 120), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(x.title).replace(/ /g, '_'))}`, extract: str(String(x.snippet || '').replace(/<[^>]+>/g, ''), 300) })); } },
    { name: 'make_document', description: 'Save a document into the person\'s Prime files. format: md, pdf, docx, xlsx or html. markdown uses # headings, - bullets and | tables.', args: '{"title": string, "markdown": string, "format": string}', risk: 'read', ms: 4 * 60_000 /* normally well under a second; only a PDF that needs the browser takes long */, run: async (a, c) => { const f = str(a.format || 'md', 8).toLowerCase(); if (!['md', 'pdf', 'docx', 'xlsx', 'html'].includes(f)) throw new Error('format must be md, pdf, docx, xlsx or html'); const d = await h.saveDocument(userId, str(a.title || 'Document', 120), str(a.markdown, 100_000), f); keepFile(c.memo, d); return `Saved ${d.name} (${d.bytes} bytes${d.pages ? `, ${d.pages} page${d.pages === 1 ? '' : 's'}` : ''}) to the person's files (id ${d.id}).${d.text ? ` The file contains:\n${d.text.slice(0, 1500)}${d.text.length > 1500 ? ' …' : ''}` : ''}`; } },
  ];
  if (flags.system && h.sight) t.push({ name: 'see_terminal', description: 'See the live state of this terminal: which parts are slow or failing, which outside service each part waits for, server load, and why. Real measurements from the last 5 to 10 minutes.', args: '{}', risk: 'read', run: async () => h.sight!() });
  if (flags.computer) {
    const pick = async (a: any) => { const devs = await h.computer.devices(userId); const d = devs.find((x) => x.id === str(a.deviceId, 60)) || devs.find((x) => x.online) || devs[0]; if (!d) throw new Error('No computer is paired. Pair one in My Computer first.'); if (!d.online) throw new Error(`${d.name} is offline.`); return d; };
    t.push({ name: 'computer_look', description: 'Look at the person\'s own computer (read only, inside the folders they allowed). action: list{path}, stat{path}, read{path}, search{path,query}.', args: '{"action": "list|stat|read|search", "args": object, "deviceId"?: string}', risk: 'read', run: async (a, c) => { if (!READ_ACTIONS.includes(str(a.action, 12))) throw new Error('computer_look only does list, stat, read, search'); const d = await pick(a); return clipJson(await h.computer.run(userId, d.id, a.action, a.args || {}, c.signal)); } });
    t.push({ name: 'computer_do', description: `Change something on the person\'s own computer. action is one of: ${DO_ACTIONS.join(', ')}. The person approves here and again on their computer.`, args: '{"action": string, "args": object, "deviceId"?: string}', risk: 'change', run: async (a, c) => { if (!DO_ACTIONS.includes(str(a.action, 12))) throw new Error(`action must be one of ${DO_ACTIONS.join(', ')}`); const d = await pick(a); return clipJson(await h.computer.run(userId, d.id, a.action, a.args || {}, c.signal)); } });
  }
  return t;
}
const clipJson = (v: unknown) => { const s = JSON.stringify(v, (k, x) => (k === 'base64' && typeof x === 'string' ? `[${x.length} base64 characters not shown]` : x)) ?? 'null'; return s.length > 6000 ? `${s.slice(0, 6000)} …[cut]` : s; };

const fileType = (v: unknown) => { const f = str(v, 8).toLowerCase(); if (!['pdf', 'docx', 'pptx', 'xlsx', 'md'].includes(f)) throw new Error('Choose PDF, Word, PowerPoint, Excel or text.'); return f; };
/** An agent as the Operator runs it: experts do their work the Prime Pro way, and answers of the others are reviewed once more. */
export const roleOf = (h: OperatorHelpers) => (a: AgentDef): Role => {
  const pro = h.pro; if (!pro) return a; const { expert, polish } = a;
  return { ...a,
    ...(expert ? { work: async (x) => {
      const out = await pro().work({ userId: x.userId, goal: x.goal, expert, known: x.known, signal: x.signal, say: x.say, notes: x.notes, light: x.member }); x.memo.works = [...(x.memo.works ?? []), out.text].slice(-8);
      const format = formatIn(x.goal); if (format) try { const d = await h.saveDocument(x.userId, out.title, out.text, format); keepFile(x.memo, d); x.say('Saved', d.name); } catch (e: any) { out.left.push(`The ${format.toUpperCase()} file could not be made (${str(e?.message, 100)}); the text is complete here.`); }
      await pro().keep(x.userId, { goal: x.goal, who: a.name, title: out.title, text: out.text, note: proNote(out) }).catch(() => undefined); return { answer: out.text, note: proNote(out) };
    } } : {}),
    ...(polish ? { lift: async (x) => { const out = await pro().polish({ userId: x.userId, goal: x.goal, expert: polish, known: x.evidence, answer: x.answer, signal: x.signal, say: x.say }); return { text: out.text, note: proNote({ ...out, left: [], sources: [] }) }; } } : {}) };
};

export function mountOperator(r: Router, h: OperatorHelpers): { operator: Operator; role: (a: AgentDef) => Role } {
  const role = roleOf(h);
  const op: Operator = new Operator({ router: () => (h.modelReady() ? h.router() : null), tools: (u, f, run) => {
    if (typeof run.memo.toolbox === 'function') return run.memo.toolbox(); // Prime's own missions bring their own set of tools
    const basic = buildTools(h, u, f); const who = agentById(run.agent); if (!who || !h.team) return basic;
    const all = teamTools({ ...h.team, operator: () => op, role }, u, f, run.memo, basic); return who.tools.flatMap((n) => all[n] ?? []);
  } });
  const gate = async (req: Request, res: Response, perMin = 60, staff = false): Promise<string> => { const u = staff ? await h.staffMember(req, res) : await h.member(req, res); if (!u) return ''; if (h.limited(`op:${u}:${req.method}:${req.route?.path || ''}`, perMin)) { h.fail(res, 'Too many requests in a minute.', 429); return ''; } return u; };
  const B = '/core/operator', G = '/core/guide'; let looking = 0;
  const staffReq = (req: Request) => h.isStaff?.(req) === true; const share = new FairUse(3, 20, 'agent tasks');
  /** Members never see which AI model worked for them. */
  const shown = (req: Request, run: RunView): RunView => (staffReq(req) ? run : { ...run, model: null });

  // ── Members reach the reading and calculating agents through Ask Prime; the Prime Agent page itself stays with the owner.
  // ── Prime's team: the owner picks a specialist (or the Manager) and gives it a goal. Watching, steering, approving and stopping use the operator routes below.
  if (h.team) {
    r.get('/core/team', async (req, res) => { const u = await gate(req, res, 60, true); if (!u) return; res.json({ ok: true, model: h.modelReady(), groups: GROUPS, agents: TEAM.map((a) => ({ id: a.id, group: a.group, expert: !!a.expert, name: a.name, does: a.does, example: a.example, basedOn: a.basedOn, computer: !!a.computer, needsTrades: !!a.needsTrades, minutes: Math.round(a.maxMs / 60_000) })), runs: op.list(u).filter((x) => agentById(x.agent?.id)).slice(0, 8) }); });
    r.get('/core/team/works', async (req, res) => { const u = await gate(req, res); if (!u) return; try { res.json({ ok: true, works: (await h.pro?.().works(u)) ?? [] }); } catch (e) { h.fail(res, e, 500); } });
    r.get('/core/team/works/:at', async (req, res) => { const u = await gate(req, res); if (!u) return; try { const w = await h.pro?.().finished(u, Number(req.params.at)); if (!w) return h.fail(res, 'That piece of work is no longer kept.', 404); res.json({ ok: true, work: w }); } catch (e) { h.fail(res, e, 500); } });
    r.post('/core/team/works/:at/save', async (req, res) => { const u = await gate(req, res, 12); if (!u) return; try { const w = await h.pro?.().finished(u, Number(req.params.at)); if (!w) return h.fail(res, 'That piece of work is no longer kept.', 404); const d = await h.saveDocument(u, w.title, w.text, fileType(req.body?.format)); res.json({ ok: true, file: { id: d.id, name: d.name } }); } catch (e) { h.fail(res, e, 422); } });
    r.post('/core/team/start', express.json({ limit: '900kb' }), async (req, res) => {
      const u = await gate(req, res, 8); if (!u) return; const staff = staffReq(req); const goal = str(req.body?.goal, 6000).trim(); const auto = req.body?.agent === 'auto' || !req.body?.agent;
      if (auto) { const want = routeByRules(goal); if (['build', 'model', 'video', 'image', 'music'].includes(want.intent) && want.confidence >= 0.9) return void res.json({ ok: true, studio: want.intent }); } // apps, films, pictures and music are made in their own studios
      const who = auto ? chooseAgent(goal, staff ? undefined : MEMBER_AGENTS) : agentById(req.body?.agent); if (!who) return h.fail(res, 'Choose one of the agents.', 422);
      if (!staff && !MEMBER_AGENTS.includes(who.id)) return h.fail(res, 'Only the admin can use this agent.', 403);
      const full = staff ? null : share.take(u); if (full) return h.fail(res, full, 429);
      try { res.json({ ok: true, run: shown(req, op.start(u, goal, { computer: staff && !!who.computer, system: staff }, { role: role(who), memo: { trades: cleanTrades(req.body?.trades) }, member: !staff })) }); } catch (e) { if (!staff) share.back(u); h.fail(res, e, 422); }
    });
  }
  r.get(`${B}/status`, async (req, res) => { const u = await gate(req, res); if (!u) return; res.json({ ok: true, model: h.modelReady(), tools: buildTools(h, u, { system: h.isStaff?.(req) === true }).map((t) => ({ name: t.name, description: t.description, needsApproval: t.risk === 'change' })), limits: { actions: 14, minutes: 5, runsAtOnce: 2 } }); });
  r.get(`${B}/runs`, async (req, res) => { const u = await gate(req, res); if (!u) return; res.json({ ok: true, runs: op.list(u).map((x) => shown(req, x)) }); });
  r.post(`${B}/start`, async (req, res) => {
    const wantsComputer = req.body?.useComputer === true; const u = await gate(req, res, 8, wantsComputer); if (!u) return;
    try { res.json({ ok: true, run: shown(req, op.start(u, str(req.body?.goal, 2000), { computer: wantsComputer, system: staffReq(req) }, { member: !staffReq(req) })) }); } catch (e) { h.fail(res, e, 422); }
  });
  r.get(`${B}/:id`, async (req, res) => { const u = await gate(req, res, 240); if (!u) return; try { res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, run: shown(req, op.get(u, String(req.params.id))) }); } catch (e) { h.fail(res, e, 404); } });
  r.post(`${B}/:id/steer`, async (req, res) => { const u = await gate(req, res, 30); if (!u) return; try { res.json({ ok: true, run: shown(req, op.steer(u, String(req.params.id), str(req.body?.text, 1000))) }); } catch (e) { h.fail(res, e, 422); } });
  r.post(`${B}/:id/stop`, async (req, res) => { const u = await gate(req, res, 30); if (!u) return; try { res.json({ ok: true, run: shown(req, op.stop(u, String(req.params.id))) }); } catch (e) { h.fail(res, e, 404); } });
  /** Saves a finished answer as a file, exactly as it stands. */
  r.post(`${B}/:id/save`, async (req, res) => { const u = await gate(req, res, 12); if (!u) return; try { const run = op.get(u, String(req.params.id)); if (!run.answer) throw new Error('There is no finished answer to save yet.'); const f = fileType(req.body?.format); const d = await h.saveDocument(u, /^#\s+(.+)$/m.exec(run.answer)?.[1]?.slice(0, 100) || run.goal.slice(0, 80), run.answer, f); res.json({ ok: true, file: { id: d.id, name: d.name } }); } catch (e) { h.fail(res, e, 422); } });
  r.post(`${B}/:id/approve`, async (req, res) => { const u = await gate(req, res, 30); if (!u) return; try { res.json({ ok: true, run: shown(req, op.approve(u, String(req.params.id), req.body?.approve === true)) }); } catch (e) { h.fail(res, e, 422); } });

  r.get(`${G}/status`, async (req, res) => { const u = await gate(req, res); if (!u) return; const o = await ocrStatus(); res.json({ ok: true, ocr: o.ok, ocrLanguages: o.langs.filter((l) => ['eng', 'urd', 'ara', 'hin'].includes(l)), model: h.modelReady(), vision: h.modelReady(true) }); });
  r.post(`${G}/look`, async (req, res) => {
    const u = await gate(req, res, 30); if (!u) return; if (looking >= 2) return h.fail(res, 'Prime is busy reading other screens. Try again in a moment.', 429);
    const raw = String(req.body?.image || ''); const b64 = raw.replace(/^data:image\/(?:png|jpe?g);base64,/i, ''); if (!b64 || b64.length > MAX_IMAGE * 1.4 || !/^[A-Za-z0-9+/=\r\n]+$/.test(b64)) return h.fail(res, 'Send the screenshot as a base64 PNG or JPEG under 6 MB.', 422);
    looking++; try { const out = await guide({ image: Buffer.from(b64, 'base64'), question: str(req.body?.question, 500), router: h.modelReady(true) ? h.router() : null }); res.setHeader('Cache-Control', 'no-store'); res.json(out); } catch (e) { h.fail(res, e, 422); } finally { looking--; }
  });
  return { operator: op, role };
}
