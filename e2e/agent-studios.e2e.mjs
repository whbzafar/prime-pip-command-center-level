// Real-browser tests of Course Studio and Teaching Studio against the actual built app (no mocks, no stubbed network to the app).
// Run: E2E_PASS_FILE=<file with admin password> node e2e/agent-studios.e2e.mjs   (see e2e/README.md)
import { launch, login, openPrimeAgent, shot, check, finish, BASE, USER, PASS } from './lib.mjs';

const TRANSCRIPT = `[00:05] Today we look at the order block. An order block is the last opposite candle before a strong impulsive move that breaks structure.
[00:40] Liquidity is the resting orders above equal highs and below equal lows. Price often sweeps liquidity before reversing.
[01:15] A fair value gap is a three candle pattern where the wicks of candle one and candle three do not overlap, leaving an imbalance.
[02:00] Risk management means never risking more than one percent of the account on a single trade, and always placing the stop first.
[02:45] A break of structure happens when price closes beyond the previous swing high in an uptrend or the previous swing low in a downtrend.`;

const expand = async (page, title) => { const h = page.getByText(title, { exact: false }).first(); await h.scrollIntoViewIfNeeded(); await h.click(); };
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function courseStudio(page, problems, tag) {
  const R = page.getByTestId('course-studio');
  await expand(page, 'Course Studio');
  const learn = R.getByRole('button', { name: /Learn from this/i });
  await learn.waitFor({ timeout: 15000 });
  check(`${tag} course: opens and shows the no-scraping notice`, await R.getByText(/I do not scrape YouTube/i).isVisible());
  check(`${tag} course: Learn is disabled with no input`, await learn.isDisabled());
  await R.getByPlaceholder(/Paste a transcript/i).fill(TRANSCRIPT);
  check(`${tag} course: Learn stays disabled until rights are confirmed`, await learn.isDisabled());
  await R.getByPlaceholder('Course / lesson title').fill('E2E SMC basics');
  await R.getByLabel(/I have the right to use this material/i).check();
  check(`${tag} course: Learn enabled after text + rights`, await learn.isEnabled());
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes('/api/agent/core/course/ingest'), { timeout: 30000 }), learn.click()]);
  check(`${tag} course: ingest API returns 200`, resp.status() === 200, `status ${resp.status()}`);
  await R.getByText(/E2E SMC basics/).first().waitFor({ timeout: 15000 });
  const header = await R.getByText(/· \d+ words · \d+ concepts/).first().innerText();
  check(`${tag} course: shows word and concept counts`, /\d+ concepts/.test(header), header);
  check(`${tag} course: states honestly that no AI model was used (no key in this environment)`, /rule-based extraction \(no AI model used\)|AI-cleaned/.test(header), header);
  const concepts = await R.getByText(/save as draft skill/i).count();
  check(`${tag} course: concepts listed with draft-skill action`, concepts >= 1, `${concepts} concepts`);
  await shot(page, `${tag}-course-ingested`);

  await R.getByText(/save as draft skill/i).first().click();
  await R.getByText(/DRAFT note \(not a validated skill\)/i).waitFor({ timeout: 15000 }).then(() => check(`${tag} course: draft skill saved and labelled as a draft, not validated`, true), () => check(`${tag} course: draft skill saved and labelled as a draft`, false, 'note did not appear'));

  const [qr] = await Promise.all([page.waitForResponse((r) => r.url().includes('/quiz'), { timeout: 30000 }), R.getByRole('button', { name: /Quiz me/i }).click()]);
  check(`${tag} course: quiz API returns 200`, qr.status() === 200, `status ${qr.status()}`);
  const qj = await qr.json().catch(() => ({}));
  check(`${tag} course: quiz has questions`, Array.isArray(qj.questions) && qj.questions.length >= 1, `${qj.questions?.length ?? 0} questions`);
  const radios = R.locator('input[type=radio]');
  const nQ = await radios.count();
  if (nQ) {
    const groups = await page.evaluate(() => [...new Set([...document.querySelectorAll('input[type=radio]')].map((r) => r.name))].length);
    const names = await page.evaluate(() => [...new Set([...document.querySelectorAll('input[type=radio]')].map((r) => r.name))]);
    for (const n of names) await R.locator(`input[type=radio][name="${n}"]`).first().check();
    check(`${tag} course: can answer every question (${groups} groups)`, true);
    const gradeBtn = R.getByRole('button', { name: /grade|submit|check answers/i }).first();
    const [gr] = await Promise.all([page.waitForResponse((r) => r.url().includes('/grade'), { timeout: 30000 }), gradeBtn.click()]);
    check(`${tag} course: grade API returns 200`, gr.status() === 200, `status ${gr.status()}`);
    await R.getByText(/score|correct|\d+\s*\/\s*\d+|%/i).first().waitFor({ timeout: 10000 }).then(() => check(`${tag} course: a result is displayed`, true), () => check(`${tag} course: a result is displayed`, false));
  }
  await shot(page, `${tag}-course-quiz`);

  // Validation and error paths against the real server through the real UI.
  await R.getByPlaceholder(/Paste a transcript/i).fill('');
  await R.getByPlaceholder(/public web page link/i).fill('http://127.0.0.1:1/secret');
  const [er] = await Promise.all([page.waitForResponse((r) => r.url().includes('/course/ingest'), { timeout: 30000 }), learn.click()]);
  const ej = await er.json().catch(() => ({}));
  check(`${tag} course: a private/loopback URL is refused by the server (SSRF guard)`, ej.ok === false || er.status() >= 400, `status ${er.status()} ${String(ej.error || '').slice(0, 80)}`);
  await R.locator('.text-rose-300').first().waitFor({ timeout: 8000 }).then(() => check(`${tag} course: the refusal is shown to the user`, true), () => check(`${tag} course: the refusal is shown to the user`, false));
  await R.getByPlaceholder(/public web page link/i).fill('');

  // Persistence: the course must survive a full page reload and be re-openable.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await openPrimeAgent(page); await page.getByText('Agent Studio').first().waitFor({ timeout: 60000 });
  await expand(page, 'Course Studio');
  const savedList = page.getByTestId('saved-courses');
  const seen = await savedList.getByText('E2E SMC basics').first().waitFor({ timeout: 15000 }).then(() => true, () => false);
  check(`${tag} course: saved course is listed after a full page reload`, seen);
  if (seen) {
    await savedList.getByText('E2E SMC basics').first().click();
    await R.getByText(/· \d+ words · \d+ concepts/).first().waitFor({ timeout: 15000 }).then(() => check(`${tag} course: a saved course re-opens with its concepts`, true), () => check(`${tag} course: a saved course re-opens with its concepts`, false));
    const before = await savedList.getByRole('listitem').count();
    const [dr] = await Promise.all([page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/core/course/'), { timeout: 15000 }), R.getByRole('button', { name: /Delete course E2E SMC basics/i }).first().click()]);
    check(`${tag} course: delete API returns 200`, dr.status() === 200, `status ${dr.status()}`);
    await page.waitForTimeout(1500);
    const after = await savedList.getByRole('listitem').count().catch(() => 0);
    check(`${tag} course: deleting removes exactly one entry from the list`, after === before - 1, `${before} -> ${after}`);
    // leave the instance clean: remove any leftovers from earlier runs
    const all = await (await page.request.get(`${BASE}/api/agent/core/courses`)).json();
    for (const c of (all.courses || []).filter((c) => c.title === 'E2E SMC basics')) await page.request.delete(`${BASE}/api/agent/core/course/${c.id}`);
  }
}

async function teachingStudio(page, problems, tag) {
  const R = page.getByTestId('teaching-studio');
  await expand(page, 'Teaching Studio');
  const start = R.getByRole('button', { name: /Start lesson/i });
  await start.waitFor({ timeout: 15000 });
  check(`${tag} teach: Start disabled before consent is acknowledged`, await start.isDisabled());
  check(`${tag} teach: nothing is recorded until start (notice shown)`, await R.getByText(/Nothing is captured until you start/i).isVisible());
  await R.getByLabel(/Use my microphone/i).uncheck();
  check(`${tag} teach: still disabled without consent even with screen selected`, await start.isDisabled());
  await R.getByLabel(/I understand and agree/i).check();
  check(`${tag} teach: enabled after consent`, await start.isEnabled());
  await R.getByLabel(/Share my screen/i).uncheck();
  check(`${tag} teach: disabled again when neither screen nor mic is chosen`, await start.isDisabled());
  await R.getByLabel(/Share my screen/i).check();

  const [sr] = await Promise.all([page.waitForResponse((r) => r.url().includes('/teach/start'), { timeout: 30000 }), start.click()]);
  const sj = await sr.json().catch(() => ({}));
  check(`${tag} teach: start API returns ok with a lesson id`, sr.status() === 200 && sj.ok && !!sj.id, `status ${sr.status()}`);
  const rec = await R.getByText(/● Recording/).waitFor({ timeout: 15000 }).then(() => true, () => false);
  const errText = await R.locator('.text-rose-300').first().innerText().catch(() => '');
  check(`${tag} teach: capture starts (browser picker auto-accepted by test flags)`, rec, rec ? '' : `UI error: ${errText.slice(0, 100)}`);
  if (rec) {
    await page.waitForTimeout(6000);
    const frames = await R.getByText(/Screens captured:/).first().innerText();
    check(`${tag} teach: frames counter is shown`, /Screens captured:\s*\d+/.test(frames), frames.replace(/\s+/g, ' '));
    await R.getByRole('button', { name: /^Pause$/ }).click();
    check(`${tag} teach: pause shows the paused state`, await R.getByText(/⏸ Paused/).isVisible());
    await R.getByRole('button', { name: /^Resume$/ }).click();
    check(`${tag} teach: resume returns to recording`, await R.getByText(/● Recording/).isVisible());
    await shot(page, `${tag}-teach-recording`);
    const [er] = await Promise.all([page.waitForResponse((r) => r.url().includes('/end'), { timeout: 60000 }), R.getByRole('button', { name: /Stop & learn from it/i }).click()]);
    check(`${tag} teach: end API returns 200`, er.status() === 200, `status ${er.status()}`);
    await R.getByText(/What I understood|No AI model answered|I need you to clarify/i).first().waitFor({ timeout: 20000 }).then(() => check(`${tag} teach: analysis result or honest no-model notice is shown`, true), () => check(`${tag} teach: analysis result is shown`, false));
    check(`${tag} teach: no fake understanding when no model answered`, !(await R.getByText(/What I understood/i).isVisible().catch(() => false)) || (await R.getByText(/No AI model answered/i).isVisible().catch(() => false)) === false);
    await shot(page, `${tag}-teach-result`);
    const lessons = await page.request.get(`${BASE}/api/agent/core/teach/${sj.id}`);
    check(`${tag} teach: lesson is persisted server-side (GET returns it)`, lessons.status() === 200, `status ${lessons.status()}`);
    const del = await page.request.delete(`${BASE}/api/agent/core/teach/${sj.id}`);
    check(`${tag} teach: lesson data can be deleted`, del.status() === 200, `status ${del.status()}`);
    const after = await page.request.get(`${BASE}/api/agent/core/teach/${sj.id}`);
    check(`${tag} teach: deleted lesson is gone`, after.status() >= 400 || !(await after.json().catch(() => ({ ok: true }))).ok, `status ${after.status()}`);
  }
}

const run = async (label, viewport, tag) => {
  const { page, problems, close } = await launch({ label, viewport });
  try {
    await login(page); await openPrimeAgent(page);
    await page.getByText('Agent Studio').first().waitFor({ timeout: 60000 });
    check(`${tag} auth: Prime Agent opens for the signed-in owner`, true);
    await courseStudio(page, problems, tag);
    await teachingStudio(page, problems, tag);
    const ox = await overflowX(page);
    check(`${tag} layout: no horizontal overflow with both studios open`, ox <= 1, `overflow ${ox}px`);
    check(`${tag} runtime: no uncaught page errors`, problems.pageErrors.length === 0, problems.pageErrors.join(' | ').slice(0, 300));
    const core5xx = problems.serverErrors.filter((x) => x.includes('/api/agent/core/')); const other5xx = problems.serverErrors.filter((x) => !x.includes('/api/agent/core/'));
    check(`${tag} runtime: no 5xx from the studios' own endpoints (/api/agent/core)`, core5xx.length === 0, core5xx.join(', '));
    if (other5xx.length) console.log(`INFO  ${tag}: 5xx from older Agent Studio cloud-memory endpoints (not configured in this environment): ${[...new Set(other5xx)].join(', ')}`);
    await shot(page, `${tag}-final`);
  } catch (e) { check(`${tag} run completed without an unexpected exception`, false, String(e?.message || e).split('\n')[0].slice(0, 200)); await shot(page, `${tag}-exception`).catch(() => {}); }
  finally { await close(); }
};

if (!PASS) { console.error('Set E2E_PASS or E2E_PASS_FILE (the test admin password for the instance under test).'); process.exit(2); }
// Unauthenticated access must be refused (no cookies in this plain request).
{
  const r = await fetch(`${BASE}/api/agent/core/course/ingest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', text: 'y', rightsAck: true }) });
  check('auth: unauthenticated course ingest is refused', r.status === 401 || r.status === 403, `status ${r.status}`);
  const r2 = await fetch(`${BASE}/api/agent/core/teach/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  check('auth: unauthenticated teach start is refused', r2.status === 401 || r2.status === 403, `status ${r2.status}`);
}
await run('desktop', { width: 1280, height: 900 }, 'desktop');
await run('mobile', { width: 390, height: 844 }, 'mobile');
process.exit(finish({ user: USER }));
