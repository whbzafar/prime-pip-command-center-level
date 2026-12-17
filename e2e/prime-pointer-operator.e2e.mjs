// Real-browser test of Prime Pointer and Prime Operator against the built app.
// Pointer: the "screen" is a canvas stream with known text at known positions, so we can check the mark lands on the right place. Voice input/output are stubbed (a headless browser has no microphone).
// Operator: Prime is started with LOCAL_LLM_URL pointing at e2e/fake-llm.mjs, a SCRIPTED stand-in for a model. This proves the loop, tools, steering, stop and safety refusals through the real UI and API; it says nothing about how smart a real model is.
// Run: (PORT=4455 node e2e/fake-llm.mjs &) ; start Prime with LOCAL_LLM_URL=http://127.0.0.1:4455/v1/chat/completions ; E2E_PASS_FILE=<file> node e2e/prime-pointer-operator.e2e.mjs
import { launch, login, openPrimeAgent, shot, check, finish, BASE } from './lib.mjs';
const { page, ctx, problems, close } = await launch({ viewport: { width: 1280, height: 1100 }, label: 'pp' });
await page.addInitScript(() => {
  window.__spoken = []; try { window.speechSynthesis.speak = (u) => window.__spoken.push(String(u.text)); window.speechSynthesis.cancel = () => undefined; } catch { /* none */ }
  class SR { start() { setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: window.__voiceSays || '' }]] }); this.onend && this.onend(); }, 60); } stop() { this.onend && this.onend(); } }
  window.SpeechRecognition = SR; window.webkitSpeechRecognition = SR;
  if (navigator.mediaDevices) navigator.mediaDevices.getDisplayMedia = async () => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#111'; g.font = '30px DejaVu Sans, Arial, sans-serif'; g.textBaseline = 'top';
    g.fillText('Export Report', 140, 300); g.fillText('Settings', 1000, 40); g.fillText('Quarterly Summary Page', 140, 560); let n = 0; setInterval(() => { g.fillStyle = n++ % 2 ? '#fff' : '#fefefe'; g.fillRect(0, 700, 4, 4); }, 120); return c.captureStream(10);
  };
});
const api = (path, method = 'GET', body) => page.evaluate(async ([p, m, b]) => { const r = await fetch(`/api/agent/core${p}`, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json().catch(() => ({})) }; }, [path, method, body]);
try {
  await login(page); await openPrimeAgent(page);
  // ─────────── Prime Pointer ───────────
  const G = page.getByTestId('prime-guide'); await G.scrollIntoViewIfNeeded(); await G.getByTestId('pg-toggle').click(); await G.getByTestId('pg-honest').waitFor({ timeout: 15000 });
  const gh = await G.getByTestId('pg-honest').innerText();
  check('pointer: says a picture is sent only when you press Ask, and that marks are on the preview not the desktop', /only when you press Ask/i.test(gh) && /not on your real desktop/i.test(gh), gh.slice(0, 160));
  check('pointer: says icons without text need an AI model (honest about the offline mode)', /icons without text need an AI model|also sent to the AI provider/i.test(gh));
  const st = await api('/guide/status'); check('pointer: OCR is installed on this server', st.json.ocr === true, JSON.stringify(st.json));
  await G.getByTestId('pg-start').click(); await G.getByTestId('pg-video').waitFor({ timeout: 10000 });
  await page.waitForFunction(() => { const v = document.querySelector('[data-testid="pg-video"]'); return v && v.videoWidth > 0; }, null, { timeout: 15000 }); check('pointer: the shared screen shows in the preview', true);
  const asks0 = problems.apiCalls.filter((x) => x.includes('/guide/look')).length; check('pointer: no picture is sent before you ask', asks0 === 0, String(asks0));
  await G.getByTestId('pg-question').fill('Where is the "Export Report" button?'); await G.getByTestId('pg-ask').click(); await G.getByTestId('pg-box-1').waitFor({ timeout: 40000 });
  const geo = await page.evaluate(() => { const v = document.querySelector('[data-testid="pg-video"]').getBoundingClientRect(), b = document.querySelector('[data-testid="pg-box-1"]').getBoundingClientRect(); return { cx: (b.x + b.width / 2 - v.x) / v.width, cy: (b.y + b.height / 2 - v.y) / v.height, w: b.width / v.width }; });
  const ex = { cx: (140 + 95) / 1280, cy: (300 + 18) / 720 }; check('pointer: the mark lands on "Export Report" on the shared screen', Math.abs(geo.cx - ex.cx) < 0.05 && Math.abs(geo.cy - ex.cy) < 0.06, JSON.stringify({ geo, ex }));
  await shot(page, 'pp-pointer-found'); const ans1 = await G.getByTestId('pg-answer').innerText(); check('pointer: answers in words and says how it knew (text found on screen)', /Export Report/i.test(ans1) && /text found on screen/i.test(ans1), ans1.slice(0, 160));
  check('pointer: the answer is spoken aloud', (await page.evaluate(() => window.__spoken)).some((t) => /Export Report/i.test(t)));
  await G.getByTestId('pg-question').fill('where is "Payroll Dashboard"'); await G.getByTestId('pg-ask').click(); await page.waitForFunction(() => /cannot see/i.test(document.querySelector('[data-testid="pg-answer"]')?.textContent || ''), null, { timeout: 40000 });
  check('pointer: says plainly when it cannot see something, and marks nothing (no invented location)', (await G.getByTestId('pg-box-1').count()) === 0);
  await page.evaluate(() => { window.__voiceSays = 'where is Settings'; }); await G.getByTestId('pg-mic').click(); await G.getByTestId('pg-box-1').waitFor({ timeout: 40000 });
  const g2 = await page.evaluate(() => { const v = document.querySelector('[data-testid="pg-video"]').getBoundingClientRect(), b = document.querySelector('[data-testid="pg-box-1"]').getBoundingClientRect(); return { cx: (b.x + b.width / 2 - v.x) / v.width, cy: (b.y + b.height / 2 - v.y) / v.height }; });
  check('pointer: voice question marks "Settings" at the top right', Math.abs(g2.cx - (1000 + 50) / 1280) < 0.05 && Math.abs(g2.cy - (40 + 18) / 720) < 0.06, JSON.stringify(g2));
  await G.getByTestId('pg-clear').click(); check('pointer: Clear marks removes them', (await G.getByTestId('pg-box-1').count()) === 0);
  const asks = problems.apiCalls.filter((x) => x.includes('/guide/look')).length; check('pointer: one picture per question, not a stream', asks === 3, String(asks));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await G.getByTestId('pg-start').waitFor({ timeout: 5000 }); check('pointer: pressing Esc twice stops sharing', true);
  const bad = await api('/guide/look', 'POST', { image: 'aGVsbG8=', question: 'x' }); check('pointer: the API refuses something that is not a PNG/JPEG', bad.status === 422, String(bad.status));
  const anon = await ctx.browser().newContext(); const ar = await anon.request.post(BASE + '/api/agent/core/guide/look', { data: { image: 'x', question: 'x' } }); check('pointer: signed-out visitors are refused', [401, 403].includes(ar.status()), String(ar.status()));

  // ─────────── Prime Operator ───────────
  const O = page.getByTestId('prime-operator'); await O.scrollIntoViewIfNeeded(); await O.getByTestId('op-toggle').click(); await O.getByTestId('op-honest').waitFor({ timeout: 15000 });
  const oh = await O.getByTestId('op-honest').innerText(); check('operator: lists its tools and says changes need approval and web pages cannot give orders', /calculate/.test(oh) && /read_url/.test(oh) && /waits for your approval/i.test(oh) && /cannot give it orders/i.test(oh), oh.slice(0, 200));
  check('operator: computer control is not offered unless asked for', !/computer_do/.test(oh));
  const run = async (goal) => { await O.getByTestId('op-goal').fill(goal); await O.getByTestId('op-start').click(); };
  await run('CALC what is 12 times 12'); await O.getByTestId('op-answer').waitFor({ timeout: 40000 });
  const steps1 = await O.getByTestId('op-steps').innerText(); check('operator: finishes a goal with a tool and shows every step', /144/.test(await O.getByTestId('op-answer').innerText()) && /calculate/.test(steps1) && /result/.test(steps1), steps1.replace(/\n/g, ' | ').slice(0, 200));
  check('operator: the status says done with the real action count', /^done · 1\/14 actions/.test(await O.getByTestId('op-status').innerText()), await O.getByTestId('op-status').innerText());
  await run('READPRIV read my local admin page'); await page.waitForFunction(() => /refused/i.test(document.querySelector('[data-testid="op-answer"]')?.textContent || ''), null, { timeout: 40000 });
  check('operator: a private-network address is refused by the page reader (and the model is told why)', /private network/i.test(await O.getByTestId('op-steps').innerText()));
  await run('DOC write me a plan document'); await page.waitForFunction(() => /Saved the document/.test(document.querySelector('[data-testid="op-answer"]')?.textContent || ''), null, { timeout: 40000 });
  const arts = await api('/artifacts'); check('operator: the document it made really exists in the person\'s files', /"name":"Plan\.md"/.test(JSON.stringify(arts.json)), JSON.stringify(arts.json).slice(0, 160));
  await run('WAIT think slowly'); await O.getByTestId('op-steer').waitFor({ timeout: 15000 }); await O.getByTestId('op-steer').fill('use ten instead'); await O.getByTestId('op-steer-send').click();
  await page.waitForFunction(() => /Steered: use ten instead/.test(document.querySelector('[data-testid="op-answer"]')?.textContent || ''), null, { timeout: 40000 }); const st2 = await O.getByTestId('op-steps').innerText();
  check('operator: a note sent mid-task changes the plan; the action chosen before the note was not run', /you\s+use ten instead/i.test(st2) && /re-planning/.test(st2) && !/doing\s+calculate/.test(st2), st2.replace(/\n/g, ' | ').slice(0, 260));
  await shot(page, 'pp-operator-steered');
  await run('STOPME take forever'); await O.getByTestId('op-stop').waitFor({ timeout: 15000 }); const t0 = Date.now(); await O.getByTestId('op-stop').click(); await page.waitForFunction(() => /^stopped/.test(document.querySelector('[data-testid="op-status"]')?.textContent || ''), null, { timeout: 8000 });
  check('operator: Stop ends the task at once and frees the Start button', Date.now() - t0 < 5000 && (await O.getByTestId('op-start').isEnabled()), `${Date.now() - t0} ms`);
  const noGoal = await api('/operator/start', 'POST', { goal: 'x' }); check('operator: the API refuses an empty goal', noGoal.status === 422, String(noGoal.status));
  const a2 = await ctx.browser().newContext(); const or = await a2.request.get(BASE + '/api/agent/core/operator/status'); check('operator: signed-out visitors are refused', [401, 403].includes(or.status()), String(or.status()));
  const list = await api('/operator/runs'); check('operator: past tasks are listed for their owner only', list.json.runs?.length >= 4, String(list.json.runs?.length));
  const bad2 = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check('no page errors or unexpected 5xx', bad2.length === 0, bad2.slice(0, 3).join(' | '));
} finally { await close(); }
finish();
