// Build-time gate: fails the Docker build unless THIS image can render an Urdu PDF with the bundled Noto fonts.
// Checks: font checksums, Chromium >= 131 (CSS page margin boxes), fonts loaded in the page, real PDF produced with embedded Noto subsets.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = process.cwd(); const dir = [process.env.PDF_FONT_DIR, path.join(root, 'dist/fonts/pdf'), path.join(root, 'public/fonts/pdf')].find((d) => d && fs.existsSync(path.join(d, 'SHA256SUMS.txt')));
const die = (m) => { console.error('PDF-BUILD-CHECK FAIL:', m); process.exit(1); };
if (!dir) die('font directory not found');
for (const l of fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').split('\n')) { const m = l.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/); if (!m) continue; const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, m[2]))).digest('hex'); if (h !== m[1]) die('checksum mismatch: ' + m[2]); }
const bin = [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => p && fs.existsSync(p)); if (!bin) die('no chromium');
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: bin, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] }); const ver = b.version(); const major = parseInt(ver, 10);
  const face = (f, fam, w) => `@font-face{font-family:'${fam}';src:url('file://${path.join(dir, f)}');font-weight:${w}}`;
  const html = `<!doctype html><meta charset=utf-8><style>${face('noto-nastaliq-urdu-arabic-400-normal.woff2', 'U', 400)}${face('noto-sans-latin-400-normal.woff2', 'S', 400)}p{font-family:U,S;font-size:16pt}</style><p dir=auto>سونے کی قیمت آج مستحکم رہی۔ XAUUSD $2,650.50</p>`;
  const f = path.join(require('os').tmpdir(), 'pdfcheck.html'); fs.writeFileSync(f, html); const p = await b.newPage(); await p.goto('file://' + f);
  const loaded = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family); });
  const pdf = await p.pdf({ format: 'A4' }); await b.close(); const raw = pdf.toString('latin1');
  const emb = [...new Set((raw.match(/\/BaseFont\s*\/[A-Z]{6}\+([A-Za-z-]+)/g) || []).map((m) => m.replace(/.*\+/, '')))];
  if (major < 131) die('Chromium ' + ver + ' is older than 131 (no @page margin boxes)');
  if (!loaded.includes('U') || !loaded.includes('S')) die('fonts did not load: ' + loaded.join());
  if (!emb.some((n) => /NotoNastaliq/.test(n)) || !emb.some((n) => /NotoSans/.test(n))) die('fonts not embedded in the PDF: ' + emb.join());
  console.log('PDF-BUILD-CHECK PASS: Chromium ' + ver + ', fonts loaded [' + loaded.join(',') + '], embedded [' + emb.join(', ') + '], ' + pdf.length + ' bytes');
})().catch((e) => die(String(e && e.message || e).split('\n')[0]));
