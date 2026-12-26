#!/usr/bin/env node
/*
 * PRIME COMPANION — lets Prime Agent work on THIS computer, only where you allow it.
 *
 *   First run (pair):   node prime-companion.mjs --server https://primepipfx.site --code ABCD2345 --allow "C:\Users\You\Documents\Prime"
 *   Later runs:         node prime-companion.mjs
 *   Options:            --allow <folder>   (repeatable; the ONLY places it may touch)
 *                       --name "My laptop"  --allow-shell (lets Prime run terminal commands, each one asked first)
 *                       --forget           (delete the saved pairing and stop)
 *
 * Safety: listing, reading and searching inside allowed folders happen automatically. Everything that changes or opens
 * something (write, move, copy, delete, open a file or website, browser automation, screenshot, run a command) is shown
 * here and runs only if you type "y". Deleted files go to <folder>/.prime-trash unless a permanent delete was asked for
 * and you confirmed it. Every action is written to ~/.prime-companion.log. Ctrl+C stops it immediately.
 * Prime Drive (Windows): with prime-drive.mjs and prime-hands.ps1 in the same folder, Prime can see your screen and use the mouse and
 * keyboard during a session you allow here, for at most 10 minutes. Moving the mouse or pressing a key stops it.
 * Requires Node.js 18 or newer. Browser automation additionally needs:  npm install playwright-core  (uses your Chrome).
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { execFile, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const VERSION = '1.1.0';
const HOME = os.homedir();
const CONF = path.join(HOME, '.prime-companion.json');
const LOG = path.join(HOME, '.prime-companion.log');
const READ_ONLY = new Set(['list', 'stat', 'read', 'search']);

// ---------- folder sandbox ----------
export const expand = (p) => (p === '~' ? HOME : p.startsWith('~/') || p.startsWith('~\\') ? path.join(HOME, p.slice(2)) : p);
/** Real path of p, or of its nearest existing parent joined with the rest (for files that do not exist yet). */
export function realish(p) {
  let cur = path.resolve(expand(p)); const rest = [];
  for (;;) { try { return path.join(fs.realpathSync.native(cur), ...rest.reverse()); } catch { const up = path.dirname(cur); if (up === cur) return path.resolve(expand(p)); rest.push(path.basename(cur)); cur = up; } }
}
const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
/** Returns the absolute real path if it is inside one of the allowed roots, otherwise throws. Symlinks cannot escape. */
export function inside(roots, p) {
  if (typeof p !== 'string' || !p || p.includes('\0')) throw new Error('A path is required.');
  const target = realish(path.isAbsolute(expand(p)) ? expand(p) : path.join(roots[0] || '.', p));
  for (const r of roots) { const rr = realish(r); const rel = path.relative(norm(rr), norm(target)); if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) return target; }
  throw new Error(`"${p}" is outside the folders you allowed (${roots.join(', ')}).`);
}

// ---------- helpers ----------
const log = (line) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`, { mode: 0o600 }); } catch { /* logging must not stop work */ } };
const run = (cmd, args, opts = {}) => new Promise((res, rej) => execFile(cmd, args, { timeout: 30_000, windowsHide: true, ...opts }, (e, so, se) => (e ? rej(new Error((se || e.message).toString().slice(0, 400))) : res(String(so)))));
function openWithSystem(target) {
  if (process.platform === 'win32') return /^https?:/i.test(target) ? run('rundll32', ['url.dll,FileProtocolHandler', target]) : run('explorer.exe', [target]).catch(() => undefined);
  if (process.platform === 'darwin') return run('open', [target]); return run('xdg-open', [target]);
}
async function walk(dir, q, out, depth = 0) {
  if (depth > 8 || out.length >= 200) return; let entries = []; try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) { if (out.length >= 200) return; if (e.name === 'node_modules' || e.name === '.git' || e.name === '.prime-trash') continue; const f = path.join(dir, e.name); if (e.name.toLowerCase().includes(q)) out.push({ path: f, type: e.isDirectory() ? 'folder' : 'file' }); if (e.isDirectory() && !e.isSymbolicLink()) await walk(f, q, out, depth + 1); }
}
const describe = (c) => {
  const a = c.args || {};
  switch (c.action) {
    case 'write': return `WRITE ${String(a.content || '').length} characters to ${a.path}`; case 'mkdir': return `CREATE FOLDER ${a.path}`;
    case 'move': return `MOVE ${a.from} -> ${a.to}`; case 'copy': return `COPY ${a.from} -> ${a.to}`;
    case 'delete': return a.permanent ? `PERMANENTLY DELETE ${a.path} (cannot be undone)` : `DELETE ${a.path} (moved to .prime-trash, recoverable)`;
    case 'open_file': return `OPEN ${a.path} with its default app`; case 'open_url': return `OPEN WEBSITE ${a.url}`;
    case 'browse': return `CONTROL A BROWSER at ${a.url} (${(a.steps || []).length} steps: ${(a.steps || []).map((s) => s.do).join(', ')})`;
    case 'run': return `RUN COMMAND: ${a.command}`; case 'screenshot': return 'TAKE A SCREENSHOT of your screen';
    default: return `${c.action} ${JSON.stringify(a).slice(0, 200)}`;
  }
};

// ---------- confirmation on this computer ----------
let rl = null; let stdinClosed = false; const queue = []; // with no keyboard attached, every change is declined
function ask(question) {
  return new Promise((resolve) => {
    queue.push({ question, resolve });
    if (queue.length === 1) next();
    function next() { const it = queue[0]; if (!it) return; if (!rl) { rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.on('close', () => { stdinClosed = true; while (queue.length) queue.shift().resolve(false); }); } if (stdinClosed) { queue.shift(); it.resolve(false); return next(); } rl.question(it.question, (ans) => { queue.shift(); it.resolve(/^y(es)?$/i.test(String(ans).trim())); next(); }); }
  });
}

// ---------- Prime Drive (optional files next to this one) ----------
let drive = null; const HERE = path.dirname(fileURLToPath(import.meta.url));
const canDrive = () => process.platform === 'win32' && ['prime-drive.mjs', 'prime-hands.ps1'].every((f) => fs.existsSync(path.join(HERE, f)));
// Only fixed application binaries. Never interpret a model-supplied path or arguments.
export function launchTarget(goal) {
  const names = {'open google chrome':'chrome','open chrome':'chrome','open notepad':'notepad','open calculator':'calc','open paint':'mspaint'};
  const key=String(goal).trim().toLowerCase();
  return Object.hasOwn(names,key)?names[key]:null;
}
let pendingApp=null;
async function launchApp(goal,confirm,runId){
  const app=launchTarget(goal);
  if(!app||process.platform!=='win32')throw Error('Unsupported desktop launch.');
  const candidates=app==='chrome'
    ? [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(dir=>path.join(dir,'Google','Chrome','Application','chrome.exe'))
    : [path.join(process.env.SystemRoot||'C:\\Windows','System32',app+'.exe')];
  const file=candidates.find(f=>path.isAbsolute(f)&&fs.existsSync(f));
  if(!file)throw Error('Application not found on this Windows PC.');
  if(!await confirm('[Prime] '+goal+' on this PC? (y/N) '))return {declined:true};
  pendingApp={file,runId,until:Date.now()+15000};
  return {approved:true};
}
function executeLaunch(runId){
  const ticket=pendingApp;pendingApp=null;
  if(!ticket||!runId||ticket.runId!==runId||ticket.until<Date.now())throw Error('Expired application approval.');
  return new Promise((resolve,reject)=>{
    const child=spawn(ticket.file,[],{shell:false,detached:true,stdio:'ignore'});
    child.once('error',reject);
    child.once('spawn',()=>{child.unref();resolve({launched:true})});
  });
}
async function driving(c) {
  if (!canDrive()) throw new Error('Screen control needs Windows and the files prime-drive.mjs and prime-hands.ps1 in the same folder as this program.');
  if (!drive) { const { DriveSession } = await import('./prime-drive.mjs'); drive = new DriveSession({ confirm: ask, log }); }
  if (c.action === 'drive_start') return drive.start(c.args || {}); if (c.action === 'drive_look') return drive.look(); if (c.action === 'drive_act') return drive.act(c.args || {}); return drive.stop('stopped from Prime Agent');
}

// ---------- actions ----------
export async function perform(c, cfg, confirm = ask) {
  const a = c.args || {}; const roots = cfg.roots;
  if(c.action==='drive_start' && a.launch===true)return launchApp(a.goal,confirm,a.runId);
  if(c.action==='drive_act'&&a.launch===true)return executeLaunch(a.runId);
  if(c.action==='drive_stop')pendingApp=null;
  if (String(c.action).startsWith('drive_')) return driving(c); // asks for the whole session, then checks every single step
  if (!READ_ONLY.has(c.action)) {
    if (c.action === 'run' && !cfg.allowShell) throw new Error('Terminal commands are switched off on this computer. Start the companion with --allow-shell to allow them (each one is still asked).');
    const ok = await confirm(`\n[Prime Agent] wants to: ${describe(c)}\nAllow? (y/N) `); log(`${ok ? 'ALLOWED' : 'DECLINED'} ${describe(c)}`); if (!ok) return { declined: true };
  } else log(`READ ${c.action} ${a.path || ''} ${a.query || ''}`);
  switch (c.action) {
    case 'list': { const p = inside(roots, a.path); const es = await fsp.readdir(p, { withFileTypes: true }); const out = []; for (const e of es.slice(0, 500)) { let st = null; try { st = await fsp.stat(path.join(p, e.name)); } catch { /* broken link */ } out.push({ name: e.name, type: e.isDirectory() ? 'folder' : 'file', size: st?.size ?? null, modified: st?.mtime?.toISOString() ?? null }); } return { path: p, entries: out, truncated: es.length > 500 }; }
    case 'stat': { const p = inside(roots, a.path); const st = await fsp.stat(p); return { path: p, type: st.isDirectory() ? 'folder' : 'file', size: st.size, modified: st.mtime.toISOString() }; }
    case 'read': { const p = inside(roots, a.path); const st = await fsp.stat(p); if (st.isDirectory()) throw new Error('That is a folder; use list.'); if (st.size > 2_000_000) throw new Error(`The file is ${st.size} bytes; the limit is 2 MB.`); const b = await fsp.readFile(p); return b.includes(0) ? { path: p, encoding: 'base64', content: b.toString('base64'), size: st.size } : { path: p, encoding: 'utf8', content: b.toString('utf8'), size: st.size }; }
    case 'search': { const p = inside(roots, a.path); const out = []; await walk(p, String(a.query).toLowerCase(), out); return { path: p, query: a.query, matches: out, truncated: out.length >= 200 }; }
    case 'write': { const p = inside(roots, a.path); await fsp.mkdir(path.dirname(p), { recursive: true }); await fsp.writeFile(p, String(a.content)); return { path: p, bytes: Buffer.byteLength(String(a.content)) }; }
    case 'mkdir': { const p = inside(roots, a.path); await fsp.mkdir(p, { recursive: true }); return { path: p }; }
    case 'move': { const f = inside(roots, a.from), t = inside(roots, a.to); if (fs.existsSync(t)) throw new Error('The destination already exists; nothing was overwritten.'); await fsp.mkdir(path.dirname(t), { recursive: true }); await fsp.rename(f, t); return { from: f, to: t }; }
    case 'copy': { const f = inside(roots, a.from), t = inside(roots, a.to); if (fs.existsSync(t)) throw new Error('The destination already exists; nothing was overwritten.'); await fsp.mkdir(path.dirname(t), { recursive: true }); await fsp.cp(f, t, { recursive: true, errorOnExist: true, force: false }); return { from: f, to: t }; }
    case 'delete': {
      const p = inside(roots, a.path); if (roots.some((r) => norm(realish(r)) === norm(p))) throw new Error('An allowed folder itself cannot be deleted.');
      if (a.permanent === true) { await fsp.rm(p, { recursive: true, force: false }); return { path: p, permanent: true }; }
      const root = roots.map(realish).find((r) => { const rel = path.relative(norm(r), norm(p)); return !rel.startsWith('..') && !path.isAbsolute(rel); }) || realish(roots[0]);
      const trash = path.join(root, '.prime-trash'); await fsp.mkdir(trash, { recursive: true }); const dest = path.join(trash, `${new Date().toISOString().replace(/[:.]/g, '-')}-${path.basename(p)}`); await fsp.rename(p, dest); return { path: p, movedTo: dest, permanent: false };
    }
    case 'open_file': { const p = inside(roots, a.path); await openWithSystem(p); return { opened: p }; }
    case 'open_url': { const u = new URL(String(a.url)); if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) links can be opened.'); await openWithSystem(u.toString()); return { opened: u.toString() }; }
    case 'browse': return browse(a);
    case 'run': { const cwd = realish(roots[0]); return new Promise((res) => { const ch = spawn(String(a.command), { shell: true, cwd, windowsHide: true }); let out = '', err = ''; const cap = (s, d) => (s.length < 100_000 ? s + d : s); ch.stdout.on('data', (d) => { out = cap(out, d.toString()); }); ch.stderr.on('data', (d) => { err = cap(err, d.toString()); }); const t = setTimeout(() => ch.kill(), 120_000); ch.on('close', (code) => { clearTimeout(t); res({ command: a.command, cwd, exitCode: code, stdout: out.slice(0, 100_000), stderr: err.slice(0, 50_000) }); }); }); }
    case 'screenshot': {
      const f = path.join(os.tmpdir(), `prime-shot-${Date.now()}.jpg`);
      try {
        if (process.platform === 'darwin') await run('screencapture', ['-x', '-t', 'jpg', f]);
        else if (process.platform === 'win32') await run('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $i.Save('${f.replace(/'/g, "''")}',[System.Drawing.Imaging.ImageFormat]::Jpeg)`]);
        else { try { await run('gnome-screenshot', ['-f', f]); } catch { await run('import', ['-window', 'root', f]); } }
        const b = await fsp.readFile(f); if (b.length > 2_500_000) throw new Error('The screenshot is larger than 2.5 MB.'); return { mime: 'image/jpeg', base64: b.toString('base64'), bytes: b.length };
      } finally { fsp.unlink(f).catch(() => undefined); }
    }
    default: throw new Error(`Unknown action ${c.action}.`);
  }
}

/** Real browser automation in your own Chrome (separate profile), visible on screen. Never types into password fields. */
async function browse(a) {
  let pw; const req = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), 'x.js'));
  try { pw = req('playwright-core'); } catch { try { pw = createRequire(path.join(process.cwd(), 'x.js'))('playwright-core'); } catch { throw new Error('Browser automation needs one extra package. In this folder run:  npm install playwright-core   then start the companion again.'); } }
  const profile = path.join(HOME, '.prime-companion-browser'); const ctx = await pw.chromium.launchPersistentContext(profile, { channel: 'chrome', headless: false, viewport: null }).catch(() => pw.chromium.launchPersistentContext(profile, { channel: 'msedge', headless: false, viewport: null }));
  const page = ctx.pages()[0] || await ctx.newPage(); const results = [];
  try {
    await page.goto(String(a.url), { waitUntil: 'domcontentloaded', timeout: 45_000 });
    for (const s of (a.steps || []).slice(0, 30)) {
      const loc = s.selector ? page.locator(String(s.selector)).first() : s.text ? page.getByText(String(s.text), { exact: false }).first() : null;
      if (s.do === 'click' && loc) { await loc.click({ timeout: 15_000 }); results.push({ do: 'click', ok: true }); }
      else if (s.do === 'fill' && loc) { if ((await loc.getAttribute('type').catch(() => null)) === 'password') throw new Error('Prime Agent does not type passwords. Enter it yourself in the browser window.'); await loc.fill(String(s.value ?? ''), { timeout: 15_000 }); results.push({ do: 'fill', ok: true }); }
      else if (s.do === 'press') { await page.keyboard.press(String(s.key || 'Enter')); results.push({ do: 'press', ok: true }); }
      else if (s.do === 'wait') { await page.waitForTimeout(Math.min(15_000, Number(s.ms) || 1000)); results.push({ do: 'wait', ok: true }); }
      else if (s.do === 'goto') { await page.goto(String(s.url), { waitUntil: 'domcontentloaded', timeout: 45_000 }); results.push({ do: 'goto', ok: true }); }
      else if (s.do === 'text') { const t = loc ? await loc.innerText({ timeout: 15_000 }) : await page.locator('body').innerText(); results.push({ do: 'text', ok: true, text: t.slice(0, 20_000) }); }
      else throw new Error(`Unknown browser step: ${JSON.stringify(s).slice(0, 80)}`);
    }
    const shot = await page.screenshot({ type: 'jpeg', quality: 60 }); return { url: page.url(), title: await page.title(), steps: results, screenshot: { mime: 'image/jpeg', base64: shot.toString('base64') } };
  } finally { await ctx.close().catch(() => undefined); }
}

// ---------- main loop ----------
function parseArgs(argv) { const o = { allow: [] }; for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k === '--allow') o.allow.push(argv[++i]); else if (k === '--server') o.server = argv[++i]; else if (k === '--code') o.code = argv[++i]; else if (k === '--name') o.name = argv[++i]; else if (k === '--allow-shell') o.allowShell = true; else if (k === '--forget') o.forget = true; else if (k === '--config') o.config = argv[++i]; } return o; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const o = parseArgs(process.argv.slice(2)); const guided = process.argv.includes('--guided'); const confPath = guided ? path.join(HOME,'.prime-drive.json') : o.config || CONF;
  if (Number(process.versions.node.split('.')[0]) < 18) { console.error('Prime Companion needs Node.js 18 or newer: https://nodejs.org'); process.exit(1); }
  if (o.forget) { try { fs.unlinkSync(confPath); } catch { /* none */ } console.log('Pairing forgotten.'); return; }
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(confPath, 'utf8')); } catch { /* first run */ }
  if (guided) {
    o.server = 'https://primepipfx.site';
    o.allowShell = false;
    o.allow = [path.join(HOME,'Prime Workspace')];
    if (cfg.server !== o.server) cfg = {};
    console.log('Prime Windows • primepipfx.site • Ctrl+C disconnects. Only enter a code from your own owner account.');
    if (!cfg.token) {
      const prompt = readline.createInterface({input:process.stdin, output:process.stdout});
      o.code = (await new Promise(resolve=>prompt.question('Pairing code: ',resolve))).trim().toUpperCase();
      prompt.close();
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(o.code)) throw Error('Expected the eight characters from Device controls.');
    } else o.code = undefined;
    fs.mkdirSync(o.allow[0],{recursive:true,mode:0o700});
  }
  const server = String(o.server || cfg.server || '').replace(/\/+$/, ''); if (!/^https?:\/\//.test(server)) { console.error('Give the Prime Agent address with --server, e.g. --server https://primepipfx.site'); process.exit(1); }
  const roots = (o.allow.length ? o.allow : cfg.roots || []).map((r) => path.resolve(expand(r)));
  if (!roots.length) { console.error('Allow at least one folder with --allow "<folder>". Prime Agent can only work inside folders you allow.'); process.exit(1); }
  for (const r of roots) if (!fs.existsSync(r) || !fs.statSync(r).isDirectory()) { console.error(`Allowed folder does not exist: ${r}`); process.exit(1); }
  if (roots.some((r) => path.resolve(r) === path.parse(r).root || path.resolve(r) === HOME)) console.log('Warning: you allowed a whole drive or your entire home folder. Prime Agent can read anything in it. A dedicated folder is safer.');
  const allowShell = !!(o.allowShell ?? cfg.allowShell);
  const capabilities = ['files', 'open', 'screenshot', ...(allowShell ? ['shell'] : []), ...(canDrive() ? ['drive','launch-v1'] : [])]; try { createRequire(path.join(process.cwd(), 'x.js')).resolve('playwright-core'); capabilities.push('browser'); } catch { try { createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), 'x.js')).resolve('playwright-core'); capabilities.push('browser'); } catch { /* optional */ } }
  const api = async (p, method = 'GET', body, token = cfg.token) => { const r = await fetch(`${server}/api/agent/core/companion${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(40_000) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) { const e = new Error(j.error || `HTTP ${r.status}`); e.status = r.status; throw e; } return j; };
  if (o.code) {
    const j = await api('/claim', 'POST', { code: o.code, name: o.name || os.hostname(), platform: `${process.platform}/${process.arch}`, roots, capabilities, version: VERSION }, null);
    cfg = { server, token: j.token, deviceId: j.deviceId, roots, allowShell }; fs.writeFileSync(confPath, JSON.stringify(cfg, null, 2), { mode: 0o600 }); console.log('Paired with Prime Agent.');
  }
  if (!cfg.token) { console.error('Not paired yet. In Prime Agent open "My Computer", create a pairing code, then run with --code <CODE>.'); process.exit(1); }
  cfg = { ...cfg, server, roots, allowShell };
  console.log(`Prime Companion ${VERSION} is running. Allowed folders:\n  ${roots.join('\n  ')}\nTerminal commands: ${allowShell ? 'allowed (each asked first)' : 'off'}. Press Ctrl+C to stop.`);
  log(`START roots=${roots.join('|')} shell=${allowShell}`); let backoff = 1000; let first = true;
  process.on('SIGINT', () => { log('STOP (Ctrl+C)'); console.log('\nStopped.'); process.exit(0); });
  for (;;) {
    try {
      const j = await api(`/next${first ? '?hello=1' : ''}`, first ? 'POST' : 'GET', first ? { roots, capabilities } : undefined); first = false; backoff = 1000;
      for (const c of j.commands || []) {
        let body; try { const r = await perform(c, cfg); body = r && r.declined ? { declined: true } : { ok: true, result: r }; } catch (e) { body = { ok: false, error: String(e?.message || e).slice(0, 500) }; log(`FAILED ${c.action}: ${body.error}`); }
        await api(`/result/${c.id}`, 'POST', body).catch((e) => log(`could not report ${c.id}: ${e.message}`));
      }
    } catch (e) {
      if (e.status === 401 || e.status === 403) { if (guided && e.status === 401) { fs.renameSync(confPath,confPath+'.revoked-'+Date.now()); console.error('Reopen Start Prime to pair again.'); } console.error(`Prime Agent refused this companion: ${e.message}`); log(`REFUSED ${e.message}`); process.exit(2); }
      await sleep(backoff); backoff = Math.min(30_000, backoff * 2);
    }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e?.message || e); process.exit(1); });
