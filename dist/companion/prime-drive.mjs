/*
 * PRIME DRIVE — lets Prime see this Windows screen and use the mouse and keyboard, only during a session you allow here.
 * The command language, the instant commands, "your input wins" and "ask before what cannot be undone" follow Freefall
 * (github.com/walidboulanouar/freefall, MIT License, Copyright (c) 2026 Freefall contributors). This is a separate, smaller implementation.
 *
 * Every rule below is enforced HERE, on your computer. The website and the AI model cannot switch them off.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

export const MAX_MINUTES = 10;
const VK = { enter: 13, tab: 9, esc: 27, escape: 27, space: 32, backspace: 8, delete: 46, home: 36, end: 35, pageup: 33, pagedown: 34, left: 37, up: 38, right: 39, down: 40, ctrl: 17, control: 17, shift: 16, alt: 18, win: 91, plus: 187, minus: 189, '=': 187, '-': 189, ',': 188, '.': 190, '/': 191 };
for (let i = 1; i <= 12; i++) VK[`f${i}`] = 111 + i; for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789') VK[c] = c.toUpperCase().charCodeAt(0);
const MOD = new Set(['ctrl', 'shift', 'alt', 'win']);

/** "Ctrl + T" → ['ctrl','t']; null when it is not a key we know. */
export function parseKeys(s) { const k = String(s || '').toLowerCase().split('+').map((x) => x.trim()).map((x) => (x === 'control' ? 'ctrl' : x === 'cmd' || x === 'windows' ? 'win' : x === 'return' ? 'enter' : x)); return k.length && k.length <= 4 && k.every((x) => VK[x]) ? k : null; }

// Programs Prime must never click or type into: this window itself, command lines, system settings, password managers and trading platforms.
const OFF_LIMITS = [
  [/^(cmd|powershell|pwsh|conhost|openconsole|windowsterminal|wt|bash|wsl|mintty|alacritty|node|code)$/i, 'command lines and code editors, because typing there runs programs'],
  [/^(regedit|taskmgr|mmc|consent|credentialuibroker|logonui|lockapp|securityhealthui|systemsettings|control)$/i, 'Windows security and system settings'],
  [/^(1password|bitwarden|keepass|keepassxc|lastpass|dashlane|protonpass|nordpass)/i, 'password managers'],
  [/^(terminal|terminal64|metatrader|metaeditor|metaeditor64|ctrader|ninjatrader)/i, 'trading platforms. You place trades yourself'],
];
const SECRET = /\b(password|passcode|passwort|pin code|one[- ]?time code|otp|cvv|cvc|security code|card number|secret key|private key|seed phrase|recovery phrase)\b|پاس ?ورڈ/i;
const MONEY = /\b(pay( now)?|payment|buy|sell|purchase|place order|new order|checkout|withdraw|deposit|transfer|send money|subscribe|upgrade plan|close position|one[- ]click trading)\b|خرید|ادائیگی/i;
const FINAL = /\b(send|submit|post|publish|share|tweet|reply|delete|remove|erase|discard|format|reset|uninstall|install|run|sign ?out|log ?out|shut ?down|restart|accept|agree|allow|authori[sz]e|confirm|merge|deploy|save changes|don'?t save|overwrite|replace|terminate|unsubscribe|leave|block)\b|بھیج|حذف|مٹا/i;
const SHELLY = /\b(powershell|pwsh|cmd(\.exe)?|mshta|wscript|cscript|rundll32|regsvr32|certutil|bitsadmin|schtasks|msiexec)\b|javascript:|data:text\/html|file:\/\//i;

/**
 * The gate. `target` is what WINDOWS says is under the pointer or has the keyboard, not what the model claims.
 * Returns { verdict: 'ok' | 'ask' | 'refuse', why }.
 */
export function judge(cmd, target = {}) {
  const w = target.window || {}, e = target.element || {}; const no = (why) => ({ verdict: 'refuse', why }), ask = (why) => ({ verdict: 'ask', why }), ok = { verdict: 'ok', why: '' };
  if (cmd.do === 'wait' || cmd.do === 'move') return ok;
  if (!w.process) return no('Windows did not say which program this is.');
  for (const [re, why] of OFF_LIMITS) if (re.test(w.process)) return no(`Prime does not use ${why}.`);
  if (/prime companion/i.test(w.title || '')) return no('Prime cannot use its own permission window.');
  // Some programs report a text box's whole content as its name; that is the person's writing, not a label.
  const field = /^(Edit|Document)$/.test(e.kind || ''); const name = field && (e.name || '').length > 60 ? '' : `${e.name || ''}`; const said = `${cmd.label || ''}`; const both = `${name} | ${said}`;
  if (cmd.do === 'scroll') return ok;
  if (cmd.do === 'type') {
    if (e.password || SECRET.test(both)) return no('Prime never types passwords, codes or card numbers. Please type it yourself.');
    if (SHELLY.test(cmd.text)) return no('That text could start a program or script.');
    if (/\n/.test(cmd.text)) return ask('type text that includes Enter, which may send it'); return ok;
  }
  if (cmd.do === 'keys') {
    const k = cmd.keys; const s = [...k].sort().join('+');
    if (k.includes('win') && k.length > 1) return no('Prime does not use Windows-key shortcuts.');
    if (['alt+f4', 'ctrl+w', 'ctrl+f4', 'alt+space', 'delete', 'delete+shift', 'ctrl+delete+shift'].includes(s)) return ask(`press ${k.join('+')}, which can close or delete something`);
    if (k.includes('enter')) { if (e.password) return no('Prime does not sign in for you.'); if (MONEY.test(both)) return no('Prime does not pay, buy, sell or move money.'); return /\b(search|address|find|filter|url)\b/i.test(name) && !SECRET.test(name) ? ok : ask(`press Enter in "${name || w.title}", which may send or submit`); }
    return ok;
  }
  // click, double, drag
  if (field && !MONEY.test(said) && !FINAL.test(said)) return ok; // putting the cursor in a text box changes nothing
  if (MONEY.test(both)) return no('Prime does not pay, buy, sell or move money. Please do that yourself.');
  if (FINAL.test(both)) return ask(`${cmd.do} "${name || said}"`);
  if (!e.known && !said) return ask(`${cmd.do} something Windows cannot name in "${w.title}"`);
  return ok;
}

const num = (v) => Number.isFinite(Number(v)) ? Number(v) : NaN;
/** Commands arrive as objects; anything unexpected is rejected. Coordinates are 0..1000 across the primary screen. */
export function cleanCommand(c) {
  if (!c || typeof c !== 'object') return null; const label = String(c.label || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120);
  const pt = (a, b) => { const x = num(c[a]), y = num(c[b]); return x >= 0 && x <= 1000 && y >= 0 && y <= 1000 ? [x, y] : null; };
  switch (c.do) {
    case 'move': case 'click': case 'double': { const p = pt('x', 'y'); return p && { do: c.do, x: p[0], y: p[1], button: ['right', 'middle'].includes(c.button) ? c.button : 'left', label }; }
    case 'drag': { const p = pt('x', 'y'), q = pt('x2', 'y2'); return p && q && { do: 'drag', x: p[0], y: p[1], x2: q[0], y2: q[1], label }; }
    case 'scroll': { const p = c.x === undefined ? [500, 500] : pt('x', 'y'); const lim = (v) => Math.max(-20, Math.min(20, Math.round(num(v) || 0))); return p && { do: 'scroll', x: p[0], y: p[1], dx: lim(c.dx), dy: lim(c.dy), label }; }
    case 'type': return typeof c.text === 'string' && c.text && c.text.length <= 2000 ? { do: 'type', text: c.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ''), label } : null;
    case 'keys': { const k = parseKeys(c.keys); return k && !k.every((x) => MOD.has(x) && x !== 'win') ? { do: 'keys', keys: k, label } : null; }
    case 'wait': return { do: 'wait', ms: Math.max(0, Math.min(5000, num(c.ms) || 500)) };
    default: return null;
  }
}
const show = (c) => c.do === 'type' ? `typed ${c.text.length} characters` : c.do === 'keys' ? `pressed ${c.keys.join('+')}` : c.do === 'wait' ? 'waited' : `${c.do}${c.label ? ` "${c.label}"` : ''}`;

/** Talks to prime-hands.ps1. */
export function windowsHands(file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prime-hands.ps1')) {
  const ch = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-STA', '-File', file], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map(); let id = 0, errors = ''; ch.stderr.on('data', (d) => { errors = (errors + d).slice(-500); });
  const end = (m) => { for (const w of waiting.values()) w.rej(new Error(m)); waiting.clear(); };
  ch.on('error', (e) => end(e.message)); ch.on('exit', () => end(`The Windows helper stopped. ${errors}`.trim())); ch.stdin.on('error', () => undefined);
  readline.createInterface({ input: ch.stdout }).on('line', (l) => { let j; try { j = JSON.parse(l); } catch { return; } const w = waiting.get(j.id); if (!w) return; waiting.delete(j.id); j.ok ? w.res(j) : w.rej(new Error(j.error)); });
  return { call: (op, args = {}) => new Promise((res, rej) => { if (ch.exitCode !== null) return rej(new Error('The Windows helper is not running.')); const n = ++id; const t = setTimeout(() => { waiting.delete(n); rej(new Error('Windows did not answer in time.')); }, 25_000); const done = (f) => (v) => { clearTimeout(t); f(v); }; waiting.set(n, { res: done(res), rej: done(rej) }); ch.stdin.write(`${JSON.stringify({ id: n, op, ...args })}\n`); }), close: () => { ch.stdin.end(); setTimeout(() => ch.kill(), 500).unref(); } };
}

export class DriveSession {
  constructor({ confirm, log = () => undefined, hands = windowsHands, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) { Object.assign(this, { confirm, log, makeHands: hands, now, wait }); this.s = null; }
  get active() { return !!this.s && this.now() < this.s.until; }
  stop(why = 'stopped') { if (!this.s) return { stopped: true }; this.log(`DRIVE STOP ${why}`); try { this.s.hands.close(); } catch { /* gone */ } this.s = null; return { stopped: true, why }; }
  async start({ goal = '', minutes = 5 }) {
    this.stop('replaced'); const m = Math.max(1, Math.min(MAX_MINUTES, Math.round(num(minutes) || 5))); const g = String(goal).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 300);
    const yes = await this.confirm(`\n[Prime Agent] asks to USE YOUR SCREEN, MOUSE AND KEYBOARD for up to ${m} minutes.\n  Goal: ${g}\n  While it runs, pictures of your whole main screen go to your Prime server and its AI model. Close anything private first.\n  To stop it at any time: move the mouse or press any key.\nAllow this session? (y/N) `);
    this.log(`${yes ? 'ALLOWED' : 'DECLINED'} DRIVE ${m}min ${g}`); if (!yes) return { declined: true };
    const hands = this.makeHands(); try { await hands.call('window'); await this.wait(1200); this.s = { hands, until: this.now() + m * 60_000, mark: (await hands.call('cursor')).input, size: null }; } catch (e) { hands.close(); throw e; } // the pause lets the "y" key settle
    return { started: true, minutes: m };
  }
  need() { if (!this.active) { this.stop('time is over'); throw new Error('No screen session is running. It ended, or you stopped it.'); } return this.s; }
  async yourInput(s) { if ((await s.hands.call('cursor')).input !== s.mark) { this.stop('you used the mouse or keyboard'); throw new Error('Stopped, because you used the mouse or keyboard.'); } }
  async look() {
    const s = this.need(); await this.yourInput(s); const r = await s.hands.call('look');
    if (OFF_LIMITS[2][0].test(r.window?.process || '')) throw new Error('A password manager is open in front. Close it first; no picture was sent.');
    s.size = [r.width, r.height]; return { mime: 'image/jpeg', base64: r.base64, width: r.width, height: r.height, pointer: [Math.round((1000 * r.x) / r.width), Math.round((1000 * r.y) / r.height)], window: { title: r.window?.title || '', process: r.window?.process || '' } };
  }
  async act({ commands }) {
    const out = []; if (!Array.isArray(commands) || !commands.length || commands.length > 6) throw new Error('Send 1 to 6 commands.');
    for (const raw of commands) {
      const s = this.need(); const c = cleanCommand(raw); if (!c) { out.push({ ok: false, what: 'unreadable command' }); break; }
      if (c.do === 'wait') { await this.wait(c.ms); out.push({ ok: true, what: 'waited' }); continue; }
      await this.yourInput(s); if (!s.size) { const r = await s.hands.call('look'); s.size = [r.width, r.height]; }
      const px = (x, y) => ({ x: Math.min(s.size[0] - 1, Math.round((x * s.size[0]) / 1000)), y: Math.min(s.size[1] - 1, Math.round((y * s.size[1]) / 1000)) });
      const pointed = c.x !== undefined; const targets = [pointed ? await s.hands.call('at', px(c.x, c.y)) : await s.hands.call('focus')]; if (c.do === 'drag') targets.push(await s.hands.call('at', px(c.x2, c.y2)));
      const verdicts = targets.map((t) => judge(c, t)); const v = verdicts.find((x) => x.verdict === 'refuse') || verdicts.find((x) => x.verdict === 'ask') || verdicts[0];
      if (v.verdict === 'refuse') { this.log(`DRIVE REFUSED ${show(c)}: ${v.why}`); out.push({ ok: false, refused: true, what: show(c), why: v.why }); break; }
      const key = JSON.stringify(c); const already = s.allowed === key; s.allowed = null;
      if (v.verdict === 'ask' && !already) {
        const yes = await this.confirm(`\n[Prime Agent] wants to ${v.why} in "${targets[0].window?.title || ''}".\nAllow? (y/N) `); this.log(`${yes ? 'ALLOWED' : 'DECLINED'} DRIVE ${show(c)}`);
        if (!yes) { out.push({ ok: false, declined: true, what: show(c), why: 'You said no on the computer.' }); break; }
        // Answering moved the keyboard to this window, so nothing continues blindly: a click is checked again on the spot, typing waits for a click back.
        await this.wait(1200); s.mark = (await s.hands.call('cursor')).input;
        if (!pointed) { s.allowed = key; out.push({ ok: false, again: true, what: show(c), why: 'Allowed. Click back into the right place, then repeat exactly this step.' }); break; }
        const nowThere = await s.hands.call('at', px(c.x, c.y));
        if (nowThere.window?.process !== targets[0].window?.process || nowThere.element?.name !== targets[0].element?.name) { out.push({ ok: false, again: true, what: show(c), why: 'Something else is in that place now. Look again.' }); break; }
      }
      const send = { move: ['move', () => px(c.x, c.y)], click: ['click', () => ({ ...px(c.x, c.y), button: c.button, count: 1 })], double: ['click', () => ({ ...px(c.x, c.y), button: 'left', count: 2 })], drag: ['drag', () => { const q = px(c.x2, c.y2); return { ...px(c.x, c.y), x2: q.x, y2: q.y }; }], scroll: ['scroll', () => ({ ...px(c.x, c.y), dx: c.dx, dy: c.dy })], type: ['type', () => ({ text: c.text })], keys: ['keys', () => ({ codes: c.keys.map((k) => VK[k]) })] }[c.do];
      const r = await s.hands.call(send[0], send[1]()); s.mark = r.input; this.log(`DRIVE ${show(c)} in ${targets[0].window?.process}`); out.push({ ok: true, what: show(c), target: /^(Button|MenuItem|TabItem|Hyperlink|CheckBox|RadioButton)$/.test(targets[0].element?.kind || '') ? targets[0].element.name : '' }); await this.wait(120);
    }
    return { results: out };
  }
}
