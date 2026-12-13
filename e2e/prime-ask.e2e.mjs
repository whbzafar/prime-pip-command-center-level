// Real-browser test of Ask Prime: one box → the right engine → a real, checked result. No mocks.
// Run: E2E_PASS_FILE=<file> node e2e/prime-ask.e2e.mjs
import { launch, login, openPrimeAgent, shot, check, finish } from './lib.mjs';
const { page, problems, close } = await launch({ viewport: { width: 1280, height: 900 }, label: 'ask' });
const head = (href) => page.evaluate(async (u) => { const r = await fetch(u, { credentials: 'include' }); const b = new Uint8Array(await r.arrayBuffer()); return { s: r.status, n: b.length, h: Array.from(b.slice(0, 4)) }; }, href);
const A = () => page.getByTestId('prime-ask');
const ask = async (q) => { await A().getByTestId('ask-input').fill(q); await A().getByTestId('ask-go').click(); await A().getByTestId('ask-route').waitFor({ timeout: 30000 }); return A().getByTestId('ask-route').innerText(); };
try {
  await login(page); await openPrimeAgent(page); await A().scrollIntoViewIfNeeded();
  // maths: computed, exact
  await ask('15% of 2,650'); await A().getByTestId('ask-math').waitFor({ timeout: 20000 });
  check('ask: percentage computed exactly', /397\.5/.test(await A().getByTestId('ask-math-answer').innerText()) && /exactly/.test(await A().getByTestId('ask-math').innerText()));
  await ask('solve x^2 - 5x + 6 = 0'); await page.waitForFunction(() => /x = 2, x = 3/.test(document.querySelector('[data-testid="ask-math-answer"]')?.textContent || ''), null, { timeout: 20000 }); check('ask: equation solved', true);
  // trading code → existing Agent chat
  const tr = await ask('write a pine script indicator for an EMA cross'); check('ask: Pine/MQL5 goes to the existing Agent chat', /Trading code/.test(tr) && await A().getByTestId('ask-trading').isVisible());
  // image → Prime Media (auto-start)
  const ir = await ask('YouTube thumbnail: Gold breaks 2700, what next?'); check('ask: thumbnail routed to the image engine', /image/i.test(ir));
  const M = page.getByTestId('prime-media'); await M.getByTestId('pm-result').waitFor({ timeout: 120000 });
  check('ask: image made with every check passing', /5\/5 checks passed/.test(await M.getByTestId('pm-result').innerText()), (await M.getByTestId('pm-checks').innerText()).slice(0, 240));
  const png = await head(await M.getByTestId('pm-dl-png').getAttribute('href')); check('ask: PNG downloads (PNG signature)', png.s === 200 && png.h[0] === 0x89 && png.h[1] === 0x50, `${png.n} bytes`);
  const dims = await M.getByTestId('pm-image').evaluate((im) => [im.naturalWidth, im.naturalHeight]); check('ask: thumbnail is 1280×720', dims[0] === 1280 && dims[1] === 720, JSON.stringify(dims));
  await shot(page, 'ask-image');
  // music → Prime Media
  const mr = await ask('compose an upbeat motivational intro song'); check('ask: song routed to the music engine', /music/i.test(mr));
  await page.waitForFunction(() => document.querySelector('[data-testid="pm-audio"]'), null, { timeout: 120000 }); await page.waitForFunction(() => { const a = document.querySelector('[data-testid="pm-audio"]'); return a && a.readyState >= 1 && a.duration > 10; }, null, { timeout: 30000 });
  check('ask: music made with every check passing', /6\/6 checks passed/.test(await M.getByTestId('pm-result').innerText()), (await M.getByTestId('pm-checks').innerText()).slice(0, 300));
  const mid = await head(await M.getByTestId('pm-dl-mid').getAttribute('href')); check('ask: MIDI downloads (MThd)', mid.s === 200 && String.fromCharCode(...mid.h) === 'MThd');
  // document → made right here
  const dr = await ask('write a word document about my trading rules'); check('ask: Word request routed to documents', /document/i.test(dr));
  await A().getByTestId('ask-doc').waitFor({ timeout: 60000 }); const docx = await head(await A().getByTestId('ask-dl-docx').getAttribute('href')); check('ask: DOCX downloads (zip container)', docx.s === 200 && docx.h[0] === 0x50 && docx.h[1] === 0x4b, `${docx.n} bytes`);
  check('ask: with no AI model the document says so plainly', /No AI model answered/.test(await A().getByTestId('ask-doc').innerText()));
  // app → Prime Builder (auto-start)
  const br = await ask('Build a simple trading journal app'); check('ask: app routed to the builder', /Builder/.test(br));
  const B = page.getByTestId('prime-builder'); await B.getByTestId('pb-result').waitFor({ timeout: 180000 }); const sc = await B.getByTestId('pb-score').innerText(); const m = sc.match(/(\d+)\/(\d+)/);
  check('ask: app built with every check passing', m && m[1] === m[2], sc);
  // question that can become a tool → answer attempt + the tool is built automatically
  await ask('How do I calculate lot size for gold with 1% risk?');
  await page.waitForFunction(() => document.querySelector('[data-testid="ask-answer"]') || document.querySelector('[data-testid="prime-ask"] [role="alert"]'), null, { timeout: 60000 });
  await page.waitForFunction(() => /calculator for/i.test(document.querySelector('[data-testid="prime-builder"] textarea')?.value || ''), null, { timeout: 20000 }).then(() => check('ask: a calculator build starts from the question', true)).catch(() => check('ask: a calculator build starts from the question', false));
  await B.getByTestId('pb-result').waitFor({ timeout: 180000 }); await page.waitForTimeout(1500);
  const bad = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check('ask: no page errors or 5xx', bad.length === 0, bad.slice(0, 3).join(' | '));
  await shot(page, 'ask-final');
} finally { await close(); }
await finish();
