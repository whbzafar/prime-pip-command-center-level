// Production smoke test: run inside the container (docker exec <c> node scripts/smoke-media.mjs) or against a live URL.
// With a URL argument it calls /api/health/media; without, it checks the local toolchain directly.
const url = process.argv[2];
if (url) {
  const r = await fetch(url.replace(/\/$/, '') + '/api/health/media'); const j = await r.json().catch(() => ({}));
  console.log(JSON.stringify(j, null, 2)); process.exit(r.status === 200 && j.ok ? 0 : 1);
} else {
  const { execFileSync } = await import('node:child_process');
  try { for (const b of ['ffmpeg', 'ffprobe']) console.log(execFileSync(b, ['-version']).toString().split('\n')[0]); } catch (e) { console.error('FAIL: ' + e.message); process.exit(1); }
  console.log('ok: binaries present. For the full encode test call /api/health/media.');
}
