import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import type { Plugin } from 'vite';
import { sentenceCase, shouts } from './src/utils/sentenceCase';

/**
 * THE TERMINAL MAP — what Prime knows about the terminal. Read from the program itself at every build: each category, the tabs inside it, the panels
 * inside those, their headings, buttons, fields and explanations. Nobody has to keep a list: a new category or button is in the map of the same release.
 *
 *   virtual:terminal-map         what everybody may know
 *   virtual:terminal-map-owner   the Admin Panel, Prime Agent and the admin's own tabs. Loaded for the admin only.
 */
export interface Tab { id: string; name: string; about?: string }
export interface Part { /** Names of the tabs that lead here. */ path: string[]; /** What the panel is called. */ name: string; owner?: true; heads: string[]; tabs: Tab[]; buttons: string[]; fields: string[]; items: [name: string, about: string][]; texts: string[]; /** The note the makers left at the top of the panel. Admin only. */ about?: string }
export type TerminalMap = Record<string, Part[]>;

const NAME = ['label', 'title', 'name', 'heading', 'term', 'q', 'question'], ABOUT = ['desc', 'description', 'caption', 'detail', 'details', 'hint', 'help', 'about', 'explain', 'explanation', 'sub', 'subtitle', 'summary', 'overview', 'note', 'what', 'why', 'purpose', 'tooltip', 'answer', 'a', 'body', 'text', 'question'];
const OWNER = /\b(?:is)?(?:admin|owner|staff|developer)\b|isUserAdmin/i, NOT_OWNER = /!\s*\(?\s*(?:is)?(?:admin|owner|staff|isUserAdmin)/i;
const TAB_LIST = /tabs?|sections?|tools?|views?|pages?|modules?|modes?|steps?|panels?/i;
/** Companies behind Prime are never named to members; addresses and keys have no place in a map. */
const PRIVATE = /openai|gemini|claude|anthropic|groq|nvidia|mistral|llama|openrouter|deepseek|qwen|pollinations|[\w.+-]+@[\w-]+\.\w+|sk-[a-z0-9]{8}/i;
const tidy = (s: string) => { const t = s.replace(/&amp;/g, '&').replace(/&(?:nbsp|ldquo|rdquo|quot|apos|#39);/g, ' ').replace(/\s+/g, ' ').trim(); return shouts(t) ? sentenceCase(t, true) : t; };
/** Numbers of people and pieces of style sheets are no explanations, for anybody. */
const JUNK = /\+?\d[\d\s-]{8,}\d|@keyframes|[{};]\s*[\w-]+\s*:/;
const wordy = (s: string) => /\p{L}{2,}/u.test(s);

interface File { sf: ts.SourceFile; imports: Map<string, { from: string; name: string }>; local: Map<string, ts.Node>; tabs: Map<string, Tab>; lists: { name: string; tab: boolean; entries: { id?: string; name?: string; about?: string }[] }[] }

export function buildTerminalMap(root: string, app = 'src/App.tsx'): { all: TerminalMap; owner: TerminalMap } {
  const files = new Map<string, File | null>(); const abs = (p: string) => path.resolve(root, p);
  const find = (from: string, spec: string): string | null => { if (!spec.startsWith('.')) return null; const b = path.resolve(path.dirname(from), spec).replace(/\.js$/, ''); for (const e of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) { const f = b + e; if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; } return null; };
  const str = (e: ts.Node | undefined): string => {
    if (!e) return ''; if (ts.isStringLiteralLike(e)) return e.text; if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) return str(e.expression); if (ts.isConditionalExpression(e)) return str(e.whenTrue) || str(e.whenFalse);
    if (ts.isTemplateExpression(e)) { const t = e.head.text + e.templateSpans.map((s) => `…${s.literal.text}`).join(''); return t.replace(/[^\p{L}]/gu, '').length > 7 ? t : ''; } if (ts.isArrayLiteralExpression(e) && e.elements.length && e.elements.every((x) => ts.isStringLiteralLike(x))) return e.elements.map((x) => (x as ts.StringLiteral).text).filter((x) => !/[\u0600-\u06ff]/.test(x)).join('; '); return '';
  };
  const read = (file: string): File | null => {
    if (files.has(file)) return files.get(file)!; if (!/\.tsx?$/.test(file) || /\.(?:test|d)\.tsx?$/.test(file)) { files.set(file, null); return null; }
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS); const f: File = { sf, imports: new Map(), local: new Map(), tabs: new Map(), lists: [] }; files.set(file, f);
    const compared = new Set<string>(); const lazy = (e: ts.Node): { from: string; name: string } | null => { let hit: { from: string; name: string } | null = null; const go = (n: ts.Node) => { if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) { const p = find(file, n.arguments[0].text); if (p) hit = { from: p, name: /default:\s*\w+\.(\w+)/.exec(e.getText(sf))?.[1] ?? 'default' }; } else ts.forEachChild(n, go); }; go(e); return hit; };
    /** lazy(() => loadX().then(…)) with the import in a function of its own. */
    const loader = (e: ts.Node) => { const m = /=>\s*(\w+)\(\)/.exec(e.getText(sf)); let hit: { from: string; name: string } | null = null; if (m) { const seek = (n: ts.Node) => { if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === m[1] && n.initializer) hit = lazy(n.initializer); else ts.forEachChild(n, seek); }; seek(sf); const named = /default:\s*\w+\.(\w+)/.exec(e.getText(sf))?.[1]; if (hit && named) hit = { from: (hit as { from: string }).from, name: named }; } return hit as { from: string; name: string } | null; };
    const list = (name: string, e: ts.Node) => {
      const entries: { id?: string; name?: string; about?: string }[] = []; const one = (o: ts.ObjectLiteralExpression, key?: string) => { const get = (keys: string[]) => { for (const k of keys) { const p = o.properties.find((x) => ts.isPropertyAssignment(x) && (ts.isIdentifier(x.name) || ts.isStringLiteral(x.name)) && x.name.text === k) as ts.PropertyAssignment | undefined; const v = p && str(p.initializer); if (v && v.trim()) return v; } return ''; }; const id = get(['id', 'key', 'value', 'tab']) || key; const n = get(NAME); const about = get(ABOUT.filter((k) => get([k]) !== n)); if (n && wordy(n)) entries.push({ id, name: tidy(n), ...(about && about !== n ? { about: tidy(about) } : {}) }); };
      const inner = ts.isAsExpression(e) || ts.isSatisfiesExpression(e) ? e.expression : e; if (ts.isArrayLiteralExpression(inner)) inner.elements.forEach((x) => { if (ts.isObjectLiteralExpression(x)) one(x); else if (ts.isArrayLiteralExpression(x) && x.elements.length >= 2 && x.elements.slice(0, 2).every((y) => ts.isStringLiteralLike(y))) { const [a, b] = x.elements.map((y) => str(y)); if (wordy(b) && b.length < 60 && TAB_LIST.test(name)) entries.push({ id: a, name: tidy(b), ...(x.elements[2] && str(x.elements[2]) ? { about: tidy(str(x.elements[2])) } : {}) }); } });
      else if (ts.isObjectLiteralExpression(inner)) inner.properties.forEach((p) => { if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)) one(p.initializer, ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) ? p.name.text : undefined); });
      if (entries.length) f.lists.push({ name, tab: TAB_LIST.test(name), entries });
    };
    const go = (n: ts.Node, top: boolean) => {
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) { const p = find(file, n.moduleSpecifier.text); const c = n.importClause; if (p && c && !c.isTypeOnly) { if (c.name) f.imports.set(c.name.text, { from: p, name: 'default' }); if (c.namedBindings && ts.isNamedImports(c.namedBindings)) c.namedBindings.elements.forEach((x) => { if (!x.isTypeOnly) f.imports.set(x.name.text, { from: p, name: (x.propertyName ?? x.name).text }); }); } return; }
      if (ts.isFunctionDeclaration(n) && n.name && top) f.local.set(n.name.text, n); if (ts.isExportAssignment(n) && ts.isIdentifier(n.expression)) f.local.set('default', f.local.get(n.expression.text) ?? n); if (ts.isFunctionDeclaration(n) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) f.local.set('default', n);
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) { const name = n.name.text, e = n.initializer; if (/^[A-Z]/.test(name) && top) { const src = e.getText(sf).slice(0, 400); const l = /\bimport\(/.test(src) ? lazy(e) : /\blazy\(/.test(src) ? loader(e) : null; if (l) f.imports.set(name, l); else f.local.set(name, e); } list(name, e); }
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken && ts.isStringLiteralLike(n.right)) compared.add(n.right.text);
      ts.forEachChild(n, (c) => go(c, top && (ts.isSourceFile(n) || ts.isVariableStatement(n) || ts.isVariableDeclarationList(n))));
    };
    go(sf, true); for (const l of f.lists) { const known = l.entries.filter((e) => e.id && compared.has(e.id)).length; if (known || l.tab) { l.tab = l.entries.length <= 40 && (l.tab || known >= Math.min(2, l.entries.length)); } if (l.tab) for (const e of l.entries) if (e.id && !f.tabs.has(e.id)) f.tabs.set(e.id, { id: e.id, name: e.name!, ...(e.about ? { about: e.about } : {}) }); } return f;
  };

  const known = new Map<File, Map<string, string>>(); const kids = (f: File) => { let m = known.get(f); if (!m) { known.set(f, m = new Map()); for (const [n, i] of f.imports) if (/^[A-Z][a-z]/.test(n)) for (const l of read(i.from)?.lists ?? []) for (const e of l.entries) if (e.id && !m.has(e.id)) m.set(e.id, e.name!); } return m; };
  const all: TerminalMap = {};
  interface Ctx { cat: string; path: string[]; owner: boolean; depth: number; seen: Map<string, Part> }
  const component = (file: string, name: string, c: Ctx) => {
    const f = read(file); if (!f) return; let node = f.local.get(name) ?? (name === 'default' ? undefined : f.local.get('default')); if (!node) { const r = f.imports.get(name); if (r) return component(r.from, r.name, c); node = [...f.local.values()].at(-1); } if (!node) return;
    const key = `${file}#${node.pos}`; const had = c.seen.get(key); if (had) { if (had.owner && !c.owner) { delete had.owner; } else return; if (had) return; } if (c.depth > 7) return;
    const part: Part = { path: c.path, name: (/default/.test(name) ? path.basename(file).replace(/\.\w+$/, '') : name).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b(?:View|Panel|Modal|Tab|Hub|Pro|Card)\b/g, '').replace(/\s+/g, ' ').trim(), ...(c.owner ? { owner: true as const } : {}), heads: [], tabs: [], buttons: [], fields: [], items: [], texts: [] }; c.seen.set(key, part); (all[c.cat] ??= []).push(part);
    const note = ts.getLeadingCommentRanges(f.sf.text, (ts.isFunctionDeclaration(node) ? node : node.parent?.parent?.parent ?? node).pos)?.at(-1); if (note) { const t = f.sf.text.slice(note.pos, note.end); if (t.startsWith('/**')) part.about = t.replace(/^\/\*\*|\*\/$/g, '').replace(/^\s*\* ?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 500); }
    // The lists this panel uses: its tabs, and everything in them that is explained.
    const used = new Set<string>(); const scan = (n: ts.Node) => { if (ts.isIdentifier(n)) used.add(n.text); ts.forEachChild(n, scan); }; scan(node); const take = (src: File, names: Set<string>) => { for (const l of src.lists) if (names.has(l.name)) { if (l.tab) part.tabs.push(...l.entries.map((e) => ({ id: e.id ?? '', name: e.name!, ...(e.about ? { about: e.about } : {}) }))); else l.entries.slice(0, 120).forEach((e) => { if (e.about && e.about.length > 11) part.items.push([e.name!, e.about.slice(0, 320)]); }); } };
    take(f, used); for (const [n, i] of f.imports) if (used.has(n) && !/^[A-Z][a-z]/.test(n)) { const d = read(i.from); if (d) take(d, new Set([i.name === 'default' ? n : i.name])); }
    walk(node, f, file, part, c);
  };
  const walk = (start: ts.Node, f: File, file: string, part: Part, c: Ctx) => {
    const sf = f.sf; const text = (n: ts.Node): string => { let out = ''; const go = (x: ts.Node) => { if (ts.isJsxText(x)) out += ` ${x.text}`; else if (ts.isJsxExpression(x) && x.expression) { const e = x.expression; const s = str(e); if (s) out += ` ${s}`; else if (ts.isBinaryExpression(e) && str(e.right)) out += ` ${str(e.right)}`; else if (!ts.isJsxElement(e) && !/[=&?]/.test(e.getText(sf).slice(0, 80))) out += ' …'; } else if (ts.isJsxElement(x) && /^(?:b|strong|em|i|span|code|small|kbd|a|u|mark)$/.test(x.openingElement.tagName.getText(sf))) x.children.forEach(go); }; if (ts.isJsxElement(n)) n.children.forEach(go); return tidy(out.replace(/(?:\s*…\s*)+/g, ' … ').replace(/^ … | … $/g, '')); };
    const attr = (o: ts.JsxOpeningLikeElement, ...names: string[]) => { for (const a of o.attributes.properties) if (ts.isJsxAttribute(a) && names.includes(a.name.getText(sf)) && a.initializer) { const s = ts.isStringLiteral(a.initializer) ? a.initializer.text : ts.isJsxExpression(a.initializer) ? str(a.initializer.expression) : ''; if (s && wordy(s)) return tidy(s); } return ''; };
    const element = (n: ts.JsxElement | ts.JsxSelfClosingElement, ctx: Ctx) => {
      const o = ts.isJsxElement(n) ? n.openingElement : n, tag = o.tagName.getText(sf);
      if (/^[A-Z]/.test(tag)) {
        const title = attr(o, 'title', 'label', 'heading', 'name', 'tabName'), more = attr(o, 'hint', 'description', 'desc', 'caption', 'subtitle', 'help', 'tooltip', 'note', 'text'); if (title && more) part.items.push([title, more]); else if (title && !/Icon|Boundary/.test(tag)) part.heads.push(title); else if (more) part.texts.push(more);
        const i = f.imports.get(tag); if (i && !/node_modules/.test(i.from)) component(i.from, i.name, { ...ctx, depth: ctx.depth + 1 }); else if (f.local.has(tag)) component(file, tag, { ...ctx, depth: ctx.depth + 1 });
      } else {
        const t = text(n); const say = attr(o, 'title', 'aria-label');
        if (/^h[1-6]$/.test(tag) || tag === 'legend' || tag === 'figcaption') { if (t) part.heads.push(t); } else if (tag === 'button' || tag === 'summary' || (tag === 'a' && t.length < 60)) { const b = t && wordy(t) && t.length < 90 ? t : say; if (b && wordy(b)) { const about = say && say !== b && say.length > b.length ? say : ''; if (about) part.items.push([b, about]); else part.buttons.push(b.replace(/ ?… ?/g, ' ').trim()); } }
        else if (/^(?:input|textarea|select)$/.test(tag)) { const s = attr(o, 'aria-label', 'placeholder', 'title'); if (s) part.fields.push(s); } else if (/^(?:label|th|dt|option)$/.test(tag)) { if (t && t.length < 90) part.fields.push(t); } else if (t && t.split(' ').length > 4 && t.length > 27) { part.texts.push(t.slice(0, 420)); const m = /^([\p{L}\d][^.!?…]{2,38}?)\s[·—–]\s(.{12,})$/u.exec(t); if (m) { part.heads.push(m[1]); part.items.push([m[1], m[2].slice(0, 320)]); } } else if (say && say.split(' ').length > 2) part.texts.push(say);
        else if (t && t.length > 3 && t.length < 60 && /font-(?:bold|semibold|black|extrabold)|title|heading/.test(attr(o, 'className')) && tag !== 'span') part.heads.push(t);
      }
    };
    const go = (n: ts.Node, ctx: Ctx) => {
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { const l = n.left.getText(sf); go(n.left, ctx); go(n.right, where(l, ctx)); return; } if (ts.isConditionalExpression(n)) { const l = n.condition.getText(sf); go(n.condition, ctx); go(n.whenTrue, where(l, ctx)); go(n.whenFalse, NOT_OWNER.test(l) ? { ...ctx, owner: true } : ctx); return; }
      if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) { element(n, ctx); if (ctx.owner && !part.owner && ts.isJsxElement(n)) { /* an admin-only piece inside an open panel gets its own part */ } } ts.forEachChild(n, (x) => go(x, ctx));
    };
    /** The label of a page: from the tabs of this file, or from the start page in another file that lists them. */
    const label = (id: string) => f.tabs.get(id)?.name ?? (/^[A-Z][A-Z0-9_]{3,}$/.test(id) ? kids(f).get(id) : undefined);
    const where = (cond: string, ctx: Ctx): Ctx => { const ids = [...cond.matchAll(/===\s*['"]([\w.-]+)['"]/g)].map((m) => label(m[1])).filter(Boolean) as string[]; const p = ids.length === 1 && ctx.path.at(-1) !== ids[0] ? [...ctx.path, ids[0]] : ctx.path; const owner = ctx.owner || (cond.length < 200 && OWNER.test(cond) && !NOT_OWNER.test(cond) && !/\|\|/.test(cond)); return p === ctx.path && owner === ctx.owner ? ctx : { ...ctx, path: p, owner }; };
    go(start, c);
  };

  // From the top: what the terminal shows for each category, and what it shows everywhere.
  const top = read(abs(app)); if (!top) throw new Error(`${app} was not found`); const seen = new Map<string, Map<string, Part>>(); const ctxFor = (cat: string, owner = false): Ctx => { if (!seen.has(cat)) seen.set(cat, new Map()); return { cat, path: [], owner, depth: 0, seen: seen.get(cat)! }; };
  const enter = (n: ts.Node, c: Ctx) => { const go = (x: ts.Node) => { if (ts.isJsxOpeningElement(x) || ts.isJsxSelfClosingElement(x)) { const t = x.tagName.getText(top.sf); const i = top.imports.get(t); if (i) component(i.from, i.name, { ...c, depth: 1 }); } ts.forEachChild(x, go); }; go(n); };
  const inCategory = new Set<ts.Node>(); const look = (n: ts.Node) => { if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { const l = n.left.getText(top.sf); const ids = [...l.matchAll(/\bactiveTab\s*===\s*'([A-Z0-9_]+)'/g)].map((m) => m[1]); if (ids.length && /<[A-Z]/.test(n.right.getText(top.sf))) { inCategory.add(n); for (const id of ids) enter(n.right, ctxFor(id, OWNER.test(l) && !NOT_OWNER.test(l))); return; } } ts.forEachChild(n, look); }; look(top.sf);
  const rest = (n: ts.Node, owner: boolean) => { if (inCategory.has(n)) return; if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { const l = n.left.getText(top.sf); rest(n.right, owner || (l.length < 160 && OWNER.test(l) && !NOT_OWNER.test(l))); return; } if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) { const t = n.tagName.getText(top.sf); const i = top.imports.get(t); if (i) component(i.from, i.name, { ...ctxFor(WINDOWS[t] ?? 'TERMINAL', owner), depth: 1 }); } ts.forEachChild(n, (x) => rest(x, owner)); }; rest(top.sf, false);

  const uniq = (l: string[], n: number, max = 420) => [...new Map(l.map((s) => s.trim()).filter((s) => s.length > 1 && s.length <= max && wordy(s)).map((s) => [s.toLowerCase(), s])).values()].slice(0, n); const member: TerminalMap = {}, owner: TerminalMap = {};
  /** A tab whose every panel is for the admin is itself for the admin. */
  const closed = (cat: string, p: Part, t: Tab) => { const way = [...p.path, t.name].join('›'); const l = all[cat].filter((x) => x.path.join('›').startsWith(way)); return l.length > 0 && l.every((x) => x.owner); };
  for (const [cat, parts] of Object.entries(all)) for (const p of parts) {
    const clean = (secret: boolean) => { const ok = (s: string) => !JUNK.test(s) && (secret || !PRIVATE.test(s)); const tabs = [...new Map(p.tabs.filter((t) => ok(t.name + (t.about ?? '')) && (secret || !closed(cat, p, t))).map((t) => [t.name.toLowerCase(), t])).values()].slice(0, 40); const heads = uniq(p.heads.filter(ok), 30, 120); return { path: p.path, name: p.name,  ...(p.owner ? { owner: true as const } : {}), heads, tabs, buttons: uniq(p.buttons.filter(ok), 60, 90), fields: uniq(p.fields.filter(ok), 40, 120), items: [...new Map(p.items.filter(([a, b]) => ok(a + b)).map((x) => [x[0].toLowerCase(), x])).values()].slice(0, 90), texts: uniq(p.texts.filter(ok), 40), ...(secret && p.about ? { about: p.about } : {}) } as Part; };
    const full = (x: Part) => x.heads.length + x.tabs.length + x.buttons.length + x.fields.length + x.items.length + x.texts.length > 0; if (!p.owner && !OWNER_ONLY.has(cat)) { const m = clean(false); if (full(m)) (member[cat] ??= []).push(m); if (p.about) (owner[cat] ??= []).push({ path: p.path, name: m.name, heads: [], tabs: [], buttons: [], fields: [], items: [], texts: [], about: p.about }); } else { const o = clean(true); if (full(o) || o.about) (owner[cat] ??= []).push({ ...o, owner: true }); }
  }
  return { all: member, owner };
}
const OWNER_ONLY = new Set(['ADMIN', 'PRIME_AGENT']);
/** Categories that open as a window of their own instead of a page. */
const WINDOWS: Record<string, string> = { DataBackupModal: 'SETTINGS', AccountManagerModal: 'ACCOUNTS', AccountOnboardingModal: 'ACCOUNTS', SubscriptionPage: 'SUBSCRIPTION', TradeEntryModal: 'JOURNAL' };

export function terminalMap(root = process.cwd()): Plugin {
  const ids = ['virtual:terminal-map', 'virtual:terminal-map-owner']; let made: ReturnType<typeof buildTerminalMap> | null = null;
  return { name: 'ppfx-terminal-map', resolveId: (id) => (ids.includes(id) ? `\0${id}` : null), load(id) { const i = ids.indexOf(id.replace(/^\0/, '')); if (i < 0 || !id.startsWith('\0')) return null; made ??= buildTerminalMap(root); return `export default JSON.parse(${JSON.stringify(JSON.stringify(i ? made.owner : made.all))});`; } };
}
