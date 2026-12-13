// Real end-to-end test of computer control: the UI pairs a REAL companion process (public/companion/prime-companion.mjs)
// running against a temporary folder, then lists, reads, declines a change and approves a delete — answering the
// companion's own prompt through its stdin, exactly as a person would type "y" or "n". No mocks.
// Run: E2E_PASS_FILE=<file> node e2e/prime-computer.e2e.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn } from 'child_process';
import { launch, login, openPrimeAgent, shot, check, finish, BASE } from './lib.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prime-e2e-root-')); fs.writeFileSync(path.join(root, 'notes.txt'), 'Gold support 2650, resistance 2712'); fs.writeFileSync(path.join(root, 'old.txt'), 'remove me'); fs.writeFileSync(path.join(root, 'keep.txt'), 'keep me');
const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'prime-e2e-out-')); fs.writeFileSync(path.join(outside, 'secret.txt'), 'must not leak');
const conf = path.join(os.tmpdir(), `prime-e2e-conf-${Date.now()}.json`);
const { page, problems, close } = await launch({ viewport: { width: 1280, height: 900 }, label: 'pc' }); page.on('dialog', (d) => d.accept());
let comp; let out = ''; let exitCode = null;
const waitOut = async (re, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(out)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const ask = async (instruction) => { const R = page.getByTestId('prime-computer'); await R.getByTestId('pc-input').fill(instruction); await R.getByTestId('pc-plan').click(); await R.getByTestId('pc-plan-box').waitFor({ timeout: 30000 }); return R.getByTestId('pc-plan-box').innerText(); };
try {
  await login(page); await openPrimeAgent(page);
  const R = page.getByTestId('prime-computer'); await R.scrollIntoViewIfNeeded(); await R.getByRole('button', { name: /My Computer/ }).click();
  await R.getByTestId('pc-pair-btn').click(); await R.getByTestId('pc-code').waitFor(); const code = (await R.getByTestId('pc-code').innerText()).trim();
  check('pc: shows a one-time pairing code and the exact command', /^[A-Z2-9]{8}$/.test(code) && (await R.getByTestId('pc-cmd').innerText()).includes(code), code);
  comp = spawn(process.execPath, ['public/companion/prime-companion.mjs', '--server', BASE, '--code', code, '--allow', root, '--config', conf, '--name', 'E2E Laptop'], { stdio: ['pipe', 'pipe', 'pipe'] });
  comp.stdout.on('data', (d) => { out += d; }); comp.stderr.on('data', (d) => { out += d; }); comp.on('exit', (c) => { exitCode = c; });
  check('pc: real companion pairs and starts', await waitOut(/Prime Companion .* is running/), out.slice(0, 200));
  check('pc: token saved privately (mode 600)', (fs.statSync(conf).mode & 0o077) === 0);
  await R.getByTestId('pc-device').waitFor({ timeout: 20000 }); await page.waitForFunction(() => /online/.test(document.querySelector('[data-testid="pc-online"]')?.textContent || ''), null, { timeout: 20000 });
  check('pc: computer appears online with its allowed folder', (await R.getByTestId('pc-device').innerText()).includes(path.basename(root)));
  // 1. list (read-only: runs without asking)
  let plan = await ask(`List "${root}"`); check('pc: plan shown before anything runs', /list/.test(plan));
  await R.getByTestId('pc-send').click(); await R.getByTestId('pc-entries').first().waitFor({ timeout: 20000 });
  check('pc: listing runs without asking and shows real files', /notes\.txt/.test(await R.getByTestId('pc-entries').first().innerText()) && !/Allow\?/.test(out));
  // 2. read
  await ask(`read "${path.join(root, 'notes.txt')}"`); await R.getByTestId('pc-send').click(); await R.getByTestId('pc-file').first().waitFor({ timeout: 20000 });
  check('pc: reads a real file', /resistance 2712/.test(await R.getByTestId('pc-file').first().innerText()));
  // 3. outside the allowed folder is refused by the companion itself
  await ask(`read "${path.join(outside, 'secret.txt')}"`); await R.getByTestId('pc-send').click(); await page.waitForFunction(() => /outside the folders you allowed/.test(document.querySelector('[data-testid="pc-runs"]')?.textContent || ''), null, { timeout: 20000 });
  check('pc: a file outside the allowed folder is refused', !(await R.getByTestId('pc-runs').innerText()).includes('must not leak'));
  // 4. delete, declined on the computer
  plan = await ask(`delete "${path.join(root, 'keep.txt')}"`); check('pc: delete is marked as asking you', /asks you/.test(plan));
  await R.getByTestId('pc-send').click(); check('pc: the companion asks on the computer', await waitOut(/wants to: DELETE .*keep\.txt[\s\S]*Allow\? \(y\/N\)/));
  comp.stdin.write('n\n'); await page.waitForFunction(() => /declined this on the computer/.test(document.querySelector('[data-testid="pc-runs"]')?.textContent || ''), null, { timeout: 20000 });
  check('pc: declining keeps the file', fs.existsSync(path.join(root, 'keep.txt')));
  // 5. delete, approved → recoverable trash
  out = ''; await ask(`delete "${path.join(root, 'old.txt')}"`); await R.getByTestId('pc-send').click(); await waitOut(/Allow\? \(y\/N\)/); comp.stdin.write('y\n');
  await page.waitForFunction(() => /movedTo/.test(document.querySelector('[data-testid="pc-runs"]')?.textContent || ''), null, { timeout: 20000 });
  const trash = path.join(root, '.prime-trash'); check('pc: approved delete moves the file to recoverable trash', !fs.existsSync(path.join(root, 'old.txt')) && fs.readdirSync(trash).some((f) => f.endsWith('old.txt')));
  check('pc: every action is logged on the computer', /DECLINED DELETE[\s\S]*ALLOWED DELETE/.test(fs.readFileSync(path.join(os.homedir(), '.prime-companion.log'), 'utf8')));
  await shot(page, 'pc-desktop');
  // 6. disconnect → companion is refused and stops
  await R.getByRole('button', { name: 'Disconnect' }).click(); await R.getByTestId('pc-device').waitFor({ state: 'detached', timeout: 20000 }).catch(() => undefined);
  for (let i = 0; i < 80 && exitCode === null; i++) await new Promise((r) => setTimeout(r, 500)); const exited = exitCode === 2;
  check('pc: Disconnect cuts the companion off immediately', exited, out.slice(-160));
  const bad = [...problems.pageErrors, ...problems.serverErrors].filter((x) => !/\/api\/agent\/memory\/sync/.test(x)); check('pc: no page errors or 5xx', bad.length === 0, bad.slice(0, 3).join(' | '));
} finally { try { comp?.kill(); } catch { /* gone */ } try { fs.unlinkSync(conf); } catch { /* none */ } await close(); }
await finish();
