// Real-browser test of Show & Build against the built app. No mocks. No AI key is needed for these paths:
// template -> Pine v6 -> lint -> backtest on a CSV that THIS TEST generates (synthetic test data, clearly not market data).
// Run: E2E_PASS_FILE=<file> node e2e/prime-show.e2e.mjs
import fs from 'node:fs';
import { launch, login, openPrimeAgent, shot, check, finish } from './lib.mjs';
const { page, problems, close } = await launch({ viewport: { width: 1280, height: 900 }, label: 'ps' });
const csvPath = '/tmp/ps-test-prices.csv';
{ let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let p = 100; const rows = ['time,open,high,low,close,volume'];
  for (let i = 0; i < 3000; i++) { const o = p; p = Math.max(5, p + (rnd() - 0.5) * 2 + Math.sin(i / 60) * 0.15); rows.push(`${new Date(Date.UTC(2023, 0, 1) + i * 3600000).toISOString()},${o.toFixed(3)},${(Math.max(o, p) + rnd()).toFixed(3)},${(Math.min(o, p) - rnd()).toFixed(3)},${p.toFixed(3)},100`); }
  fs.writeFileSync(csvPath, rows.join('\n')); }
try {
  await login(page); await openPrimeAgent(page);
  const R = page.getByTestId('prime-show'); await R.scrollIntoViewIfNeeded(); await R.getByRole('button', { name: /Show & Build/ }).click();
  await R.getByTestId('ps-templates').waitFor({ timeout: 15000 });
  check('ps: ready-made strategies are listed', (await R.getByTestId('ps-templates').getByRole('button').count()) >= 5);
  check('ps: Read stays disabled until there is something to read', await R.getByTestId('ps-read').isDisabled());
  const hasBanner = await R.getByTestId('ps-novision').count(); check('ps: honest vision notice shows when no vision model is configured (or is absent when one is)', hasBanner === 0 || /Screen reading is off/.test(await R.getByTestId('ps-novision').innerText()));
  await R.getByTestId('ps-templates').getByRole('button', { name: /EMA crossover/ }).click(); await R.getByTestId('ps-spec').waitFor();
  await R.getByTestId('ps-pine').click(); await R.getByTestId('ps-code').waitFor({ timeout: 30000 });
  const code = await R.getByTestId('ps-code').innerText();
  check('ps: Pine v6 strategy generated', /^\/\/@version=6/.test(code) && /strategy\(/.test(code) && /strategy\.exit/.test(code), code.slice(0, 80));
  check('ps: it passes the v6 checks and says TradingView did not compile it', /passes Prime v6 checks/.test(await R.getByTestId('ps-pine-result').innerText()) && /not compiled it|has not compiled/i.test(await R.getByTestId('ps-pine-result').innerText()));
  await R.getByTestId('ps-csv').setInputFiles(csvPath); await R.getByTestId('ps-bt').waitFor({ timeout: 60000 });
  const bt = await R.getByTestId('ps-bt').innerText(); check('ps: backtest shows all, in-sample and out-of-sample rows with honest notes', /All/.test(bt) && /in-sample/.test(bt) && /out-of-sample/.test(bt) && /evidence|not a forecast|forecast/i.test(bt), bt.slice(0, 200));
  await shot(page, 'ps-result');
  // a broken rule is refused with a readable reason, not a crash
  await R.getByTestId('ps-spec').fill('{"name":"x","kind":"strategy"'); await R.getByTestId('ps-pine').click(); await R.getByTestId('ps-error').waitFor(); check('ps: invalid JSON is explained', /not valid JSON/.test(await R.getByTestId('ps-error').innerText()));
  await R.getByTestId('ps-spec').fill(JSON.stringify({ name: 'NoStop', kind: 'strategy', direction: 'long', indicators: [{ id: 'e1', kind: 'ema', length: 10 }], longEntry: [{ left: { price: 'close' }, op: 'crosses_above', right: { ind: 'e1' } }] })); await R.getByTestId('ps-pine').click();
  await page.waitForFunction(() => /stop/i.test(document.querySelector('[data-testid="ps-error"]')?.textContent || ''), null, { timeout: 15000 }); check('ps: a strategy without a stop-loss is refused with the reason', true);
  // linter / upgrader
  await R.getByTestId('ps-tools').locator('summary').click(); await R.getByTestId('ps-paste').fill('//@version=4\nstudy("old", overlay=true)\nplot(sma(close, 20))\n');
  await R.getByRole('button', { name: /Upgrade to v6/ }).click(); await R.getByTestId('ps-lint-paste').waitFor({ timeout: 15000 });
  check('ps: old Pine v4 is upgraded to v6 and re-checked', /upgraded/.test(await R.getByTestId('ps-lint-paste').innerText()) && /@version=6/.test(await R.getByTestId('ps-paste').inputValue()), (await R.getByTestId('ps-lint-paste').innerText()).slice(0, 200));
  // words only read: works with a key, otherwise a plain explanation (never a crash or silent nothing)
  await R.getByTestId('ps-goal').fill('Make a simple strategy'); await R.getByTestId('ps-narr').fill('Buy when the 20 EMA crosses above the 50 EMA, stop 1.5 ATR below, target 2R. Sell on the opposite cross.'); await R.getByTestId('ps-read').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="ps-reading"]') || document.querySelector('[data-testid="ps-error"]'), null, { timeout: 120000 });
  const gotPlan = await R.getByTestId('ps-reading').count(); const msg = gotPlan ? await R.getByTestId('ps-reading').innerText() : await R.getByTestId('ps-error').innerText();
  check('ps: words-only read gives a plan, or says plainly that no AI key is set', gotPlan ? /I understood|I need more/.test(msg) : /No AI model is configured|GEMINI_API_KEY/.test(msg), msg.slice(0, 160));
  const bad = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x) && !/\/core\/show\/read/.test(x)); check('ps: no page errors or unexpected 5xx', bad.length === 0, bad.slice(0, 3).join(' | '));
} finally { await close(); }
await finish();
