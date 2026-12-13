// Real-browser test of Prime Media against the built app: a 3D model (GLB/STL/OBJ/viewer) and an MP4 video. No mocks.
// Run: E2E_PASS_FILE=<file> node e2e/prime-media.e2e.mjs
import { launch, login, openPrimeAgent, shot, check, finish } from './lib.mjs';
const { page, problems, close } = await launch({ viewport: { width: 1280, height: 900 }, label: 'pm' });
const fetchHead = (href) => page.evaluate(async (u) => { const r = await fetch(u, { credentials: 'include' }); const b = new Uint8Array(await r.arrayBuffer()); return { s: r.status, n: b.length, head: Array.from(b.slice(0, 8)) }; }, href);
try {
  await login(page); await openPrimeAgent(page);
  const R = page.getByTestId('prime-media'); await R.scrollIntoViewIfNeeded(); await R.getByRole('button', { name: /Prime Media/ }).click();
  await R.getByTestId('pm-input').fill('a red sports car'); await R.getByTestId('pm-go').click(); await R.getByTestId('pm-result').waitFor({ timeout: 120000 });
  check('pm: 3D model made with every check passing', /3\/3 checks passed/.test(await R.getByTestId('pm-result').innerText()), (await R.getByTestId('pm-checks').innerText()).slice(0, 200));
  const glb = await fetchHead(await R.getByTestId('pm-dl-glb').getAttribute('href')); check('pm: GLB downloads with the glTF magic bytes', glb.s === 200 && String.fromCharCode(...glb.head.slice(0, 4)) === 'glTF', `${glb.n} bytes`);
  const stl = await fetchHead(await R.getByTestId('pm-dl-stl').getAttribute('href')); check('pm: STL downloads', stl.s === 200 && stl.n > 1000, `${stl.n} bytes`);
  check('pm: interactive 3D viewer is shown', await R.getByTestId('pm-viewer').isVisible());
  await shot(page, 'pm-model');
  await R.getByRole('tab', { name: 'Video' }).click(); await R.getByTestId('pm-input').fill('Trading discipline for beginners. Plan the trade. Trade the plan. Review every week. Weekly results: 2 -1 3 4.');
  await R.getByLabel('Video length').selectOption('15'); await R.getByTestId('pm-go').click(); await R.getByTestId('pm-result').waitFor({ timeout: 240000 });
  check('pm: video made with every check passing', ((m) => !!m && m[1] === m[2])((await R.getByTestId('pm-result').innerText()).match(/(\d+)\/(\d+) checks passed/)), (await R.getByTestId('pm-checks').innerText()).slice(0, 300));
  const mp4 = await fetchHead(await R.getByTestId('pm-dl-mp4').getAttribute('href')); check('pm: MP4 downloads (ftyp box)', mp4.s === 200 && String.fromCharCode(...mp4.head.slice(4, 8)) === 'ftyp', `${mp4.n} bytes`);
  const v = R.getByTestId('pm-video'); await page.waitForFunction(() => { const el = document.querySelector('[data-testid="pm-video"]'); return el && el.readyState >= 1 && el.duration > 0; }, null, { timeout: 30000 });
  const info = await v.evaluate((el) => ({ d: el.duration, w: el.videoWidth, h: el.videoHeight })); check('pm: the player loads the real video', info.d > 14 && info.w === 1280 && info.h === 720, JSON.stringify(info));
  await shot(page, 'pm-video');
  // a sung song: Music tab with "Sing it"
  await R.getByRole('tab', { name: 'Music' }).click(); await R.getByTestId('pm-vocals').check(); await R.getByTestId('pm-input').fill('song about patience: wait for the setup. Protect your capital. Stay calm and trade the plan.');
  await R.getByLabel('Music length').selectOption('30'); await R.getByTestId('pm-go').click(); await R.getByTestId('pm-result').waitFor({ timeout: 240000 });
  check('pm: song sung with every check passing', ((m) => !!m && m[1] === m[2])((await R.getByTestId('pm-result').innerText()).match(/(\d+)\/(\d+) checks passed/)), (await R.getByTestId('pm-checks').innerText()).slice(0, 300));
  check('pm: lyrics and the robotic-voice label are shown', /wait for the setup/i.test(await R.getByTestId('pm-lyrics').innerText()) && /robotic/i.test(await R.getByTestId('pm-lyrics').innerText()));
  const stem = await fetchHead(await R.getByTestId('pm-dl-vocal').getAttribute('href')); check('pm: vocal-only stem downloads (WAV)', stem.s === 200 && String.fromCharCode(...stem.head.slice(0, 4)) === 'RIFF', `${stem.n} bytes`);
  const lrc = await page.evaluate(async (u) => (await fetch(u, { credentials: 'include' })).text(), await R.getByTestId('pm-dl-lrc').getAttribute('href')); check('pm: timed lyrics (.lrc) download', /^\[ti:Patience\]/.test(lrc) && /\[\d\d:\d\d\.\d\d\]/.test(lrc), lrc.slice(0, 80));
  await page.waitForFunction(() => { const a = document.querySelector('[data-testid="pm-audio"]'); return a && a.readyState >= 1 && a.duration > 20; }, null, { timeout: 30000 }); check('pm: the song plays in the page', true);
  const bad = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check('pm: no page errors or 5xx', bad.length === 0, bad.slice(0, 3).join(' | '));
} finally { await close(); }
await finish();
