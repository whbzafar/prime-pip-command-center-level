// Post-deploy check: node scripts/smoke-pdf.mjs https://primepipfx.site   (or http://localhost:3000)
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const r = await fetch(base + '/api/health/pdf'); const j = await r.json().catch(() => ({}));
console.log(JSON.stringify({ status: r.status, ok: j.ok, chromium: j.chromiumVersion, fontsLoaded: j.fontsLoaded, embeddedFonts: j.embeddedFonts, pages: j.pages, bytes: j.bytes, renderMs: j.renderMs, testedAt: j.testedAt, error: j.error }, null, 1));
process.exit(r.status === 200 && j.ok ? 0 : 1);
