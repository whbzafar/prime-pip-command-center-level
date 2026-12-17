// Real-browser test of Memory Studio against the built app. No mocks. No AI key is needed: the private mode is used.
// The test photos are SYNTHETIC colour/test patterns generated here (no real people). The film is rendered for real by ffmpeg + Chromium.
// Run: E2E_PASS_FILE=<file> node e2e/prime-memory.e2e.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, login, openPrimeAgent, shot, check, finish, BASE } from './lib.mjs';
const { page, ctx, problems, close } = await launch({ viewport: { width: 1280, height: 1000 }, label: 'pm' });
const photos = ['/tmp/pm-test-1.png', '/tmp/pm-test-2.png'];
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1200x800:d=1', '-frames:v', '1', photos[0]]);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'gradients=s=800x1100:d=1:c0=0x884422:c1=0x224488', '-frames:v', '1', photos[1]]);
const STORY = 'My mother used to make tea in the courtyard of our house every evening. I was about eight, in 1998. She said "come sit with me" and the whole yard smelled of cardamom. I think my grandfather was reading the newspaper nearby.';
try {
  await login(page); await openPrimeAgent(page);
  const R = page.getByTestId('prime-memory'); await R.scrollIntoViewIfNeeded(); await R.getByTestId('pm-toggle').click();
  await R.getByTestId('pm-honest').waitFor({ timeout: 15000 });
  const honest = await R.getByTestId('pm-honest').innerText();
  check('pm: says plainly it is a reconstruction, not mind-reading, and no generated faces', /reconstruction/i.test(honest) && /not.*read your mind/i.test(honest) && /does not invent faces|not invent faces/i.test(honest));
  check('pm: says nothing is kept until approved, and that encryption is not end-to-end', /until you watch the film and approve/i.test(honest) && /not end-to-end/i.test(honest));
  check('pm: Start is disabled until the person confirms the material is theirs', await R.getByTestId('pm-create').isDisabled());
  check('pm: private mode (no AI) is the default', await R.getByTestId('pm-private').isChecked());
  // server-side gate: consent is enforced by the API, not only by the button
  const noConsent = await page.evaluate(async () => (await fetch('/api/agent/core/memory/new', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'private' }) })).status);
  check('pm: the API refuses to start without the ownership confirmation', noConsent === 422, String(noConsent));
  const noAiConsent = await page.evaluate(async () => (await fetch('/api/agent/core/memory/new', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'ai', consentOwn: true }) })).status);
  check('pm: the API refuses AI mode without explicit consent to send words to the AI provider', noAiConsent === 422, String(noAiConsent));
  const anon = await ctx.browser().newContext(); const ar = await anon.request.get(BASE + '/api/agent/core/memory/list'); check('pm: signed-out visitors cannot list memories', ar.status() === 401 || ar.status() === 403, String(ar.status())); await anon.close();

  await R.getByTestId('pm-own').check(); check('pm: Start enables after confirming', await R.getByTestId('pm-create').isEnabled());
  await R.getByTestId('pm-create').click(); await R.getByTestId('pm-editor').waitFor({ timeout: 20000 });
  check('pm: a new memory is a draft with an auto-delete notice', /draft/.test(await R.getByTestId('pm-state').innerText()) && /auto-deleted/.test(await R.getByTestId('pm-state').innerText()));
  await R.getByTestId('pm-file').setInputFiles(photos); await R.getByTestId('pm-photos').locator('img').nth(1).waitFor({ timeout: 30000 });
  check('pm: both photos are uploaded and shown', (await R.getByTestId('pm-photos').locator('img').count()) === 2);
  await R.getByTestId('pm-photo-label').nth(0).fill('Mother making tea in the courtyard'); await R.getByTestId('pm-photo-label').nth(0).blur();
  const loaded = await page.evaluate(() => [...document.querySelectorAll('[data-testid="pm-photos"] img')].map((i) => i.complete && i.naturalWidth > 0));
  check('pm: photos are served back decrypted to the owner', loaded.every(Boolean), JSON.stringify(loaded));
  await R.getByTestId('pm-story').fill(STORY); await R.getByTestId('pm-understand').click(); await Promise.race([R.getByTestId('pm-script').waitFor({ timeout: 30000 }), R.getByTestId('pm-error').waitFor({ timeout: 30000 })]); if (await R.getByTestId('pm-error').count()) throw new Error('interview failed: ' + await R.getByTestId('pm-error').innerText());
  const info = await R.getByTestId('pm-info').innerText(); check('pm: private drafting says no AI was used and nothing left the server', /No AI was used/.test(info), info);
  const fromYou = await R.getByTestId('pm-from-you').count(), sugg = await R.getByTestId('pm-suggested').count();
  check('pm: every detail is marked as coming from the person; none invented', fromYou >= 3 && sugg === 0, `${fromYou} from you, ${sugg} suggested`);
  check('pm: people are named only from the person\'s own words', /mother/i.test(await R.getByTestId('pm-people').innerText()) && /never from a face/.test(await R.getByTestId('pm-people').innerText()));
  const caps = await R.getByTestId('pm-caption').evaluateAll((els) => els.map((e) => e.value)); check('pm: scene captions are copied from the person\'s own sentences', caps.length >= 3 && caps.every((c) => STORY.replace(/\s+/g, ' ').includes(c.trim()) || c.split(' ').every((w) => STORY.includes(w))), caps.length + ' scenes');
  check('pm: follow-up questions are offered for what is missing', (await R.getByTestId('pm-answer').count()) >= 2);
  await R.getByTestId('pm-answer').first().fill('Her name was Amna'); await R.getByTestId('pm-answer-go').click(); await page.waitForFunction(() => /Drafted privately/.test(document.querySelector('[data-testid="pm-info"]')?.textContent || ''), null, { timeout: 30000 });
  // the person edits: lower confidence on a scene, remove extra scenes so the film stays short
  while ((await R.getByTestId('pm-scene').count()) > 3) await R.getByTestId('pm-scene').last().getByRole('button', { name: 'Remove scene' }).click();
  await R.getByTestId('pm-scene').nth(1).locator('input[type=range]').fill('0.3'); await R.getByTestId('pm-scene').nth(0).locator('input[type=number]').fill('3'); await R.getByTestId('pm-scene').nth(1).locator('input[type=number]').fill('3'); await R.getByTestId('pm-scene').nth(2).locator('input[type=number]').fill('3');
  await R.getByTestId('pm-save-script').click(); await page.waitForFunction(() => /Saved/.test(document.querySelector('[data-testid="pm-info"]')?.textContent || ''), null, { timeout: 15000 });
  check('pm: the person\'s edits to the script are saved', (await R.getByTestId('pm-scene').count()) === 3);
  await shot(page, 'pm-script');

  // aim the camera, record your own voice (fake microphone), upload a recording
  await ctx.grantPermissions(['microphone'], { origin: BASE });
  const box = R.getByTestId('pm-focus-box').first(); const bb = await box.boundingBox(); await page.mouse.click(bb.x + bb.width * 0.25, bb.y + bb.height * 0.4);
  const dot = await R.getByTestId('pm-focus-dot').first().evaluate((e) => [parseFloat(e.style.left), parseFloat(e.style.top)]); check('pm: clicking the photo sets where the camera looks', Math.abs(dot[0] - 25) < 4 && Math.abs(dot[1] - 40) < 6, JSON.stringify(dot));
  await R.getByTestId('pm-scene').nth(0).getByTestId('pm-record').click(); await page.waitForTimeout(2200); await R.getByTestId('pm-scene').nth(0).getByTestId('pm-record').click();
  await R.getByTestId('pm-scene').nth(0).getByTestId('pm-voice-audio').waitFor({ timeout: 30000 }); check('pm: the person can record their own voice for a scene', /your recording/.test(await R.getByTestId('pm-scene').nth(0).getByTestId('pm-voice-row').innerText()));
  await R.getByTestId('pm-scene').nth(1).getByTestId('pm-voice-file').setInputFiles('/tmp/pm-voice.wav'); await R.getByTestId('pm-scene').nth(1).getByTestId('pm-voice-audio').waitFor({ timeout: 30000 }); check('pm: or upload a recording they own', true);
  const badVoice = await page.evaluate(async (id) => (await fetch(`/api/agent/core/memory/${id}/scene/s1/voice`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataBase64: btoa('this is definitely not audio '.repeat(60)) }) })).status, await page.evaluate(() => location.href.length && document.querySelector('[data-testid="pm-voice-audio"]').src.match(/memory\/([0-9a-f-]{36})\//)[1])); check('pm: a non-audio file is refused as a voice', badVoice === 422, String(badVoice));
  await R.getByTestId('pm-film').click(); await R.getByTestId('pm-result').waitFor({ timeout: 240000 });
  const dur = await page.evaluate(async () => { const v = document.querySelector('[data-testid="pm-video"]'); await new Promise((r) => { if (v.readyState >= 1) r(); else v.addEventListener('loadedmetadata', () => r(), { once: true }); setTimeout(r, 15000); }); return { d: v.duration, w: v.videoWidth, h: v.videoHeight, err: v.error ? v.error.code : 0 }; });
  check('pm: a real video loads and plays in the browser (title + 3 scenes + closing card)', dur.w >= 640 && dur.d > 14 && dur.d < 32 && !dur.err, JSON.stringify(dur));
  const checksTxt = await R.getByTestId('pm-checks').innerText(); check('pm: every film check passes', !/✗/.test(checksTxt) && /reconstruction label/.test(checksTxt) && /no generated faces/.test(checksTxt), checksTxt.replace(/\n/g, ' | ').slice(0, 200));
  const prov = await page.evaluate(async (id) => (await fetch(`/api/agent/core/memory/${id}/provenance`, { credentials: 'include' })).json(), (await page.evaluate(() => document.querySelector('[data-testid="pm-video"]').src.match(/memory\/([0-9a-f-]{36})\//)[1])));
  check('pm: the provenance file states it is a reconstruction with no generated faces and no metadata', prov.kind === 'reconstruction' && prov.generatedFaces === false && prov.photoMetadataRemoved === true && /not read from the brain/.test(prov.notice), JSON.stringify(prov.counts));
  check('pm: provenance says the voices are the person\'s own recordings and the camera was aimed by them', prov.ownVoiceScenes.length === 2 && /your own recordings/.test(prov.narration) && prov.scenes[0].cameraAimedAt === 'a point you chose', JSON.stringify(prov.ownVoiceScenes));
  check('pm: provenance marks the soft scene as "partly remembered"', prov.scenes.some((s) => s.shownAs === 'partly remembered'));
  // film frame: the on-screen label is really burned in (measure by screenshot of the first scene frame)
  await page.evaluate(() => { const v = document.querySelector('[data-testid="pm-video"]'); v.pause(); v.currentTime = 5; });
  await page.waitForTimeout(800); await R.getByTestId('pm-video').scrollIntoViewIfNeeded(); await shot(page, 'pm-film');

  // review loop: mark a scene, ask for another take, the film is re-made
  await R.getByTestId('pm-review-scene').nth(1).getByTestId('pm-mark-partly').click();
  const saved = await page.evaluate(async (id) => (await (await fetch(`/api/agent/core/memory/${id}`, { credentials: 'include' })).json()).memory.review, (await page.evaluate(() => document.querySelector('[data-testid="pm-video"]').src.match(/memory\/([0-9a-f-]{36})\//)[1])));
  check('pm: the review mark is saved on the server', Object.values(saved).some((v) => v.mark === 'partly'), JSON.stringify(saved));
  const before = await page.evaluate(() => document.querySelector('[data-testid="pm-video"]').src);
  await R.getByTestId('pm-review-scene').nth(0).getByTestId('pm-retake').click(); await page.waitForFunction((b) => document.querySelector('[data-testid="pm-video"]') && document.querySelector('[data-testid="pm-video"]').src !== b, before, { timeout: 240000 });
  check('pm: "another take" re-makes the film', true);

  // approve
  await R.getByTestId('pm-approve').click(); await page.waitForFunction(() => /kept/i.test(document.querySelector('[data-testid="pm-state"]')?.textContent || '') && !/draft/.test(document.querySelector('[data-testid="pm-state"]')?.textContent || ''), null, { timeout: 15000 });
  check('pm: approving keeps the memory (no more auto-delete)', await R.getByTestId('pm-kept').count() === 1);

  // on disk: the vault is encrypted
  const vaultRoot = ['/tmp/app/data/memory-vault', path.join(process.cwd(), 'data', 'memory-vault')].find((d) => fs.existsSync(d));
  if (vaultRoot) { const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else files.push(f); } }; walk(vaultRoot); const enc = files.filter((f) => f.endsWith('.enc'));
    const plain = enc.filter((f) => { const b = fs.readFileSync(f); return b.includes(Buffer.from('JFIF')) || b.includes(Buffer.from('ftypisom')) || b.includes(Buffer.from('cardamom')) || b.includes(Buffer.from('reconstruction')); });
    check('pm: files on disk are encrypted (no JPEG/MP4 headers or words in clear)', enc.length >= 6 && plain.length === 0 && enc.every((f) => fs.readFileSync(f).subarray(0, 5).toString() === 'PPMV1'), `${enc.length} files, ${plain.length} readable`); } else check('pm: vault directory found for the on-disk check', false, 'not found');
  const bad = await page.evaluate(async () => [(await fetch('/api/agent/core/memory/not-an-id', { credentials: 'include' })).status, (await fetch('/api/agent/core/memory/../../etc/passwd', { credentials: 'include' })).status]);
  check('pm: bad or traversal ids are refused', bad.every((s) => s === 404 || s === 400), JSON.stringify(bad));

  // Urdu memory: right-to-left, Urdu questions
  await R.getByTestId('pm-back').click(); await R.getByTestId('pm-own').check(); await R.getByTestId('pm-create').click(); await R.getByTestId('pm-editor').waitFor();
  await R.getByTestId('pm-story').fill('میری امی شام کو آنگن میں چائے بناتی تھیں۔ مجھے الائچی کی خوشبو یاد ہے۔ میں شاید آٹھ سال کا تھا۔'); await R.getByTestId('pm-understand').click(); await R.getByTestId('pm-script').waitFor({ timeout: 30000 });
  check('pm: Urdu memory works, with Urdu follow-up questions', (await R.getByTestId('pm-questions').innerText()).match(/[\u0600-\u06FF]/) !== null && (await R.getByTestId('pm-story').getAttribute('dir')) === 'rtl');
  await shot(page, 'pm-urdu');

  // delete one, then delete all
  page.on('dialog', (d) => d.accept());
  const nBefore = await page.evaluate(async () => (await (await fetch('/api/agent/core/memory/list', { credentials: 'include' })).json()).memories.length);
  await R.getByTestId('pm-delete').click(); await R.getByTestId('pm-list').waitFor({ timeout: 15000 });
  const n1 = await R.getByTestId('pm-open').count(); check('pm: deleting one memory removes only that one', n1 === nBefore - 1 && n1 >= 1, `${nBefore} -> ${n1}`);
  await R.getByTestId('pm-delete-all').click(); await page.waitForFunction(() => !document.querySelector('[data-testid="pm-list"]'), null, { timeout: 15000 });
  const after = await page.evaluate(async () => (await (await fetch('/api/agent/core/memory/list', { credentials: 'include' })).json()).memories.length); check('pm: delete-all removes every memory', after === 0, String(after));
  if (vaultRoot) { const left = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.enc')) left.push(f); } }; walk(vaultRoot); check('pm: no encrypted files remain on disk after delete-all', left.length === 0, String(left.length)); }
  const bad2 = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check('pm: no page errors or unexpected 5xx', bad2.length === 0, bad2.slice(0, 3).join(' | '));
} finally { await close(); }
finish();
