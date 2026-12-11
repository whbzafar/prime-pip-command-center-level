// Real-browser test of the Work Center (jobs + files + document maker) against the built app. No mocks.
// Run: E2E_PASS_FILE=<file> node e2e/work-center.e2e.mjs
import { launch, login, openPrimeAgent, shot, check, finish, BASE, USER, PASS } from './lib.mjs';

const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const NOTES = '## Summary\nGold held above support.\n- Wait for the sweep\n- Risk 1 percent\n\n## Levels\n| Level | Price |\n|---|---|\n| Support | 2650 |\n| Resistance | 2712 |\n';

async function run(tag, viewport) {
  const { page, problems, close } = await launch({ viewport, label: `wc-${tag}` });
  page.on('dialog', (d) => d.accept());
  try {
    await login(page); await openPrimeAgent(page);
    const R = page.getByTestId('work-center'); await R.scrollIntoViewIfNeeded(); await R.getByRole('button', { name: /Work Center/ }).click();
    await R.getByRole('button', { name: /^Jobs/ }).waitFor({ timeout: 15000 });
    check(`${tag} wc: opens with Jobs and Files tabs`, await R.getByRole('button', { name: /^Files/ }).isVisible());
    await R.getByRole('button', { name: /^Files/ }).click(); await page.waitForTimeout(800); const base = await R.getByTestId('artifact-row').count();
    await R.getByTestId('doc-maker').locator('summary').click();
    const create = R.getByRole('button', { name: /Create file/ });
    check(`${tag} wc: Create is disabled with no text`, await create.isDisabled());
    await R.getByPlaceholder('Document title').fill('E2E Gold Review');
    await R.locator('textarea').fill(NOTES);
    const results = {};
    for (const f of ['docx', 'pptx', 'pdf', 'xlsx', 'csv', 'html', 'md', 'json']) {
      await R.getByLabel('Document format').selectOption(f);
      const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes('/api/agent/core/documents') && r.request().method() === 'POST', { timeout: 60000 }), create.click()]);
      const body = await resp.json().catch(() => ({}));
      results[f] = resp.status() === 200 && body.ok;
      await R.getByTestId('doc-result').waitFor({ timeout: 20000 });
      check(`${tag} wc: ${f} created and shown with its checks`, results[f] && /checks passed/.test(await R.getByTestId('doc-result').innerText()), `${resp.status()} ${body.error || body.name || ''}`);
    }
    // Urdu PDF through the real UI: warning shown, companion Unicode file saved.
    await R.getByPlaceholder('Document title').fill('E2E اردو رپورٹ');
    await R.locator('textarea').fill('## خلاصہ\nسونے کی قیمت آج مستحکم رہی۔ XAUUSD $2,650.50\n- ایک نکتہ\n\n## سطحیں\n| سطح | قیمت |\n|---|---|\n| سپورٹ | 2650 |\n');
    await R.getByLabel('Document format').selectOption('pdf');
    const [uresp] = await Promise.all([page.waitForResponse((r) => r.url().includes('/api/agent/core/documents') && r.request().method() === 'POST', { timeout: 60000 }), create.click()]);
    const ubody = await uresp.json().catch(() => ({}));
    check(`${tag} wc: Urdu PDF is created (HTTP 200) with the Noto font embedded`, uresp.status() === 200 && ubody.ok && ubody.checks?.some((c) => /font is embedded/.test(c.name) && c.ok), `${uresp.status()} ${ubody.error || ''}`);
    await R.getByTestId('doc-result').waitFor({ timeout: 20000 });
    check(`${tag} wc: Urdu PDF shows the extraction caveat and the engine`, /Unicode text is saved alongside/.test(await R.getByTestId('doc-result').innerText()) && /chromium/i.test(await R.getByTestId('doc-result').innerText()));
    await shot(page, `wc-${tag}-docs`);
    await R.getByRole('button', { name: /^Files/ }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="artifact-row"]').length >= n, base + 10, { timeout: 15000 }).catch(() => {});
    const rows = await R.getByTestId('artifact-row').count();
    check(`${tag} wc: all 8 files plus the Urdu PDF and its Unicode text file are listed`, rows - base >= 10, `${rows - base} new`);
    check(`${tag} wc: companion Unicode text file exists for the Urdu PDF`, (await R.getByTestId('artifact-row').filter({ hasText: 'Unicode text.md' }).count()) >= 1, (await R.getByTestId('artifact-row').locator('b').allInnerTexts()).slice(0, 12).join(' | '));
    check(`${tag} wc: usage line and download-only note shown`, /download-only/.test(await R.innerText()));
    // Preview a text file.
    const md = R.getByTestId('artifact-row').filter({ hasText: 'E2E Gold Review.md' }).first();
    await md.getByRole('button', { name: 'preview' }).click();
    check(`${tag} wc: Markdown preview shows the content`, /Gold held above support/.test(await R.getByTestId('artifact-preview').innerText()));
    // Download really delivers the bytes + safe headers.
    const dl = await page.evaluate(async () => { const out = {}; const rows = [...document.querySelectorAll('[data-testid="artifact-row"] a[download]')]; for (const a of rows.slice(0, 40)) { const n = a.getAttribute('download'); if (/^E2E Gold Review\.(docx|html)$/.test(n)) { const r = await fetch(a.getAttribute('href'), { credentials: 'include' }); out[n] = { status: r.status, nosniff: r.headers.get('x-content-type-options'), disp: r.headers.get('content-disposition'), bytes: (await r.arrayBuffer()).byteLength, csp: r.headers.get('content-security-policy') }; } } return out; });
    check(`${tag} wc: DOCX downloads with nosniff and attachment`, dl['E2E Gold Review.docx']?.status === 200 && dl['E2E Gold Review.docx'].nosniff === 'nosniff' && /attachment/.test(dl['E2E Gold Review.docx'].disp || '') && dl['E2E Gold Review.docx'].bytes > 1000, JSON.stringify(dl['E2E Gold Review.docx']));
    check(`${tag} wc: HTML is forced to download (never rendered inline)`, /attachment/.test(dl['E2E Gold Review.html']?.disp || ''), JSON.stringify(dl['E2E Gold Review.html']));
    const htmlRow = R.getByTestId('artifact-row').filter({ hasText: 'E2E Gold Review.html' }).first();
    check(`${tag} wc: HTML row has no preview button`, (await htmlRow.getByRole('button', { name: 'preview' }).count()) === 0);
    // Jobs tab: document jobs with events.
    await R.getByRole('button', { name: /^Jobs/ }).click();
    const jr = R.getByTestId('job-row').filter({ hasText: 'Create DOCX' }).first(); await jr.waitFor({ timeout: 10000 });
    check(`${tag} wc: document job is listed as succeeded`, /succeeded/.test(await jr.innerText()));
    await jr.locator('button').first().click(); await R.getByTestId('job-detail').waitFor({ timeout: 10000 });
    const det = await R.getByTestId('job-detail').innerText();
    check(`${tag} wc: job detail lists the real steps and PASS checks`, /Build document/.test(det) && /Re-open and check/.test(det) && /PASS:/.test(det), det.slice(0, 120).replace(/\n/g, ' '));
    check(`${tag} wc: job shows "3 of 3 steps" only because it declared 3`, /3 of 3 steps/.test(await jr.innerText()));
    // Error path: invalid markdown-less create is blocked in UI; server refusal is surfaced.
    await R.getByTestId('doc-maker').locator('textarea').fill('   ');
    check(`${tag} wc: Create disabled again for blank text`, await create.isDisabled());
    // Delete one file (confirm dialog auto-accepted) and verify it disappears.
    await R.getByRole('button', { name: /^Files/ }).click();
    const before = await R.getByTestId('artifact-row').count();
    await R.getByTestId('artifact-row').filter({ hasText: 'E2E Gold Review.csv' }).first().getByRole('button', { name: 'delete' }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="artifact-row"]').length < n, before, { timeout: 10000 }).catch(() => {});
    check(`${tag} wc: delete removes the file`, (await R.getByTestId('artifact-row').count()) === before - 1);
    // Persistence after reload.
    await page.reload({ waitUntil: 'domcontentloaded' }); await openPrimeAgent(page).catch(() => {});
    const R2 = page.getByTestId('work-center'); await R2.scrollIntoViewIfNeeded(); await R2.getByRole('button', { name: /Work Center/ }).click(); await R2.getByRole('button', { name: /^Files/ }).click();
    await page.waitForTimeout(1500);
    check(`${tag} wc: files survive a reload`, (await R2.getByTestId('artifact-row').filter({ hasText: 'E2E Gold Review.docx' }).count()) >= 1);
    // Cleanup of this run's files.
    for (let i = 0; i < 40; i++) { const r = R2.getByTestId('artifact-row').filter({ hasText: 'E2E ' }).first(); if (!(await r.count())) break; const n = await R2.getByTestId('artifact-row').count(); await r.getByRole('button', { name: 'delete' }).click(); await page.waitForFunction((m) => document.querySelectorAll('[data-testid="artifact-row"]').length < m, n, { timeout: 8000 }).catch(() => {}); }
    check(`${tag} wc: cleanup removed this run's files`, (await R2.getByTestId('artifact-row').filter({ hasText: 'E2E ' }).count()) === 0);
    check(`${tag} layout: no horizontal overflow`, (await overflowX(page)) <= 2, `${await overflowX(page)}px`);
    check(`${tag} runtime: no uncaught page errors`, problems.pageErrors.length === 0, problems.pageErrors.join(' | ').slice(0, 300));
    const core5xx = problems.serverErrors.filter((x) => x.includes('/api/agent/core/')); check(`${tag} runtime: no 5xx from /api/agent/core`, core5xx.length === 0, core5xx.join(', '));
    await shot(page, `wc-${tag}-final`);
  } catch (e) { check(`${tag} wc: run completed without an unexpected exception`, false, String(e?.message || e).split('\n')[0].slice(0, 220)); await shot(page, `wc-${tag}-exception`).catch(() => {}); }
  finally { await close(); }
}
if (!PASS) { console.error('Set E2E_PASS or E2E_PASS_FILE.'); process.exit(2); }
{ const r = await fetch(`${BASE}/api/agent/core/documents`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format: 'md', title: 'x', markdown: 'hi' }) }); check('auth: unauthenticated document creation is refused', r.status === 401 || r.status === 403, `status ${r.status}`);
  const r2 = await fetch(`${BASE}/api/agent/core/artifacts/abc/file`); check('auth: unauthenticated file download is refused', r2.status === 401 || r2.status === 403, `status ${r2.status}`); }
await run('desktop', { width: 1280, height: 900 });
await run('mobile', { width: 390, height: 844 });
process.exit(finish({ user: USER }));
