/**
 * WHAT PRIME KNOWS ABOUT THE TERMINAL. Every category, tab, panel, button, field and explanation, searched in this browser:
 *   the terminal map    read from the program at every build (vite.terminal-map.ts), so new things are known in the same release
 *   the Briefs          what each category and tool is for, how to use it and what it gives, in English and Urdu
 *   built tools         what the terminal has added by itself since the last release
 *   for the admin also  the Admin Panel, Prime Agent, and the live state of the data sources and the Data Audit
 * Loaded on the first question. Members without a subscription get explanations; sections are opened for subscribers only.
 */
import type { Part, TerminalMap } from '../../vite.terminal-map';
import { NAV_CATEGORIES, NAV_GROUPS, isOwner, navCategory } from '../data/navigation';
import { BRIEFS, briefFor as openBrief, builtTools, learnBriefs, type CategoryBrief } from '../data/briefs';
import type { ADMIN_BRIEFS } from '../data/adminBriefs';
import { ALLOWED_DEMO_CATEGORIES, CATEGORY_SUMMARIES } from '../data/categorySummaries';
import { CATEGORIES } from '../data/terminalCategories';
import { UPDATES } from '../data/updates';
import { updatesFor } from './updateFeed';
import { hasPaidAccess } from './authClient';
import { TOOL_EVENT } from './openTool';

/** Loaded for the admin only. */
let adminBriefs: typeof ADMIN_BRIEFS = {};
const briefFor = (key: string): CategoryBrief | null => openBrief(key) ?? adminBriefs[key]?.brief ?? null;
type Person = { role?: string; isDeveloper?: boolean } | null | undefined;
type Kind = 'category' | 'tool' | 'tab' | 'panel' | 'button' | 'field' | 'point';
interface Doc { cat: string; path: string[]; kind: Kind; name: string; about: string; key?: string; owner: boolean; /** Its name can be read on the page. */ head?: boolean; part?: Part; n: Set<string>; p: Set<string>; t: Set<string>; said: string }
export interface Place { cat: string; path: string[]; part?: Part; /** The words of the question that were found here. */ met: Set<string>; score: number; sure: number; best: Doc; hits: Doc[]; owner: boolean }

const HIDDEN = new Set(['BACKTEST_REPLAY', 'IMPROVEMENT', 'AI_COACH', 'REFERRALS']); const ADMIN_CATS = new Set(['ADMIN', 'PRIME_AGENT', 'EVOLUTION']);
const STOP = new Set('a an the is are was be of to in on at for from with and or not it its this that these those my me i you your we our us do does did can could would should will have has had what which who whom whose where when why how much many there here please tell about explain describe show open give want need know like use used using work works working mean means meaning purpose function functions feature features option options category categories section sections tab tabs button buttons page pages screen panel terminal app command center prime pip fx bro sir hi hello ok okay thing things item items find get go take launch start see look click press inside under part menu kya hai hain ka ki ke ko se mein me main par pe ye yeh wo woh is us aur ya kaise kese kahan kab kyun kyu kis kaun kon konsa kaunsa karta karti karte hota hoti hote batao bataiye bata samjhao samjhaiye do dein den kholo khol khulta jao chalo dikhao mujhe hum ap aap iska iski uska matlab kaam kam liye lie wala wali exactly right now currently today really all any some also still just only then than them they him her his one two first next another other others more most own new person people every each after before again always never been being were am if but so because into out up down off over about very well good mera meri mere apna apne apni sakta sakti sakte hoon hun hu karni karna karne karun karoon karu dekhun dekhna dekho raha rahi rahe chahta chahti chahiye aaj abhi sab kuch aik ek koi agar phir bhi nahi nahin کیا ہے ہیں کا کی کے کو سے میں پر یہ وہ اور بتائیں بتاؤ بتا سمجھائیں سمجھاؤ کیسے کہاں استعمال کریں کرتے کھولو کھولیں مجھے ہم آپ اس جو بھی کام لیے'.split(' '));
const SAME: Record<string, string> = { khabar: 'news', khabrein: 'news', khabren: 'news', sona: 'gold', nuqsan: 'loss', munafa: 'profit', khatra: 'risk', jazbat: 'emotion', namaz: 'prayer', salah: 'prayer', dost: 'friend', theme: 'theme', colour: 'color', pnl: 'profit', positioning: 'cot', retail: 'sentiment', mt4: 'mt5', metatrader: 'mt5', audits: 'audit', login: 'login', logins: 'login', signin: 'login', student: 'member', students: 'member', customer: 'member', customers: 'member', user: 'member', users: 'member', practise: 'practice', practising: 'practice', purana: 'past', purane: 'past', purani: 'past', old: 'past', darker: 'dark', brighter: 'bright', message: 'chat', messages: 'chat', paisa: 'money', paise: 'money', seekhna: 'learn', sikhna: 'learn', calculated: 'calculate', calculation: 'calculate', formula: 'calculate', percent: 'percent', working: 'state', broken: 'state' };
const stem = (w: string) => { const s = SAME[w] ?? w; return /^[a-z]+$/.test(s) && s.length > 4 ? s.replace(/(?:ies)$/, 'y').replace(/(?<=[a-z]{3})(?:ing|ers?|ed|es|s)$/, '').replace(/(?<=[a-z]{4})e$/, '') : s; };
export const plain = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
const words = (s: string) => plain(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem); const every = (s: string) => plain(s).split(' ').filter(Boolean).map(stem);
const catName = (id: string) => navCategory(id)?.name ?? (id === 'TERMINAL' ? 'Everywhere in the terminal' : CATEGORIES[id]?.replace(/^\d+[a-z]?\.\s*/i, '') ?? id);

interface Library { docs: Doc[]; parts: TerminalMap; idf: Map<string, number>; owner: boolean; tools: number }
let shelf: Library | null = null; let opening: Promise<Library> | null = null;
function doc(cat: string, path: string[], kind: Kind, name: string, about: string, owner: boolean, key?: string): Doc { return { cat, path, kind, name, about, owner, key, n: new Set(every(name)), p: new Set(every([catName(cat), ...path].join(' '))), t: new Set(words(about)), said: ` ${plain(name)} ` }; }
const told = (b: CategoryBrief) => [b.what, ...b.how, ...b.why, ...(b.note ? [b.note] : [])].map((x) => x.join(' ')).join(' ');

function build(maps: TerminalMap[], owner: boolean): Library {
  const docs: Doc[] = [], parts: TerminalMap = {}; for (const m of maps) for (const [c, l] of Object.entries(m)) if (!HIDDEN.has(c)) (parts[c] ??= []).push(...l.map((p) => (ADMIN_CATS.has(c) ? { ...p, owner: true as const } : p)));
  for (const c of NAV_CATEGORIES) { if (c.owner && !owner) continue; const b = briefFor(c.id), s = CATEGORY_SUMMARIES[c.id]; docs.push(doc(c.id, [], 'category', c.name, [c.desc, c.words ?? '', b ? `${b.name[1]} ${told(b)}` : '', s?.overview ?? '', ...(s?.keyFeatures ?? [])].join(' '), !!c.owner, c.id)); }
  for (const [key, b] of [...Object.entries(BRIEFS), ...builtTools()]) { const [c, t] = key.split('/'); if (!t || c === 'GROUP' || (ADMIN_CATS.has(c) && !owner)) continue; docs.push(c === 'AUTO' ? doc('MARKET_LAB', ['Built for today', b.name[0]], 'tool', b.name[0], `${b.name[1]} ${told(b)}`, false, key) : doc(c, [b.name[0]], 'tool', b.name[0], `${b.name[1]} ${told(b)}`, false, key)); }
  if (owner) for (const [key, a] of Object.entries(adminBriefs)) docs.push(doc(key.split('/')[0], a.path, 'tool', a.brief.name[0], `${a.brief.name[1]} ${told(a.brief)}`, true, key));
  for (const [c, l] of Object.entries(parts)) for (const p of l) {
    const o = !!p.owner; const end = p.path.at(-1); const from = docs.length; docs.push(doc(c, p.path, 'panel', p.name || p.heads[0] || end || '', [...p.heads, ...p.texts, p.about ?? ''].join(' '), o)); for (const h of p.heads) docs.push({ ...doc(c, p.path, 'panel', h, p.texts.slice(0, 3).join(' '), o), head: !h.includes('…') });
    for (const t of p.tabs) docs.push(doc(c, t.name === end ? p.path : [...p.path, t.name], 'tab', t.name, t.about ?? '', o, BRIEFS[`${c}/${t.id}`] ? `${c}/${t.id}` : undefined)); for (const [n, a] of p.items) docs.push(doc(c, p.path, 'point', n, a, o)); for (const b of p.buttons) docs.push(doc(c, p.path, 'button', b, '', o)); for (const f of p.fields) docs.push(doc(c, p.path, 'field', f, '', o)); for (let i = from; i < docs.length; i++) docs[i].part = p;
  }
  const df = new Map<string, number>(); for (const d of docs) for (const w of new Set([...d.n, ...d.t])) df.set(w, (df.get(w) ?? 0) + 1); const idf = new Map([...df].map(([w, n]) => [w, Math.log(1 + docs.length / n)])); return { docs, parts, idf, owner, tools: builtTools().length };
}
let loadingTools = false, nextToolCheck = 0;
function refreshPublicTools(user:Person){
  if(loadingTools||Date.now()<nextToolCheck||typeof window==='undefined'||typeof fetch==='undefined'||!hasPaidAccess(user as never))return;
  loadingTools=true;
  nextToolCheck=Date.now()+60000;
  void fetch('/api/market-lab/auto',{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(3000)})
    .then(r=>r.ok?r.json():null).then(j=>{
      const items=(j?.data??j)?.tools;
      if(!Array.isArray(items))return;
      const usable=items.filter(t=>t?.id&&Array.isArray(t?.brief?.name)&&Array.isArray(t.brief.what)&&Array.isArray(t.brief.how)&&Array.isArray(t.brief.why));
      if(usable.length){learnBriefs(usable);shelf=null}
    }).catch(()=>undefined).finally(()=>{loadingTools=false});
}
export function publicChanges(question:string){
  if(!/\b(?:new|latest|added|recent|changed|updates?|naya|nayi)\b/i.test(question)||!/\b(?:categor(?:y|ies)|terminal|primepipfx|tools?|features?|this app)\b/i.test(question))return '';
  const releases=updatesFor(false).slice(0,4).map(u=>u.date+' · '+u.title+' — '+u.detail);
  const tools=builtTools().slice(-4).map(([,b])=>b.name[0]).join(', ');
  return ['Recent public release notes',...releases,tools?'Available in Market Lab · '+tools:'','Current categories',NAV_CATEGORIES.filter(c=>!c.owner&&!ADMIN_CATS.has(c.id)).map(c=>c.name).join(', ')].filter(Boolean).join('\n');
}
/** Loads the map once for members, and again with the admin's part when the admin asks. */
export async function knowledge(user: Person): Promise<Library> {
  refreshPublicTools(user);
  const owner = isOwner(user); if (shelf && shelf.owner === owner && shelf.tools === builtTools().length) return shelf; if (opening) await opening.catch(() => null); if (shelf && shelf.owner === owner && shelf.tools === builtTools().length) return shelf;
  opening = (async () => {
    const maps = [(await import('virtual:terminal-map')).default]; if (owner) { maps.push((await import('virtual:terminal-map-owner')).default); adminBriefs = (await import('../data/adminBriefs')).ADMIN_BRIEFS; } else adminBriefs = {};
    shelf = build(maps, owner); return shelf;
  })(); try { return await opening; } finally { opening = null; }
}

const WEIGHT: Record<Kind, number> = { category: 1.3, tool: 1.25, tab: 1.2, panel: 1, point: 0.95, button: 0.95, field: 0.8 };
export function search(lib: Library, question: string, limit = 4): Place[] {
  const q = [...new Set(words(question))]; if (!q.length) return []; const said = ` ${plain(question)} `; const w = (t: string) => lib.idf.get(t) ?? 2.5; const total = q.reduce((s, t) => s + w(t), 0); const places = new Map<string, Place>();
  const number = new Map<Part, number>();
  for (const d of lib.docs) {
    let s = 0, met = 0, inName = 0; const found: string[] = []; for (const t of q) { const k = w(t); if (d.n.has(t)) { s += 5 * k; inName++; } else if (d.p.has(t)) s += 2 * k; else if (d.t.has(t)) s += k; else continue; met += k; found.push(t); } if (!s) continue;
    if (inName) s *= 0.55 + 0.45 * Math.sqrt(inName / Math.max(1, d.n.size)); if (d.said.length > 6 && said.includes(d.said) && [...d.n].some((t) => !STOP.has(t))) s += 6 * [...d.n].reduce((x, t) => x + (q.includes(t) ? w(t) : 0), 0); const sure = met / total; s *= WEIGHT[d.kind] * (0.15 + 0.85 * sure * sure);
    // What stands everywhere (themes, prayer times, notifications …) is many separate windows, so each of them is a place of its own.
    const own = d.cat === 'TERMINAL' && d.part ? (number.get(d.part) ?? (number.set(d.part, number.size + 1), number.size)) : 0; const key = `${[d.cat, ...d.path].join('›')}#${own}`; const p = places.get(key); if (!p) places.set(key, { cat: d.cat, path: d.path, part: own ? d.part : undefined, met: new Set(found), score: s, sure, best: d, hits: [d], owner: d.owner }); else { p.hits.push(d); if (own) found.forEach((t) => p.met.add(t)); if (s > p.score) { p.score = s; p.best = d; } p.sure = Math.max(p.sure, sure); }
  }
  for (const p of places.values()) if (p.part) { const all = [...p.met].reduce((x, t) => x + w(t), 0) / total; if (all > p.sure) { p.score *= (0.15 + 0.85 * all * all) / (0.15 + 0.85 * p.sure * p.sure); p.sure = all; } p.score *= 0.9; }
  return [...places.values()].sort((a, b) => b.score - a.score || a.path.length - b.path.length).slice(0, limit).filter((p, i, l) => i === 0 || p.score > l[0].score * 0.4);
}

export const where = (p: { cat: string; path: string[]; part?: Part }) => [catName(p.cat), ...p.path, ...(p.part?.name && p.cat === 'TERMINAL' ? [p.part.name] : [])].join(' › ');
/** May this person open it, and in which words is that said? */
export function access(p: { cat: string; owner?: boolean }, user: Person): { open: boolean; text: string } {
  if (isOwner(user)) return { open: true, text: p.owner || ADMIN_CATS.has(p.cat) ? 'Only you, the admin, can open it.' : 'You can open it now.' }; if (p.owner || ADMIN_CATS.has(p.cat)) return { open: false, text: 'Only the admin can open it.' }; if (hasPaidAccess(user as never)) return { open: true, text: 'You can open it now.' };
  return { open: false, text: ALLOWED_DEMO_CATEGORIES.includes(p.cat) ? 'You can look at it yourself in the demo. Prime opens sections for members with an active subscription.' : 'It opens with an active subscription.' };
}
export const ADMIN_LINE = { ADMIN: 'The Admin Panel is the owner’s control room for members, access and the system. Only the admin can open it, and what is inside is private.', PRIME_AGENT: 'The Prime Agent category is the admin’s private workshop. You do not need it: ask me here, and what I make opens on your main screen.', AUDIT: 'Data Audit and “Sources & Method” are checks for the admin: they show whether every score is built from fresh, real data. Only the admin can open them.' };
/** Questions of members about the private parts get one honest sentence and nothing from inside. */
export function privateLine(question: string, user: Person): string | null { if (isOwner(user)) return null; const q = ` ${plain(question)} `; if (/ (?:admin(?:istrat\w+)?|owner|developer) (?:panel|page|area|section|category|dashboard|tools?) | admin panel | (?:pro )?evolution (?:engine|command) /.test(q)) return ADMIN_LINE.ADMIN; if (/ prime agent (?:category|section|page|tab|panel) | (?:open|kholo|inside|khol) (?:the )?prime agent /.test(q)) return ADMIN_LINE.PRIME_AGENT; if (/ data audit | sources? (?:and )?method /.test(q)) return ADMIN_LINE.AUDIT; return null; }

const cut = (l: string[], n: number, sep = '; ') => { let s = ''; for (const x of l) { if (s.length + x.length > n) break; s += (s ? sep : '') + x; } return s; };
/** Everything the program says about one place, the matching things first. */
export function facts(lib: Library, p: Place, user: Person, room = 1500): string {
  const key = p.best.key ?? [...p.hits].find((d) => d.key)?.key ?? (p.path.length ? lib.docs.find((d) => d.kind === 'tool' && d.cat === p.cat && d.name.toLowerCase() === p.path.at(-1)!.toLowerCase())?.key : p.cat); const b = key ? briefFor(key) : null; const s = p.path.length ? null : CATEGORY_SUMMARIES[p.cat]; const cats = !p.path.length && p.cat !== 'TERMINAL';
  const own = p.part ? [p.part] : (lib.parts[p.cat] ?? []).filter((x) => p.path.every((n, i) => x.path[i] === n)); const hitsIn = (x: Part) => p.hits.filter((h) => h.part === x).length + (x.path.length === p.path.length ? 0.5 : 0); const near = [...own].sort((a, c) => hitsIn(c) - hitsIn(a) || a.path.length - c.path.length); const hit = new Set(p.hits.filter((h) => h.kind !== 'category' && h.kind !== 'tool').map((h) => h.name)); const first = <T,>(l: T[], name: (x: T) => string) => [...l.filter((x) => hit.has(name(x))), ...l.filter((x) => !hit.has(name(x)))]; const one = (l: string[]) => [...new Set(l)];
  const tabs = near.flatMap((x) => x.tabs.map((t) => (t.about ? `${t.name} (${t.about})` : t.name))), tools = !cats ? [] : lib.docs.filter((d) => d.kind === 'tool' && d.cat === p.cat && d.key).map((d) => `${d.path.join(' › ')} (${briefFor(d.key!)?.what[0] ?? ''})`);
  // Panel by panel, so a button is never told to belong to another panel. The ones that fit the question come first and in detail.
  const many = near.length > 1, k = room / 1500; const panel = (x: Part, n: number) => { const say = (t: string, v: string) => (v ? ` ${t}: ${v}.` : ''); const title = one([...(x.name ? [x.name] : []), ...x.heads]).slice(0, 5).join(', '), under = x.path.slice(p.path.length).join(' › '); return `${many ? `- Panel “${title}”${under ? ` under the tab ${under}` : ''}.` : ''}${say('Explained there', cut(first(x.items, (y) => y[0]).map(([a, c]) => `${a}: ${c}`), n * 0.32))}${say('Buttons', cut(first(x.buttons, (y) => y), n * 0.24))}${say('Fields', cut(first(x.fields, (y) => y), n * 0.14))}${say('Written there', cut(x.texts, n * 0.4, ' | '))}${say('Makers’ note', x.about ? x.about.slice(0, 220) : '')}`; };
  const panels = near.slice(0, 4).map((x, i) => panel(x, [1500, 620, 420, 320][i] * k)), others = one(near.slice(4).map((x) => x.heads[0] ?? x.name).filter(Boolean));
  const line = (k: string, v: string) => (v ? `${k}: ${v}` : ''); const kindOf = p.best.kind === 'button' ? `“${p.best.name}” is a button there.` : p.best.kind === 'field' ? `“${p.best.name}” is a field there.` : '';
  return [`PLACE: ${where(p)}. ${access(p, user).text} ${kindOf}`.trim(), line('What it is for', b?.what[0] ?? s?.overview ?? p.best.about.slice(0, 300)), line('How to use it', b ? b.how.map((x) => x[0]).join(' ') : ''), line('What it gives', b ? b.why.map((x) => x[0]).join(' ') : ''), line('Note', b?.note?.[0] ?? ''), line('Tools inside', cut(tools, 900 * k)), line('Tabs', cut(one(tabs), 500 * k)), ...panels, line('Other panels here', cut(others, 260 * k))].filter(Boolean).join('\n');
}

/** The live state behind the scores. For the admin only, straight from the same checks the two pages show. */
const LIVE = /\b(?:audit|sources?|feeds?|providers?|stale|missing|outdated|data (?:come|from|quality)|method\w*|diagnos\w+|no score|without a score)\b|\bscores?\b.{0,40}\b(?:calculat\w+|made|built|work\w*|why|no|none)\b|\b(?:how|why)\b.{0,60}\bscores?\b/i;
async function liveState(question: string, user: Person): Promise<string> {
  const { adminData } = await import('../components/fundamentalAnalysis/adminData');
  const [d, a] = await Promise.all([adminData<any>('diagnostics').catch(() => null), /audit|stale|missing|score|source|feed/i.test(question) ? adminData<any>('audit').catch(() => null) : null]); const out: string[] = [];
  if (Array.isArray(d?.sources)) out.push(`LIVE DATA SOURCES now (name: state, note): ${cut(d.sources.map((s: any) => `${s.name}: ${s.status}${s.lastSuccess ? `, last success ${String(s.lastSuccess).slice(0, 16)}` : ''}${s.note ? `, ${String(s.note).slice(0, 110)}` : ''}`), 3000)}`);
  if (Array.isArray(a?.assets)) { const bad = a.assets.filter((r: any) => r.score === null || r.stale || r.missing); const q = ` ${plain(question)} `; const one = a.assets.find((r: any) => [r.symbol, r.name].some((x: string) => x && q.includes(` ${plain(x)} `)) || plain(String(r.name || '')).split(' ').some((x) => x.length > 3 && q.includes(` ${x} `))); const told = (r: any) => `${r.name} (${r.symbol}): score ${r.score === null ? 'none' : Number(r.score).toFixed(1)}, confidence ${r.confidence}%, ${r.live} live, ${r.stale} stale, ${r.missing} missing${r.gaps?.length ? `; gaps: ${r.gaps.slice(0, 8).map((g: any) => `${g.name} ${g.status}${g.observedAt ? ` since ${String(g.observedAt).slice(0, 10)}` : ''}`).join(', ')}` : ''}`; out.push(`LIVE DATA AUDIT now: ${a.assets.length} assets, ${a.assets.filter((r: any) => r.score === null).length} without a score. ${one ? `ASKED ABOUT: ${told(one)}. ` : ''}With gaps: ${cut(bad.map((r: any) => `${r.symbol} (${r.live} live, ${r.stale} stale, ${r.missing} missing${r.gaps?.length ? `: ${r.gaps.slice(0, 3).map((g: any) => g.name).join(', ')}` : ''})`), 1400)}`); }
  return out.join('\n');
}

/** Somebody looks for a place, a button or a way to do something. */
const SEEKS = /\b(?:terminal|category|categories|section|tab|button|feature|function|panel|screen|page|app|menu|option|setting|sidebar|icon|badge|top bar|where|which page|how (?:do|can|to)|can (?:i|you)|i want to|is there|kahan|kidhar|kaise|kese|kis jagah)\b|کہاں|کیسے|کدھر|بٹن|سیکشن/i, ASKS = /\b(?:what(?:'s| is| does| are| do)?|why|which|explain|kya|kyun|batao|samjhao|matlab|kaam)\b|کیا|کیوں|بتا|سمجھا/i;
/** The facts that belong to a question, for the model that words the answer. Empty when the question is not about the terminal. */
export async function terminalFacts(question: string, user: Person, room = 3600): Promise<string> {
  const lib = await knowledge(user); const no = privateLine(question, user); if (no) return `FACT: ${no} Say just that.`;
  const owner=isOwner(user)
  const codeQuestion=owner && /\b(?:source code|code audit|codebase|implementation|which file|source file)\b/i.test(question)
  const method=codeQuestion ? [
    'Owner implementation guide. These are known entry points, not the result of inspecting the current server.',
    'Scenario Lab: src/components/PolicyWatch.tsx displays decisions from /api/macro/policy-watch. server/routes/macroRoutes.ts serves the data. server/macro/policyWatch.ts reconciles the archive and calendar. Compare currency, decision date and rate, then check the estimate separately. Inspect a stale flag or date conflict before drawing conclusions.',
    'Ask Prime: src/utils/liveSession.ts handles voice, screen sharing and tools. src/utils/terminalKnowledge.ts matches categories and buttons from the build map. Check the selected role and exact menu label before testing an action.',
    'For other modules give a test plan using the matched screens. Do not invent file names, claim a code review, or disclose private code, credentials or records.'
  ].join(' ') : ''
  const about = owner && LIVE.test(question) && (!codeQuestion || /data audit|data source|missing score|stale feed/i.test(question)); const live = about ? (await liveState(question, user)) || 'LIVE state of the sources: could not be read just now.' : ''; const behind = about ? ['Sources & Method', 'Data Audit'].map((n) => lib.docs.find((d) => d.kind === 'tool' && d.owner && d.name === n)).filter((d): d is Doc => !!d).map((d): Place => ({ cat: d.cat, path: d.path, met: new Set(), score: 99, sure: 1, best: d, hits: [d], owner: true })) : [];
  const places = [...behind, ...search(lib, question, 3).filter((p) => !behind.some((b) => where(b) === where(p)))].slice(0, 3); const top = places[0]; const seeks = SEEKS.test(question);
  const news = /\b(?:here|app|terminal|platform|categor(?:y|ies)|primepipfx|features?|tools?)\b/i.test(question) && /\b(?:what(?:'s| is) new|new (?:features?|things?|tools?)|latest|updates?|changed|naya|nayi)\b/i.test(question) ? updatesFor(isOwner(user)).slice(0, 8).map((u) => `${u.date} ${u.title}: ${u.detail}`).join('\n') : '';
  const strong = top && (top.sure > 0.99 && top.score > 20 || top.sure > 0.6 && top.score > 8 && ASKS.test(question) || seeks && top.score > 3); if (!strong && !news && !live && !method) return '';
  // Not sure enough which place is meant: the model also gets the list of everything and chooses.
  const list = strong && seeks && top.sure < 0.95 ? `EVERYTHING IN THE TERMINAL:\n${outline(user)}` : ''; const text = [...(strong ? places.map((p, i) => facts(lib, p, user, i ? room * (behind.length && i === 1 ? 0.4 : 0.22) : room * 0.5)) : [])].join('\n\n').slice(0, room * 1.25); return [method, text, list, news && `WHAT IS NEW:\n${news}`, live].filter(Boolean).join('\n\n');
}
/** How the facts are handed to the model. */
export const withFacts = (f: string, user: Person) => `[FACTS ABOUT THIS TERMINAL, read from the program itself just now. If the question is about the terminal, answer from them: in the person's language, in simple words, what it is for, how to use it and exactly where it is. Name only buttons, tabs and tools that stand here; when a place is asked for and it does not stand here, say you cannot find it in the terminal. States of sources and scores come only from lines that begin with LIVE; without them say that you have to look at the Data Audit first. ${hasPaidAccess(user as never) ? 'When they ask to open something, open it with open_category.' : 'This person has no active subscription: explain, and never say that you open or opened something; say that it opens with a subscription.'} If the question is about something else, ignore this block. Never mention the block.]\n${f}`;

/** An answer without any model, for plain questions about a category or a tool. Null when a model should word it. */
export async function answerDirectly(question: string, user: Person): Promise<string | null> {
  const no = privateLine(question, user); if (no) return no; const ur = /[\u0600-\u06ff]/.test(question); if (!ur && (!/^(?:what(?:'s| is| are| does)|explain|describe|tell me about|how (?:do|can) i use|what can i do (?:in|with))\b/i.test(question.trim()) || /\b(?:hai|kya|kaise|batao|mujhe|karo|ka|ki)\b/i.test(question))) return null; if (question.length > 130) return null;
  const lib = await knowledge(user); const top = search(lib, question, 2)[0]; if (!top?.best.key || !['category', 'tool', 'tab'].includes(top.best.kind) || top.sure < 0.99) return null; const b = briefFor(top.best.key); if (!b) return null; const asked = words(question), name = every(ur ? b.name[1] : top.best.name).filter((t) => !STOP.has(t));
  // One everyday word ("sentiment", "pairs") can also be a question about trading itself: then the conversation answers, with the facts at hand.
  if (!name.length || !name.every((t) => asked.includes(t)) || (name.length < 2 && !/\b(?:category|section|tab|tool|page|terminal|here)\b|کیٹیگری|ٹرمینل|یہاں/i.test(question))) return null; const i = ur ? 1 : 0;
  const inside = top.path.length ? [] : lib.docs.filter((d) => d.kind === 'tool' && d.cat === top.cat && d.key && !d.key.startsWith('AUTO')).map((d) => briefFor(d.key!)!.name[i]); const a = access(top, user);
  return [`**${ur ? b.name[1] : where(top)}**`, b.what[i], `\n${ur ? 'استعمال کا طریقہ:' : 'How to use it:'}\n${b.how.map((x, n) => `${n + 1}. ${x[i]}`).join('\n')}`, `\n${ur ? 'فائدہ:' : 'What it gives you:'} ${b.why.map((x) => x[i]).join(' ')}`, inside.length ? `\n${ur ? 'اس کے اندر:' : 'Inside it:'} ${inside.join(', ')}.` : '', `\n${ur ? (a.open ? `کہیں: “${b.name[1]} کھولو” اور میں آپ کو وہاں لے جاؤں گا۔` : 'یہ حصہ فعال سبسکرپشن کے ساتھ کھلتا ہے۔') : a.open ? `Say “open ${top.path.at(-1) ?? catName(top.cat)}” and I take you there.` : a.text}`].filter(Boolean).join('\n');
}

/** "Open the Data Audit", "surprise index kholo": what is meant, or null when it is no request of this kind. */
export function openTarget(text: string): string | null {
  const t = text.trim().replace(/[.!?۔؟]+$/, ''); if (t.length > 110 || /https?:/i.test(t) || /\b(?:don['’]?t|do not|never|close|delete|buy|sell|trade)\b/i.test(t)) return null;
  const m = /^(?:(?:hey|ok|please|prime|can you|could you|kindly|now|i want (?:you )?to|i want to see)[, ]+)*(?:open|go to|take me to|show me|show|navigate to|switch to|bring up|launch)\s+(?:up )?(?:the |my )?(.{3,80})$/i.exec(t) ?? /^(?:(?:prime|zara|please|mujhe|ab)[, ]+)*(.{3,70}?)\s+(?:ko\s+)?(?:khol(?:o|ein|iye|en| do| dein| den)?|kholna|dikha(?:o|ein| do| dein)?|par le (?:jao|chalo)|pe le (?:jao|chalo))$/i.exec(t) ?? /^(.{2,70}?)\s*(?:کو\s*)?(?:کھول(?:و|یں|ئے)?(?:\s*(?:دو|دیں))?|دکھا(?:ؤ|ئیں)|پر لے (?:جاؤ|چلو))$/.exec(t); return m ? m[1].trim() : null;
}
export interface Opening { cat: string; path: string[]; key?: string; /** A heading to bring into view. */ spot?: string; owner: boolean; label: string; about: string }
/** Finds the one place a name means. All its words must fit, otherwise it is left to the conversation. */
export function findOpening(lib: Library, name: string): Opening | null {
  const q = [...new Set(words(name))]; if (!q.length) return null; const list = lib.docs.filter((d) => (d.kind === 'category' || d.kind === 'tool' || d.kind === 'tab' || d.head) && d.cat !== 'TERMINAL' && q.every((t) => d.n.has(t) || d.p.has(t) || (d.kind === 'category' && every(navCategory(d.cat)?.words ?? '').includes(t))) && q.some((t) => d.n.has(t) || d.kind === 'category'));
  const rank = (d: Doc) => { const extra = [...d.n].filter((t) => !q.includes(t) && !STOP.has(t)).length, direct = q.filter((t) => d.n.has(t)).length; return direct * 10 - extra * 3 - d.path.length + (d.kind === 'category' ? 1.5 : 0) + (d.key ? 0.5 : 0) - (d.head ? 2 : 0); }; const best = list.sort((a, b) => rank(b) - rank(a))[0]; if (!best || rank(best) < 4) return null;
  return { cat: best.cat, path: best.path, key: best.key, owner: best.owner, ...(best.head ? { spot: best.name } : {}), label: best.head ? `${where(best)} › ${best.name}` : where(best), about: (best.key && briefFor(best.key)?.what[0]) || (best.kind === 'tab' ? best.about.slice(0, 200) : '') };
}
const shown = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }; const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A card that carries the name somewhere inside. */
function tile(want: string): HTMLElement | null { const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) if (plain(n.data) === want) { const e = n.parentElement?.closest<HTMLElement>('button,a[role="button"],[role="button"],[role="tab"],.cursor-pointer'); if (e && !e.closest('.pp-side,.pp-top,.pp-bottom,.prime-dock,.pa-workspace,.pms') && shown(e)) return e; } return null; }
/** Presses the tab with this name on the page. Only names of tabs from the map come here, never other buttons. */
async function pressTab(name: string, ms = 5000): Promise<boolean> {
  const want = plain(name); for (const end = Date.now() + ms; Date.now() < end; await rest(200)) {
    const l = [...document.querySelectorAll<HTMLElement>('[role="tab"],button,a[role="button"],summary')].filter((e) => !e.closest('.pp-side,.pp-top,.pp-bottom,.prime-dock,.pa-workspace,.pms') && shown(e)); const text = (e: HTMLElement) => plain(e.innerText || e.getAttribute('aria-label') || ''); const hit = l.find((e) => text(e) === want) ?? l.find((e) => text(e).startsWith(`${want} `) && text(e).length < want.length + 260) ?? l.find((e) => e.getAttribute('role') === 'tab' && text(e).includes(want)) ?? tile(want);
    if (hit) { if (hit.getAttribute('aria-selected') !== 'true' && hit.getAttribute('aria-pressed') !== 'true') hit.click(); hit.scrollIntoView({ block: 'nearest' }); return true; }
  } return false;
}
/** Brings a heading into view and unfolds it when it is folded. */
async function reveal(name: string, ms = 3500): Promise<boolean> {
  const want = plain(name); for (const end = Date.now() + ms; Date.now() < end; await rest(250)) { const out = '.pp-side,.pp-top,.prime-dock,.pms,script,style'; const head = [...document.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,summary,legend,button[aria-expanded]')].find((x) => !x.closest(out) && shown(x) && plain(x.innerText).startsWith(want)); let e = head; if (!e) { const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode() as Text | null; n && !e; n = walk.nextNode() as Text | null) { const x = n.parentElement; if (x && plain(n.data).startsWith(want) && !x.closest(out) && shown(x)) e = x; } } if (!e) continue; const fold = e.closest('summary'); if (fold && !(fold.parentElement as HTMLDetailsElement).open) fold.click(); else if (e.getAttribute('aria-expanded') === 'false') e.click(); e.scrollIntoView({ block: 'start', behavior: 'smooth' }); return true; } return false;
}
const goTo = (cat: string) => { if (cat === 'ADMIN') { window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab: cat } })); return true; } let ok = false; window.dispatchEvent(new CustomEvent('ppfx-open-tab', { detail: { tab: cat, result: (x: boolean) => { ok = x; } } })); return ok; };
/** Opens a category, and the tab inside it. Members without a subscription and everybody else who may not get the reason instead. */
export async function openPlace(o: Opening, user: Person): Promise<{ ok: boolean; text: string }> {
  const a = access(o, user); const what = o.about ? ` ${o.about.replace(/(?<![.!?])$/, '.')}` : ''; if (!a.open) return { ok: false, text: `**${o.label}**.${what} ${a.text}` };
  const auto = o.key?.startsWith('AUTO/') ? o.key.slice(5) : ''; const tool = auto ? 'auto' : o.cat !== 'ADMIN' && o.key?.includes('/') && BRIEFS[o.key] ? o.key.split('/')[1] : ''; if (tool) try { sessionStorage.setItem(`ppfx:tool:${o.cat}`, tool); if (auto) sessionStorage.setItem('ppfx:tool:AUTO', auto); } catch { /* storage blocked */ }
  if (!goTo(o.cat)) return { ok: false, text: `${catName(o.cat)} could not be opened on this account.` }; if (tool) { window.dispatchEvent(new CustomEvent(TOOL_EVENT, { detail: { category: o.cat, tool } })); if (auto) window.dispatchEvent(new CustomEvent(TOOL_EVENT, { detail: { category: 'AUTO', tool: auto } })); return { ok: true, text: `Opened ${o.label}.${what}` }; }
  for (const [i, step] of o.path.entries()) if (!(await pressTab(step))) return { ok: true, text: `I opened ${[catName(o.cat), ...o.path.slice(0, i)].join(' › ')}. Choose “${step}” there.${what}` };
  if (o.spot && !(await reveal(o.spot))) return { ok: true, text: `I opened ${where(o)}. Look for “${o.spot}” there.` }; return { ok: true, text: `Opened ${o.label}.${what}` };
}
/** For a typed request: what will happen, or null when nothing in the terminal has this name. */
export async function planOpening(name: string, user: Person): Promise<(() => Promise<string>) | null> { const no = privateLine(`open ${name}`, user); if (no) return async () => no; const o = findOpening(await knowledge(user), name); return o ? async () => (await openPlace(o, user)).text : null; }
/** For the model: a category, and a part of it by name. */
export async function openInside(cat: string, section: string, user: Person): Promise<{ ok: boolean; text: string }> {
  const lib = await knowledge(user); const whole: Opening = { cat, path: [], owner: ADMIN_CATS.has(cat), label: catName(cat), about: briefFor(cat)?.what[0] ?? '' }; if (!section) return openPlace(whole, user);
  const no = privateLine(`open ${section}`, user); if (no) return { ok: false, text: no }; const o = findOpening({ ...lib, docs: lib.docs.filter((d) => d.cat === cat) }, section) ?? findOpening(lib, section); if (o) return openPlace(o, user); const r = await openPlace(whole, user); return r.ok ? { ok: true, text: `Opened ${whole.label}. Nothing with the name “${section}” was found inside it.` } : r;
}

/** The table of contents, for the instructions of a conversation. */
export function outline(user: Person): string { const o = isOwner(user); return NAV_GROUPS.map((g) => `${g.name}: ${NAV_CATEGORIES.filter((c) => c.group === g.id && (o || !c.owner)).map((c) => { const t = [...Object.keys(BRIEFS).filter((k) => k.startsWith(`${c.id}/`))].map((k) => BRIEFS[k].name[0]); return `${c.name}${t.length ? ` [${t.join(', ')}]` : ''}`; }).join('; ')}`).join('\n'); }
export type { Library, Part };
