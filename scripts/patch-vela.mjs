// The chart library prints legend / data-window prices with 2 decimals for any price >= 1 (EURUSD 1.09754 shows as 1.10).
// This lets the app set the real precision of the symbol (globalThis.__velaDp) and makes the library use it. Safe to run many times.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const dir = join(process.cwd(), 'node_modules', '@luxalgo', 'vela', 'dist');
if (!existsSync(dir)) process.exit(0);
const OLD = 'function decimalsFor(ref) {\n  const a = Math.abs(ref);';
const NEW = 'function decimalsFor(ref) {\n  if (typeof globalThis !== "undefined" && Number.isInteger(globalThis.__velaDp)) return globalThis.__velaDp;\n  const a = Math.abs(ref);';

function patchPath(source) {
  const patched = source.includes('this.__ppfxPathPress = (');
  const down = patched ? source : source
    .replace(/(down\(x, y, mode = "off", shift\d* = false, mod = false\) \{\r?\n)([ \t]+)(const proj = this\.deps\.projector\(\);)/,
      (_, start, pad, next) => start + pad + 'this.__ppfxPathPress = (this.state.kind === "placing" ? this.state.draft.type : this.deps.activeTool()) === "path" ? { x, y } : null;\n' + pad + next);
  if (down.includes('const pathPress = this.__ppfxPathPress')) return down;
  return down
    .replace(/up\(x, y\) \{\r?\n([ \t]+)this\.snapAt = null;/, (_, pad) => [
      'up(x, y, snap = "off") {',
      pad + 'this.snapAt = null;',
      pad + 'const pathPress = this.__ppfxPathPress;',
      pad + 'this.__ppfxPathPress = null;',
      pad + 'if (pathPress && this.state.kind === "placing" && this.state.draft.type === "path" && Math.hypot(x - pathPress.x, y - pathPress.y) > 4) {',
      pad + '  const draft = this.state.draft;',
      pad + '  const end = this.resolve(x, y, draft.paneId, snap);',
      pad + '  draft.anchors.push(this.placementAnchor(draft, end));',
      pad + '  this.finalize();',
      pad + '  return;',
      pad + '}',
    ].join('\n'))
    .replace('this.interaction.up(x, y);', 'this.interaction.up(x, y, snap);');
}


// Persist each confirmed segment. Continue editing the same store id until Enter or double click.
function pathSegments(source) {
  if (source.includes('__primeSegment')) return source;
  const next=source
    .replace(/(this\.__ppfxPathPress = null;\s*)(if \(pathPress && this\.state\.kind === "placing")/, (_,prefix,branch)=>prefix+`if (pathPress && this.state.kind === "placing" && this.state.draft.type === "path" && Math.hypot(x-pathPress.x,y-pathPress.y)<=4) {
        const d=this.state.draft;
        if(d.anchors.length>=2) {
          const last=d.anchors.at(-1),prev=d.anchors.at(-2);
          if(last.time!==prev.time || last.price!==prev.price){
            const event={kind:d.__primeSegment?"edit":"create", doc:d.serialize(), __primeSegment:true};
            if(d.__primeSegment) event.doc.id=d.__primeSegment;
            this.deps.emit(event);
            if(event.savedId) d.__primeSegment=event.savedId;
            this.deps.changed();
          }
        }
        return;
      }
      `+branch)
    .replace('this.deps.emit({ kind: "create", doc: draft.serialize() });', `if (draft.__primeSegment) {
        this.deps.emit({kind:"edit", doc:{...draft.serialize(),id:draft.__primeSegment}});
      } else this.deps.emit({ kind: "create", doc: draft.serialize() });`)
    .replace(/(if \(i\.kind === "create"\) \{)/,'$1\n        if(i.__primeSegment){this.intentCb?.(i);return;}')
    .replace(/(case "create": \{[\s\S]*?this\.store\.add\(d\);)/,'$1\n          if(i.__primeSegment)i.savedId=d.id;');
  for(const token of ['i.savedId=d.id','if(i.__primeSegment){this.intentCb','if (draft.__primeSegment)','event.savedId']) {
    if(!next.includes(token))throw Error('Missing Path hook: '+token)
  }
  return next;
}

let n = 0;
let pathPatched = false;
for (const file of readdirSync(dir)) {
  if (!/\.(js|cjs)$/.test(file)) continue;
  const target = join(dir, file);
  const original = readFileSync(target, 'utf8');
  let next = original.includes('__velaDp') ? original : original.replace(OLD, NEW);
  if (next.includes('end a polyline click (no-op)')) {
    next = pathSegments(patchPath(next));
    if (!next.includes('this.__ppfxPathPress = (') || !next.includes('const pathPress = this.__ppfxPathPress') || !next.includes('this.interaction.up(x, y, snap);')) {
      throw new Error('Could not install the Vela Path drag fix for ' + file);
    }
    pathPatched = true;
  }
  if (next !== original) { writeFileSync(target, next); n++; }
}
if (!pathPatched) throw new Error('Vela Path interaction was not found');
console.log('[patch-vela] patched ' + n + ' file(s)');
