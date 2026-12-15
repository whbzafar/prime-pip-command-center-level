// Real-browser test of Prime Builder against the built app: build → poll → preview → report → files → Build Studio. No mocks.
// Run: E2E_PASS_FILE=<file> node e2e/prime-builder.e2e.mjs
import { launch, login, openPrimeAgent, shot, check, finish } from './lib.mjs';

const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function run(tag, viewport, request, expectInPreview) {
  const { page, problems, close } = await launch({ viewport, label: `pb-${tag}` });
  try {
    await login(page); await openPrimeAgent(page);
    const R = page.getByTestId('prime-builder'); await R.scrollIntoViewIfNeeded(); const warmed = page.waitForResponse((r) => r.url().endsWith('/api/agent/core/warm') && r.request().method() === 'POST', { timeout: 10000 }).then((r) => r.status()).catch(() => 0); await R.getByRole('button', { name: /Prime Builder/ }).click();
    check(`${tag} pb: opening the builder starts the browser in the background`, (await warmed) === 200);
    await R.getByTestId('brain-line').waitFor({ timeout: 15000 }); check(`${tag} pb: shows which AI models are connected`, (await R.getByTestId('brain-line').innerText()).length > 10);
    check(`${tag} pb: Build is disabled with no text`, await R.getByTestId('pb-build').isDisabled());
    await R.getByTestId('pb-input').fill(request); await R.getByTestId('pb-build').click();
    await R.getByTestId('pb-steps').waitFor({ timeout: 20000 }); check(`${tag} pb: live steps appear`, true);
    await R.getByTestId('pb-result').waitFor({ timeout: 180000 });
    const score = await R.getByTestId('pb-score').innerText(); const m = score.match(/(\d+)\/(\d+)/);
    check(`${tag} pb: every check passed in the real browser`, m && m[1] === m[2] && +m[2] >= 6, score);
    const frame = page.frameLocator('[data-testid="pb-preview"]'); await frame.locator(expectInPreview).first().waitFor({ timeout: 15000 });
    check(`${tag} pb: preview renders the built project`, await frame.locator(expectInPreview).first().isVisible());
    const rep = await R.getByTestId('pb-checks').textContent(); check(`${tag} pb: report lists engine and behaviour checks`, /engine check/.test(rep) && /behaviour check/.test(rep));
    const href = await R.getByTestId('pb-zip').getAttribute('href'); const zip = await page.evaluate(async (u) => { const r = await fetch(u, { credentials: 'include' }); const b = new Uint8Array(await r.arrayBuffer()); return { s: r.status, pk: b[0] === 0x50 && b[1] === 0x4b, n: b.length }; }, href);
    check(`${tag} pb: project zip downloads and is a real zip`, zip.s === 200 && zip.pk && zip.n > 500, `${zip.s} ${zip.n} bytes`);
    const imgs = await R.locator('img').evaluateAll((xs) => xs.map((x) => x.naturalWidth)); check(`${tag} pb: test screenshots load`, imgs.length === 2 && imgs.every((w) => w > 100), JSON.stringify(imgs));
    await R.getByTestId('pb-studio').click(); await page.waitForTimeout(800); const studio = page.getByRole('button', { name: /Close/ }).last(); check(`${tag} pb: opens in the existing Build Studio`, await studio.isVisible()); await studio.click().catch(() => undefined);
    check(`${tag} pb: no sideways scroll`, (await overflowX(page)) <= 1, String(await overflowX(page)));
    await shot(page, `pb-${tag}`);
    // /api/agent/memory/sync belongs to the existing Studio memory feature, which has no storage backend in this test environment.
    const bad = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check(`${tag} pb: no page errors or 5xx`, bad.length === 0, bad.slice(0, 3).join(' | '));
  } finally { await close(); }
}
await run('desktop', { width: 1280, height: 900 }, 'build me a brick breaker game', 'canvas');
await run('mobile', { width: 390, height: 844 }, 'create an expense tracker for my trading costs', '#f');
await finish();
