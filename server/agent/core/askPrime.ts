import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { readTask, compute, checkClaim, type Task, type MathResult } from './mathEngine.js';

/**
 * ASK PRIME — one box for everything. Works out what the person wants and which engine delivers it:
 *   create (any other thing that is a file: photo, comic, GIF, QR code, sound, voice-over …) · build (app/website/game/tool) · model (3D) · video · image · music · document (PDF/Word/PowerPoint/Excel) ·
 *   computer (their own paired computer) · trading (Pine/MQL5 — handled by the existing Agent chat) · answer.
 * For answers it also proposes one concrete thing to BUILD from the answer (the "5% question → 95% delivered" rule).
 * Rules understand English, Roman Urdu/Hindi and Urdu script; a model is consulted only when the rules are unsure.
 */
export type Intent = 'create' | 'work' | 'math' | 'build' | 'model' | 'video' | 'image' | 'music' | 'document' | 'computer' | 'trading' | 'answer';
export interface Route { intent: Intent; vocals?: boolean; format?: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'md'; confidence: number; reason: string; suggestion?: string; engine: 'rules' | string }

const MAKE = /\b(make|create|build|design|generate|develop|code|write|draw|compose|produce|banao|bana\s*do|bnao|bana\s*dein|tayyar\s*karo|likho)\b|بناؤ|بنا دو|بنائیں|تیار کرو|لکھو/i;
const R: Array<[Intent, RegExp, string]> = [
  ['computer', /\b(my (computer|laptop|pc|desktop|files?|folders?|downloads|documents)|on my (computer|laptop|pc)|in my (folder|downloads|documents|drive)|this folder|that folder|screenshot of my screen|open (the )?(file|folder))\b|\b(delete|rename|move|copy|organi[sz]e)\b.*\b(files?|folders?)\b/i, 'acts on your own computer'],
  ['trading', /\b(pine ?script|pinescript|mql5|mql4|expert advisor|\bea\b|tradingview indicator|mt5 (bot|indicator|ea)|metatrader)\b/i, 'trading code: Pine Script / MQL5'],
  ['model', /\b(3d|three[- ]?d|stl|glb|obj file|3d print|3d model|mesh)\b/i, 'a 3D object'],
  ['video', /\b(video|reel|short|shorts|explainer|animation|animated|clip|vlog|ویڈیو)\b/i, 'a video'],
  ['music', /\b(music|song|beat|track|melody|soundtrack|jingle|instrumental|lofi|lo-fi|bgm|background music|tune|gana|gaana|dhun)\b|گانا|موسیقی|دھن/i, 'music'],
  ['image', /\b(image|picture|thumbnail|logo|poster|banner|flyer|graphic|icon|illustration|wallpaper|cover (?:image|photo|art|picture)|album cover|book cover|instagram post|social post|story post|tasveer|tasweer)\b|تصویر|لوگو/i, 'an image'],
  ['document', /\b(pdf|word document|docx|\.docx|powerpoint|pptx|slides|slide deck|presentation|excel|xlsx|spreadsheet|report|essay|letter|resume|cv|proposal|article|ebook|e-book|notes document)\b/i, 'a document'],
  ['build', /\b(app|application|website|web ?site|landing page|web page|game|calculator|tracker|dashboard|tool|todo|to-do|quiz|timer|converter|planner|portfolio|form|widget|chatbot ui|crm|inventory)\b|ایپ|ویب سائٹ|گیم/i, 'software you can use'],
];
/** Things that are made as finished files by the Prime Creator. */
const CREATE = /\b(gifs?|qr(?: ?codes?)?|barcode|comics?|comic strip|manga|memes?|stickers?|mind ?maps?|concept maps?|flow ?charts?|org(?:ani[sz]ation(?:al)?)? charts?|family tree|diagrams?|infographics?|floor ?plans?|house plan|room layout|certificates?|diplomas?|invitations?|(?:business|visiting|greeting|birthday|eid|wedding|name|id|playing|thank[- ]you) ?cards?|brochures?|leaflets?|restaurant menu|menu card|colou?ring (?:page|book)s?|crosswords?|word ?search|sudoku|maze|puzzle (?:page|sheet)|worksheets? (?:page|pdf)|bookmarks?|labels?|badges?|patterns?|textures?|sprite ?sheets?|pixel art|collages?|story ?boards?|t-?shirts?|packaging|sound effects?|sfx|ringtones?|sounds? of|(?:thunder|rain|ocean|wind|engine|explosion|laser|door|footsteps?|siren|bell|birds?) sounds?|voice[- ]?overs?|narrations?|audio ?books?|podcasts?|text[- ]to[- ]speech|read (?:this|it) (?:aloud|out)|midi(?: file)?|ics|calendar files?|wall calendar|printable calendar|vcf|contact card|epub|srt|subtitle files?|dxf|g-?code|kml|gpx|geojson|csv(?: file)?|svg(?: file)?|laser cut\w*|photo(?:graph|s|realistic)?|realistic (?:image|picture|scene|portrait)|paintings?|watercolou?r|oil paint\w*|digital art|concept art|art ?work|anime)\b|کارڈ|دعوت نامہ|تصویری کہانی/i;
/** An app or a game stays software, even when it is a "3D racing game" or an "animated website". Not when only something for it is wanted ("a logo for my app", "app icon"). */
const SOFTWARE = /^(?:(?!\b(?:for|about|of|with|from|on)\b).){0,70}?\b(games?|web ?sites?|landing pages?|web ?apps?|apps?|application|dashboards?|calculators?|simulators?)\b(?!\s*(?:icons?|logos?|posters?|thumbnails?|banners?|videos?|music|trailers?|covers?|screenshots?|presentation|pdf|mock-?ups?|ads?|soundtrack|store|ideas?|names?|characters?|assets?))/i;
const FORMAT: Array<[Route['format'], RegExp]> = [['pptx', /\b(powerpoint|pptx|slides|slide deck|presentation)\b/i], ['xlsx', /\b(excel|xlsx|spreadsheet)\b/i], ['docx', /\b(word|docx)\b/i], ['pdf', /\bpdf\b/i]];
/** Finished work in words, numbers or code, as against a quick answer. Roman Urdu included. */
const WORK = /\b(write|draft|rewrite|improve|likho|likh\s*do|likh\s*dein)\b|\b(make|create|prepare|give|bana\s*do|banao|bana\s*dein)\b.{0,40}\b(plan|script|course|lesson|curriculum|quiz|worksheet|strategy|calendar|schedule|budget|cv|resume|letter|speech|story|caption|captions|code|program|function|translation|summary|outline|checklist)\b|\b(translate|tarjuma|proofread)\b|\b(review|check|debug|fix)\b.{0,20}\b(code|contract|text|essay|cv|plan)\b|\b(business|marketing|study|trading|content|growth|workout|project|launch) plan\b|\b(in depth|in detail|step by step guide|complete guide|tafseel se)\b|لکھو|لکھ دیں|ترجمہ/i;
/** The file type a request names, when it names one. */
export const formatIn = (t: string): Route['format'] => FORMAT.find(([, re]) => re.test(t))?.[0];
const QUESTION = /^(what|why|how|when|where|who|which|is|are|can|could|should|does|do|explain|tell me|define|compare|kya|kyun|kaise|kab|kahan|kaun)\b|\?\s*$|کیا|کیوں|کیسے/i;
const TOOLISH = /\b(calculat|convert|estimate|lot size|position size|risk|pips?|profit|loss|compound|interest|budget|plan|schedule|track|compare|checklist|journal|timer|score|ratio|percentage|mortgage|loan|bmi|calorie|unit)\w*/i;

export function suggestBuild(text: string): string | undefined {
  const m = text.match(TOOLISH); if (!m) return undefined; const topic = text.replace(/[?؟]+\s*$/, '').replace(QUESTION, '').trim().slice(0, 120);
  const word = m[0].toLowerCase(); const kind = /calculat|lot size|position size|risk|pip|profit|loss|compound|interest|mortgage|loan|bmi|calorie|percentage|ratio|unit|convert/.test(word) ? 'calculator' : /journal|track/.test(word) ? 'tracker' : /plan|schedule|budget/.test(word) ? 'planner' : /checklist/.test(word) ? 'checklist app' : /compare/.test(word) ? 'comparison tool' : 'tool';
  return `An interactive ${kind} for: ${topic}`;
}

export function routeByRules(text: string): Route {
  const t = text.trim(); try { if (readTask(t)) return { intent: 'math', confidence: 0.95, reason: 'maths that can be computed exactly or numerically', engine: 'rules' }; } catch { /* not maths */ }
  if (/\b(solve|derivative|differentiate|integral|integrate|equation|simplify|factori[sz]e|limit of)\b/i.test(t)) return { intent: 'math', confidence: 0.85, reason: 'a maths problem', engine: 'rules' }; const making = MAKE.test(t); const hits = R.filter(([, re]) => re.test(t));
  if (hits[0]?.[0] === 'computer') return { intent: 'computer', confidence: 0.9, reason: hits[0][2], engine: 'rules' };
  if (hits[0]?.[0] === 'trading') return { intent: 'trading', confidence: 0.9, reason: hits[0][2], engine: 'rules' };
  const asks = /^(what|why|how|when|where|who|which|is|are|does|do|explain|tell me|define|compare|kya|kyun|kaise|kab|kahan|kaun)\b|^(کیا|کیوں|کیسے)/i.test(t); const forText = /\b(write|draft|likho|likh\s*do|translate)\b|لکھو/i.test(t) && /\b(script|text|captions?|dialogues?|story|lyrics|words)\b/i.test(t);
  if (!asks && making && SOFTWARE.test(t)) return { intent: 'build', confidence: 0.9, reason: 'software you can use', engine: 'rules' };
  if (!asks && !forText && CREATE.test(t) && !/\b(powerpoint|pptx|excel|xlsx|word document|docx)\b/i.test(t)) return { intent: 'create', confidence: making || t.length < 160 ? 0.92 : 0.7, reason: 'made as a finished file', engine: 'rules' };
  const startsAsQuestion = /^(what|why|how|when|where|who|which|is|are|can|could|should|does|do|explain|tell me|define|compare|kya|kyun|kaise|kab|kahan|kaun)\b|^(کیا|کیوں|کیسے)/i.test(t);
  // "write a short about gold" wants the words, "make a short about gold" wants the film
  if (['video', 'image'].includes(hits[0]?.[0]) && /\b(write|draft|likho|likh\s*do|translate|script|captions?|storyboard)\b|لکھو/i.test(t) && !/\b(?:make|create|generate|produce|banao)\b.{0,30}\b(?:video|reel|short|image|picture|thumbnail)\b/i.test(t)) return { intent: 'work', confidence: 0.9, reason: 'the text for it, written by an expert', engine: 'rules' };
  if (hits.length && (making || !startsAsQuestion)) {
    const [intent, , reason] = hits[0]; const fmt = intent === 'document' ? (FORMAT.find(([, re]) => re.test(t))?.[0] || 'pdf') : undefined;
    const vocals = intent === 'music' && /\b(sing|sings|sung|singing|vocals?|lyrics|gana|gaana|gaao|gao)\b|گانا|گاؤ|گائیں/i.test(t) ? true : undefined;
    return { intent, vocals, format: fmt, confidence: making ? 0.9 : 0.65, reason, engine: 'rules' };
  }
  if (WORK.test(t)) return { intent: 'work', confidence: 0.88, reason: 'work that an expert writes and others review', engine: 'rules' };
  if (making && !startsAsQuestion) return { intent: 'create', confidence: 0.55, reason: 'asked to make something; it is made as a finished file', engine: 'rules' };
  return { intent: 'answer', confidence: QUESTION.test(t) ? 0.85 : 0.6, reason: 'a question to answer', suggestion: suggestBuild(t), engine: 'rules' };
}

const SCHEMA: Schema = { type: 'object', required: ['intent', 'reason'], properties: { intent: { type: 'string', enum: ['create', 'work', 'math', 'build', 'model', 'video', 'image', 'music', 'document', 'computer', 'trading', 'answer'] }, format: { type: 'string', enum: ['pdf', 'docx', 'pptx', 'xlsx', 'md'] }, reason: { type: 'string', maxLength: 200 }, suggestion: { type: 'string', maxLength: 200 } } };
export async function routeRequest(text: string, router?: ModelRouter | null): Promise<Route> {
  const base = routeByRules(text); if (base.confidence >= 0.8 || !router || !router.candidates({ prompt: text }).length) return base;
  try {
    const r = await router.route({ difficulty: 'easy', schema: SCHEMA, prompt: text, system: 'Decide which engine should handle this request. intent: work (a text, plan, script, lesson, translation, analysis or code that should be worked out carefully by an expert), math (calculation, equation, derivative, integral), build (app, website, game, interactive tool), create (anything else that is a finished file: photo, painting, comic, card, certificate, diagram, QR code, GIF, sound effect, spoken audio, calendar file, map, print or cutting file), model (3D object), video, image (logo, thumbnail, poster, graphic), music (instrumental), document (pdf/docx/pptx/xlsx/md report, letter, essay, slides), computer (act on the user\'s own computer files/apps), trading (Pine Script or MQL5 code), answer (a question). For answer, also give "suggestion": one concrete interactive tool that would put the answer to work (or omit if none fits). Output JSON {"intent","format","reason","suggestion"}.' });
    const j = r.json as any; return { intent: j.intent, format: j.intent === 'document' ? (j.format || 'pdf') : undefined, confidence: 0.8, reason: String(j.reason || base.reason), suggestion: j.intent === 'answer' ? (j.suggestion || base.suggestion) : undefined, engine: r.model };
  } catch { return base; }
}

const DOC_SYSTEM = 'Write the requested document in Markdown: a "# Title", short sections with "## " headings, bullet lists and tables where they help, precise facts, no filler, no invented statistics or quotes. Write in the language of the request. For a presentation, each "## " section becomes a slide, so keep each one short.';
/** Writes the content of a requested document. Without a model, the person's own words are laid out honestly as the document. */
export async function writeDocument(text: string, router?: ModelRouter | null, pro?: () => Promise<{ title: string; text: string; models: string[] }>): Promise<{ title: string; markdown: string; engine: string }> {
  if (pro) try { const r = await pro(); return { title: r.title.slice(0, 80), markdown: r.text, engine: r.models[0] ?? 'Prime Pro' }; } catch { /* one model on its own */ }
  if (router && router.candidates({ prompt: text }).length) { try { const r = await router.route({ prompt: text, system: DOC_SYSTEM, difficulty: 'hard', needs: ['long'], maxMs: 170_000 }); const md = r.text.replace(/^```(?:markdown|md)?\s*|\s*```\s*$/g, '').trim(); const title = (md.match(/^#\s+(.+)$/m)?.[1] || text).slice(0, 80); return { title, markdown: md, engine: r.model }; } catch { /* fall through */ } }
  const title = text.replace(/^(please\s+)?(make|create|write|generate)\s+(me\s+)?(an?\s+)?/i, '').replace(/\b(pdf|word|docx|powerpoint|pptx|excel|xlsx|document|report)\b/gi, '').trim().slice(0, 80) || 'Document';
  return { title, markdown: `# ${title.charAt(0).toUpperCase()}${title.slice(1)}\n\n## Request\n\n${text}\n\n## Note\n\nNo AI model answered, so this document contains your request as written. Add a free AI key on the server for full documents.\n`, engine: 'no model: your own text' };
}

const MATH_SCHEMA: Schema = { type: 'object', required: ['kind', 'answer'], properties: { kind: { type: 'string', enum: ['evaluate', 'derivative', 'integral', 'solve', 'none'] }, expr: { type: 'string' }, equation: { type: 'string' }, variable: { type: 'string' }, from: { type: 'number' }, to: { type: 'number' }, answer: { type: 'string' }, explanation: { type: 'string' } } };
export interface MathAnswer { source: 'computed' | 'model-checked' | 'model-unchecked'; result?: MathResult; modelAnswer?: string; explanation?: string; engine: string }
/** Maths: computed directly when the question can be read; otherwise the model answers in a checkable form and the answer is verified (and corrected) by computation. */
export async function solveMath(text: string, router?: ModelRouter | null): Promise<MathAnswer> {
  const t = readTask(text); if (t) return { source: 'computed', result: compute(t), engine: 'Prime maths engine' };
  if (!router || !router.candidates({ prompt: text }).length) throw new Error('Write it in a form the maths engine can read, e.g. "solve x^2 - 5x + 6 = 0", "derivative of x^2*sin(x)", "integrate x^2 from 0 to 3", "15% of 2650". Adding a free AI key lets Prime read any wording.');
  const r = await router.route({ prompt: text, schema: MATH_SCHEMA, difficulty: 'hard', system: 'Solve the maths question. Also restate it as ONE checkable task: kind "evaluate" (expr with numbers only), "derivative" (expr, variable), "integral" (definite: expr, variable, from, to), "solve" (equation with one "=", variable), or "none" if it is none of these. Use plain syntax: * / ^ sqrt() sin() ln() exp() pi. "answer" is your final answer only (a number, an expression, or "x = a, x = b"). "explanation" shows the working briefly. Output JSON.' });
  const j = r.json as any; let task: Task | null = null;
  if (j.kind === 'evaluate' && j.expr) task = { kind: 'evaluate', expr: j.expr }; else if (j.kind === 'derivative' && j.expr) task = { kind: 'derivative', expr: j.expr, variable: j.variable }; else if (j.kind === 'integral' && j.expr && Number.isFinite(j.from) && Number.isFinite(j.to)) task = { kind: 'integral', expr: j.expr, variable: j.variable, from: j.from, to: j.to }; else if (j.kind === 'solve' && j.equation) task = { kind: 'solve', equation: j.equation, variable: j.variable };
  if (!task) return { source: 'model-unchecked', modelAnswer: String(j.answer || ''), explanation: String(j.explanation || ''), engine: r.model };
  try { return { source: 'model-checked', result: checkClaim(task, String(j.answer || '')), modelAnswer: String(j.answer || ''), explanation: String(j.explanation || ''), engine: r.model }; } catch { return { source: 'model-unchecked', modelAnswer: String(j.answer || ''), explanation: String(j.explanation || ''), engine: r.model }; }
}
