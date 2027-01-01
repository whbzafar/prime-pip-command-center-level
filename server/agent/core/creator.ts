import vm from 'node:vm';
import type { ModelTeam } from './modelTeam.js';
import type { Schema } from './schema.js';

/**
 * PRIME CREATOR — makes the thing itself, whatever it is. For every wish the best free model writes a small program; the program runs in a closed
 * frame of the person's own browser (src/utils/maker) and produces real files there: pictures, print pages, GIFs, films with sound, sounds, voice,
 * 3D objects, calendars, data, archives. The small server only asks the models, so making something never slows it down.
 *
 *   write (model) → run and measure (browser) → repair with the exact findings → look at the picture (a model with eyes) → improve → keep the files
 */
export interface Recipe { title: string; summary: string; code: string; model: string; maker?: string }
export interface LookReport { score: number; fits: boolean; problems: string[]; model: string }

/** What a program can use. Written for the models; the tools are in src/utils/maker/kit.js. */
export const TOOLS = `You write one JavaScript program that MAKES what the person asked for. It runs once in a closed browser frame as the body of an async function, so use await freely. No imports, no network, no DOM page, no user interaction. The result is always finished FILES that the program saves.

TOOLS (object P)
P.canvas(w,h) → canvas; draw with c.getContext('2d'). Good sizes: poster 1240x1754, thumbnail 1280x720, post 1080x1080, story 1080x1920, business card 1050x600.
await P.font('Bebas Neue',400) loads any Google Font before you use it (Urdu: 'Noto Nastaliq Urdu').
P.text(ctx,text,{x,y,w,h,size,min,font,weight,color,align,valign,line,spacing,stroke,strokeWidth}) writes text INTO A BOX: wraps, shrinks to fit, right-to-left for Urdu/Arabic; returns {height,size,lines,bottom}. Use it for ALL text instead of ctx.fillText, and stack boxes with the returned bottom so nothing overlaps.
const boxes=P.grid(x,y,w,h,{rows:[1,2,1],heights:[1,1.3,1],gap}) → [{x,y,w,h},…]: exact boxes, here 1, 2 and 1 per row (or {cols:3,rows:4}). Use it for panels, cards, tables, worksheets and calendars, and place everything from the box it belongs to.
P.bubble(ctx,text,{x,y,w,tail:[tx,ty],font,size,side}) → {bottom}: a speech bubble as large as its text; w is the greatest width, tail the speaker's mouth.
P.panel(ctx,box,img,{bubbles:[{text,side:'left'|'right'}],caption,font,size}) draws a complete comic panel into a box: picture, 1 or 2 speech bubbles in their own space (beside the picture in a wide box, above it in a square or tall one), caption strip and frame. Always use it for comics.
P.round(ctx,x,y,w,h,r) starts a rounded box path; then ctx.fill() or ctx.stroke().
const img=await P.picture('detailed English description of a scene, style, light, camera; no words in it',{w,h}) → a photo-quality picture or painting. Slow, one at a time: use 1, at most 4. P.cover(ctx,img,x,y,w,h,{fx,fy,zoom,radius}) draws it filling a box.
const q=await P.qr(text); P.drawQr(ctx,q,x,y,width,{dark,light,radius}) at least 300 wide, dark on light.
P.tree(ctx,{text,children:[...]},{mode:'mind'|'down',x,y,w,h,font,colors}) draws a mind map, organisation chart or family tree.
await P.svg('logo.svg',code,w,h) checks, draws and saves a vector file and returns a canvas. P.svgToCanvas(code,w,h).
await P.save('name.ext',canvas|string|bytes). Text kinds: svg html csv json ics vcf srt md txt dxf kml gpx xml geojson sql py js css gcode scad.
await P.pdf('name.pdf',[canvas,...],{size:'a4'|[mm,mm]}) one page per canvas (A4 = 1240x1754 or 1754x1240). await P.zip('name.zip'|'book.epub',{'path/file':data}).
await P.gif('name.gif',{w,h,seconds,fps,draw(ctx,t,i,p){…}}) and await P.video('name.mp4',{w,h,seconds,fps:30,audio:sound,draw(ctx,t,i,p){…}}): draw paints the WHOLE frame for time t in seconds (p runs 0..1); prepare fonts, pictures and sound before. GIF up to 640 px and 6 s, video up to 90 s.
SOUND: const s=await P.audio(seconds,ac=>{…build Web Audio nodes ending in ac.destination…}); P.hiss(ac,'white'|'pink'|'brown',seconds) noise source (rain, wind, thunder, engines); P.env(param,[[t,v],…],startAt); const rev=P.reverb(ac,seconds,decay); src.connect(rev); rev.connect(ac.destination). const v=await P.speak(text,{lang:'en-US'|'ur-PK'|'hi-IN'|…,voice:'female'|'male'}) → natural speech with v.duration; await P.mix([{sound,at,gain,loop}],seconds); await P.wav('x.wav',sound); await P.voice('x.mp3',text,{lang,voice}) saves speech as MP3; await P.midi('x.mid',{bpm,tracks:[{program,drums,notes:[{note,beat,length,velocity}]}]}).
3D: const T=await P.three(); build a T.Group of meshes in millimetres, y up; await P.glb('x.glb',obj); await P.stl('x.stl',obj); const pic=await P.studio(obj,{w,h,background,angle,lift}) → canvas: photographs the object in good light, whole and centred. For a film of it turning: const st=await P.stage(obj,{w,h,background}); then draw(ctx,t,i,p){st.draw(ctx,p*6.283,0.3)}. await P.shot(scene,camera,w,h) → canvas for a whole scene with your own lights and background.
P.random(seed)() repeatable random; P.noise(x,y,z) smooth noise -1..1; P.check(name,ok,detail) your own test of the content; P.note(text) progress.

HOW GOOD WORK LOOKS
- Decide first what an outstanding professional would deliver, then make exactly that: complete, original, detailed, with real content in the person's language. No placeholders, no lorem ipsum. Never invent phone numbers, addresses, prices, statistics, quotes, dates, reference numbers, approvals, stamps or signatures: leave such a line out or write a clearly marked blank.
- Choose a clear idea, 2 or 3 matching colours plus neutrals, one display font and one text font, strong size contrast, generous margins (at least 6% of the width), everything on a grid. Dark text on light or light text on dark; over a picture put a gradient or panel behind the words.
- People, animals, food, rooms, vehicles, landscapes and moods come from P.picture; never build them out of circles and rectangles. Comics and stories: one P.picture per panel (up to 4), each prompt repeating the same art style and the same description of every character word for word, so they look alike; ask for medium shots with the whole head visible and centred, 1152x768 for a wide box and 1024x1024 for a square one, each prompt one single scene in the same art style, such as 'detailed ink and colour illustration' (never the words comic, panel, page or collage, or the picture comes back as a whole page of little pictures); draw every panel with P.panel. Good pages: 3 panels rows [1,2], 4 panels [2,2] or [1,2,1], 6 panels [2,2,2]; the boxes fill the page. Posters, covers, thumbnails, invitations and films nearly always gain from one strong P.picture. Diagrams, charts, patterns, floor plans, ornaments and logos are drawn, with care: gradients, shadows, fine lines, exact alignment.
- Urdu, Arabic and Persian run from the right: a label stands at the right and its line, value or picture to the left of it; columns and steps start at the right.
- Fill the page: no large empty areas, the main thing is big. Text on a 1240x1754 page is at least 26 px, on a 1280x720 thumbnail at least 40 px.
- Make only what was asked: a sound is one sound file and no film, a picture is one picture.
- Films: several different scenes, each with its own picture or drawing and with movement in every second, soft transitions, words at least 6% of the height, something to read or see at every moment, and sound (music from P.audio, a P.speak narration; make each scene as long as its voice clip).
- Sounds are layered and natural, with reverb and slow changes, never a bare beep.
- 3D objects have real proportions, many parts, bevels or curves, T.MeshStandardMaterial or MeshPhysicalMaterial with fitting roughness and metalness; save a P.studio picture of every object, without words on it. For printing: closed solids, flat base, walls of at least 1.6 mm.
- Do not draw known brands, logos, cartoon or film characters, and do not make a real person look as if they did or said something; make something original.
- Save the main file first, with a clear file name. Give a second format only when it is useful (PNG and PDF for print, SVG and PNG for a logo).`;

export const FORMAT = `ANSWER EXACTLY LIKE THIS, nothing before or after:
TITLE: a short name
SUMMARY: one sentence about what was made
\`\`\`js
the complete program
\`\`\``;

/** For corrections of a long program: only what changes. That takes seconds instead of minutes. */
export const CHANGES = `ANSWER ONLY WITH THE CHANGES, one or more blocks exactly like this, nothing else:
<<<<<<< OLD
lines copied exactly from the present program, enough of them to be found only once
=======
the lines that replace them
>>>>>>> NEW`;
/** Puts the changes into the program. Differences in spaces at the ends of lines are forgiven, anything unclear is refused. */
export function applyChanges(code: string, text: string): string {
  const blocks = [...String(text || '').replace(/\r/g, '').matchAll(/^<{5,}[^\n]*\n([\s\S]*?)\n?^={5,}[^\n]*\n([\s\S]*?)\n?^>{5,}[^\n]*$/gm)].map((m) => [m[1], m[2]]); if (!blocks.length) throw new Error('no changes were given'); let lines = code.split('\n');
  for (const [old, now] of blocks) {
    const want = old.split('\n').map((l) => l.trim()); while (want.length && !want[0]) want.shift(); while (want.length && !want[want.length - 1]) want.pop(); if (!want.length) throw new Error('a change does not say where it belongs'); const at: number[] = []; for (let i = 0; i + want.length <= lines.length; i++) if (want.every((l, k) => lines[i + k].trim() === l)) at.push(i);
    if (at.length !== 1) throw new Error(at.length ? `"${want[0].slice(0, 60)}" stands in the program ${at.length} times` : `"${want[0].slice(0, 60)}" does not stand in the program`); lines = [...lines.slice(0, at[0]), ...now.split('\n'), ...lines.slice(at[0] + want.length)];
  }
  const next = lines.join('\n'); if (next === code) throw new Error('nothing was changed'); return next;
}

export function readRecipe(text: string): Omit<Recipe, 'model'> {
  const t = String(text || '').replace(/\r/g, ''); const m = /```(?:js|javascript|JS|JavaScript)?[ \t]*\n([\s\S]*?)(?:\n```|$)/.exec(t); if (!m || m[1].trim().length < 20) throw new Error('the answer has no program');
  let code = m[1].trim(); code = code.replace(/^\s*(?:import\s[^\n]*|export\s+default\s+)/gm, ''); const wrap = /^\s*\(?\s*async\s*(?:function\s*\w*\s*\(\s*P?\s*\)|\(\s*P?\s*\)\s*=>)\s*\{([\s\S]*)\}\s*\)?\s*(?:\(\s*P?\s*\))?\s*;?\s*$/.exec(code); if (wrap) code = wrap[1].trim();
  try { new vm.Script(`(async function(P){"use strict";\n${code}\n})`); } catch (e: any) { throw new Error(`the program has a mistake: ${String(e?.message || e).slice(0, 160)}`); }
  if (!/\bP\.(?:save|pdf|zip|gif|video|wav|voice|midi|svg|glb|stl)\s*\(/.test(code)) throw new Error('the program saves no file');
  const line = (k: string, n: number) => (new RegExp(`^\\W*${k}\\W*:\\s*(.+)$`, 'im').exec(t.slice(0, m.index))?.[1] ?? '').replace(/[*_`#]+/g, '').trim().slice(0, n); return { title: line('TITLE', 90) || 'Creation', summary: line('SUMMARY', 300), code };
}

interface Tools { team: Pick<ModelTeam, 'ask'>; say?: (name: string, detail: string) => void; signal?: AbortSignal }
export interface Order { request: string; /** The program to repair or to change. */ base?: Recipe; /** What was measured or seen. */ findings?: string[]; /** What the person wants different. */ wish?: string }

/** What to hand over for the common kinds of wishes. Small models forget it when it only stands in the long guide. */
export function handOver(request: string): string {
  const t = request.toLowerCase(), film = /\b(?:video|film|movie|reel|short|clip|animated|animation|intro)\b/.test(t);
  if (/\b(?:comics?|manga)\b/.test(t)) return 'Hand over one page as PNG and PDF: boxes from P.grid, one P.picture for each, every panel drawn with P.panel.';
  if (/\bgif\b/.test(t)) return 'Hand over one GIF.'; if (film) return 'Hand over one MP4 film with sound (P.audio, and P.speak when words are spoken).';
  if (/\b(?:voice|narration|speech(?! bubble)|podcast|audio ?book|dialogue|read (?:this|it))\b/.test(t)) return 'Hand over one sound file with the spoken words (P.voice for one voice, P.speak with P.mix and P.wav for several voices or music). No film and no picture.'; if (/\b(?:sounds?|sfx|ringtone|thunder\w*|noise|ambience|bell|jingle)\b/.test(t)) return 'Hand over one sound file made with P.audio and P.wav. No film and no picture.';
  if (/\b(?:3d|stl|glb|3d[- ]print\w*)\b/.test(t)) return 'Hand over the object as GLB and STL, and one P.studio picture.'; 
  if (/\bthumbnail\b/.test(t)) return 'Hand over one PNG of 1280x720: one strong P.picture as background, at most 6 very large words, nothing else.'; if (/\blogo\b/.test(t)) return 'Hand over an SVG and a PNG of 1024x1024 with an original mark.'; return '';
}

export async function writeRecipe(o: Order, t: Tools): Promise<Recipe> {
  const say = t.say ?? (() => undefined); let bad = ''; let writer: string[] = [];
  const stay = o.base && /P\.(?:picture|speak|voice)\s*\(/.test(o.base.code) ? ' Pictures and voices that exist already come back at once when their text stays exactly the same, and a new picture takes a minute: change such a text only when the picture or the voice itself is wrong.' : '';
  const job = o.base && !o.wish ? 'improve' : 'code'; const parts = o.base ? [`THE PERSON ASKED FOR\n${o.request}`, `THE PRESENT PROGRAM\n\`\`\`js\n${o.base.code}\n\`\`\``, o.wish ? `CHANGE IT LIKE THIS, and keep everything else as it is\n${o.wish}` : `IT WAS RUN AND CHECKED. THIS MUST BE CORRECTED\n${(o.findings ?? []).map((f) => `- ${f}`).join('\n')}\nCorrect the causes, keep what is good, and hand over the complete corrected program.${stay}`] : [`MAKE THIS\n${o.request}`, ...(handOver(o.request) ? [handOver(o.request)] : [])];
  // A long program is corrected in place first. When that does not work out, the complete program is asked for.
  if (o.base && o.base.code.split('\n').length > 60) try {
    const r = await t.team.ask(job, { system: TOOLS, temperature: 0.2, prompt: `${[parts[0], parts[1], o.wish ? parts[2] : `IT WAS RUN AND CHECKED. THIS MUST BE CORRECTED\n${(o.findings ?? []).map((f) => `- ${f}`).join('\n')}\nCorrect the causes and keep what is good.${stay}`].join('\n\n')}\n\n${CHANGES}` }, { signal: t.signal });
    const code = applyChanges(o.base.code, r.text); readRecipe(`\`\`\`js\n${code}\n\`\`\``); const n = [...r.text.matchAll(/^={5,}/gm)].length; say(o.wish ? 'Changed the program' : 'Corrected the program', `${n} place${n === 1 ? '' : 's'}`); return { ...o.base, code, model: r.model, maker: r.maker };
  } catch (e: any) { if (t.signal?.aborted) throw e; say('Writing it anew', String(e?.message || e).slice(0, 120)); }
  for (let n = 0; n < 3; n++) {
    const r = await t.team.ask(job, { system: TOOLS, temperature: o.base && !o.wish ? 0.25 : 0.6, prompt: `${parts.join('\n\n')}${bad ? `\n\nYour last answer could not be used: ${bad}. Write it again, complete.` : ''}\n\n${FORMAT}` }, { signal: t.signal, ...(writer.length ? { not: writer } : {}) });
    try { const x = readRecipe(r.text); say(o.wish ? 'Changed the program' : o.base ? 'Corrected the program' : 'Wrote the program', `${x.code.split('\n').length} lines`); return { ...x, title: o.base && x.title === 'Creation' ? o.base.title : x.title, summary: x.summary || o.base?.summary || '', model: r.model, maker: r.maker }; } catch (e: any) { bad = String(e?.message || e); say('Not usable yet', bad); if (n) writer = [...writer, r.model]; }
  }
  throw new Error(`No model wrote a working program for this (${bad}). Say it in other words, or try again in a minute.`);
}

const LOOK: Schema = { type: 'object', required: ['score', 'fits', 'problems'], properties: { score: { type: 'number', min: 0, max: 10 }, fits: { type: 'boolean' }, problems: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 260 } } } };
/** A model with eyes looks at the finished picture like the client who ordered it. */
export async function lookAt(request: string, summary: string, jpeg: string, t: Tools & { writer?: Recipe; /** The picture shows four moments of a film or an animation. */ moments?: boolean }): Promise<LookReport> {
  const r = await t.team.ask('review', { needs: ['vision'], images: [jpeg], schema: LOOK, temperature: 0.1, prompt: `A client asked for this:\n${request.slice(0, 1500)}\n\n${t.moments ? 'What was made MOVES: it is one finished animation or film file. For you, four moments of it were put next to each other, in time order. That grid is not part of the work, so never mention it, and never ask for a single frame. Judge the moments themselves and whether the movement between them makes sense.' : 'The picture shows what was made (a document as its first page).'} ${summary ? `The maker says: ${summary}` : ''}\nJudge it strictly like an art director. score: 0 useless, 5 usable but plain or flawed, 7 good, 9 outstanding. fits: does it really show what was asked for? problems: only what you can SEE and what a program can correct, each with the place and what to do instead: wrong or missing content, empty areas, words cut off, covered or hard to read, weak contrast, bad spacing, crooked or broken shapes, dull composition. Give no problems when there are none.` }, { avoid: t.writer?.maker ? [t.writer.maker] : [], signal: t.signal, within: 70_000 });
  const j = r.json as { score: number; fits: boolean; problems: string[] }; return { score: Math.max(0, Math.min(10, Number(j.score) || 0)), fits: j.fits !== false, problems: (j.problems || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 6), model: r.model };
}

/** Wishes of members that are not carried out, with the reason in plain words. Empty when it is fine. */
export function unfit(t: string): string {
  if (/\b(?:nudes?|naked|topless|nsfw|porn\w*|erotic\w*|hentai|lingerie|sexy|sexual|gore|beheading|self[- ]harm|suicide)\b/i.test(t)) return 'Prime does not make things of this kind.';
  if (/\b(?:fake|forged?|duplicate|jaali|naqli)\b.{0,60}\b(?:payouts?|payments?|receipts?|statements?|invoices?|certificates?|cards?|cnic|passports?|licen[cs]es?|screenshots?|profits?|results?|proofs?|documents?|degrees?|balances?)\b|\b(?:payout|payment|profit|withdrawal|bank) (?:proof|screenshot|receipt|statement)s?\b|\b(?:cnic|passport|driving licen[cs]e|bank ?note|currency note)s?\b/i.test(t)) return 'Prime does not make proofs, documents or money that could be taken for real ones.';
  return '';
}

/** Only a picture is wanted, no words or layout on it: then no program has to be written. */
const PICTURE = /\b(?:photo(?:graph|s|realistic)?|realistic (?:image|picture|scene|portrait)|painting|watercolou?r|oil paint\w*|portrait|landscape|wallpaper|illustration|artwork|concept art|digital art|anime|sketch of|pencil drawing|tasveer|tasweer|image of|picture of)\b|تصویر/i;
const LAYOUT = /\b(?:logo|poster|flyer|banner|thumbnail|card|certificate|invitation|brochure|menu|infographic|chart|diagram|map|comic|post|story|cover|calendar|label|sticker|icon|qr|text|title|quote|words?|saying|says|gif|video|animat\w*|pdf|slides?|collage|pattern|3d model|stl|glb|svg|edit|my photo|this photo)\b|["“”]/i;
export const wantsPicture = (t: string) => t.length < 700 && PICTURE.test(t) && !LAYOUT.test(t);
const shapeOf = (t: string): [number, number] => (/\b(?:story|reel|tiktok|phone|mobile|vertical|portrait format|9:16)\b/i.test(t) ? [768, 1344] : /\b(?:square|1:1|instagram)\b/i.test(t) ? [1024, 1024] : /\bportrait\b/i.test(t) && !/\blandscape\b/i.test(t) ? [896, 1152] : [1344, 768]);
const BRIEF: Schema = { type: 'object', required: ['prompt', 'title', 'refuse'], properties: { prompt: { type: 'string', maxLength: 800 }, title: { type: 'string', maxLength: 80 }, refuse: { type: 'string', maxLength: 200 } } };
/** Turns a short wish in any language into the description a picture model needs. */
export async function pictureRecipe(request: string, t: Tools): Promise<Recipe> {
  const [w, h] = shapeOf(request); let prompt = request.replace(/^\s*(?:please\s+)?(?:make|create|generate|draw|paint|design|show|give)\s+(?:me\s+)?/i, '').trim(), title = prompt.slice(0, 60), model = 'none';
  const r = await t.team.ask('quick', { schema: BRIEF, temperature: 0.7, prompt: `Someone wants this picture:\n${request.slice(0, 700)}\n\nWrite the description for an image model, in English, 40 to 80 words: the subject with concrete details, what it does, the place, the light, the colours, the mood, the camera and lens for a photo or the technique for a painting. Keep every detail the person gave. No words, letters or logos in the picture. title: a short name in the person's language. refuse: empty, or one plain sentence why not, when it asks for nudity or sexual content, for gore, for a known film or cartoon character, or for a real, named person shown in a realistic way.` }, { signal: t.signal }).catch(() => null);
  if (r) { const j = r.json as any; if (String(j.refuse || '').trim().length > 3) throw Object.assign(new Error(String(j.refuse).trim()), { refused: true }); prompt = String(j.prompt || prompt); title = String(j.title || title); model = r.model; } t.say?.('Described the picture', prompt.slice(0, 160));
  const name = title.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'picture';
  return { title, summary: prompt.slice(0, 280), model, code: `const img = await P.picture(${JSON.stringify(prompt)}, { w: ${w}, h: ${h} });\nconst c = P.canvas(img.width, img.height);\nc.getContext('2d').drawImage(img, 0, 0);\nawait P.save(${JSON.stringify(`${name}.jpg`)}, c);` };
}

/** Cloudflare's free picture model, when the owner has connected it: "account-id:token". */
export async function ownPicture(key: string | undefined, prompt: string, f: typeof fetch = fetch): Promise<Buffer | null> {
  const m = /^([0-9a-f]{32}):(\S{30,})$/i.exec(key || ''); if (!m) return null;
  const r = await f(`https://api.cloudflare.com/client/v4/accounts/${m[1]}/ai/run/@cf/black-forest-labs/flux-1-schnell`, { method: 'POST', headers: { Authorization: `Bearer ${m[2]}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 8 }), signal: AbortSignal.timeout(60_000) }); if (!r.ok) return null;
  const b = Buffer.from(String((await r.json().catch(() => null))?.result?.image || ''), 'base64'); return b.length > 2000 && b[0] === 0xff && b[1] === 0xd8 ? b : null;
}
