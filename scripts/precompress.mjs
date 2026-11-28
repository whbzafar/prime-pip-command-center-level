// Pre-compress the built front end once (at build time) so the small free server never spends CPU compressing files per visit.
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
const root = 'dist';
const EXT = new Set(['.js', '.css', '.html', '.svg', '.json', '.mjs', '.wasm', '.txt', '.xml']);
let n = 0, saved = 0;
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) { if (f === 'node_modules') continue; walk(p); } else if (EXT.has(extname(f)) && s.size > 1024 && !/\.(br|gz)$/.test(f) && !/server|macro|pine-(engine|worker)/.test(f)) { const b = readFileSync(p); const br = brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }); writeFileSync(p + '.br', br); writeFileSync(p + '.gz', gzipSync(b, { level: 9 })); n++; saved += b.length - br.length; } } };
walk(root);
console.log(`precompress: ${n} files, ${(saved / 1048576).toFixed(1)} MB saved`);
