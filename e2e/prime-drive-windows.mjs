// Real Windows check for Prime Drive: a real screen picture, real mouse and keyboard, against a small window built here.
// Run on Windows:  node e2e/prime-drive-windows.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DriveSession, windowsHands } from '../public/companion/prime-drive.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drive-')); const exe = path.join(dir, 'DriveFixture.exe'), src = path.join(dir, 'f.cs'), state = path.join(dir, 'state.txt');
fs.writeFileSync(src, `using System; using System.Drawing; using System.IO; using System.Windows.Forms; using System.Runtime.InteropServices;
class F : Form { [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 TextBox notes = new TextBox { Multiline = true, AccessibleName = "Notes", Bounds = new Rectangle(20,20,360,90) }, pass = new TextBox { UseSystemPasswordChar = true, AccessibleName = "Your word", Bounds = new Rectangle(20,130,360,30) };
 Button bold = new Button { Text = "Bold", Bounds = new Rectangle(20,180,120,40) }, del = new Button { Text = "Delete all", Bounds = new Rectangle(160,180,120,40) }, pay = new Button { Text = "Pay now", Bounds = new Rectangle(300,180,120,40) };
 int b, d, p, wheel; string file;
 F(string f) { file = f; Text = "Drive Fixture"; ClientSize = new Size(460,260); StartPosition = FormStartPosition.CenterScreen; TopMost = true; Controls.AddRange(new Control[] { notes, pass, bold, del, pay }); bold.Click += (s,e) => b++; del.Click += (s,e) => d++; pay.Click += (s,e) => p++; notes.MouseWheel += (s,e) => wheel += e.Delta; var t = new Timer { Interval = 100 }; t.Tick += (s,e) => Save(); t.Start(); Shown += (s,e) => { Activate(); Save(); }; }
 string At(Control c) { var q = c.PointToScreen(new Point(c.Width/2, c.Height/2)); return q.X + "," + q.Y; }
 void Save() { try { string tmp = file + ".tmp"; File.WriteAllText(tmp, String.Join("|", new string[] { At(notes), At(pass), At(bold), At(del), At(pay), b.ToString(), d.ToString(), p.ToString(), wheel.ToString(), pass.Text.Length.ToString(), Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(notes.Text)) })); if (File.Exists(file)) File.Replace(tmp, file, null); else File.Move(tmp, file); } catch { } }
 [STAThread] static void Main(string[] a) { SetProcessDPIAware(); Application.Run(new F(a[0])); } }`);
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -Path '${src}' -ReferencedAssemblies System.Windows.Forms,System.Drawing -OutputAssembly '${exe}' -OutputType WindowsApplication`], { stdio: 'inherit' });
const app = spawn(exe, [state]); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const read = () => { const f = fs.readFileSync(state, 'utf8').split('|'); const p = (i) => f[i].split(',').map(Number); return { notes: p(0), pass: p(1), bold: p(2), del: p(3), pay: p(4), b: +f[5], d: +f[6], p: +f[7], wheel: +f[8], passLength: +f[9], text: Buffer.from(f[10], 'base64').toString('utf8') }; };
let hands; try {
  for (let i = 0; i < 100 && !fs.existsSync(state); i++) await wait(100); await wait(1000);
  const asked = []; let answer = true; let raw; const s = new DriveSession({ confirm: async (q) => { asked.push(q); return answer; }, hands: () => (raw = windowsHands()) });
  let t = Date.now(); await s.start({ goal: 'fixture test', minutes: 3 }); console.log('session ready in', Date.now() - t, 'ms');
  t = Date.now(); const v = await s.look(); console.log('picture', v.width, 'x', v.height, Math.round(v.base64.length * 0.75 / 1024), 'KB in', Date.now() - t, 'ms, in front:', v.window.process); assert.equal(Buffer.from(v.base64, 'base64').subarray(0, 2).toString('hex'), 'ffd8');
  const at = ([x, y]) => ({ x: (1000 * x) / v.width, y: (1000 * y) / v.height }); let f = read(); const act = async (...commands) => { const r = (await s.act({ commands })).results; await wait(300); f = read(); console.log(JSON.stringify(r)); return r; };
  const seen = {}; for (const k of ['notes', 'pass', 'bold', 'del']) { const e = (await raw.call('at', { x: f[k][0], y: f[k][1] })).element; seen[k] = `${e.kind}:${e.name}:${e.password}`; } console.log(JSON.stringify(seen)); assert.equal(seen.bold, 'Button:Bold:false'); assert.match(seen.pass, /^Edit:.*:true$/); assert.match(seen.notes, /^(Edit|Document):.*:false$/);
  t = Date.now(); assert.equal((await act({ do: 'click', ...at(f.bold), label: 'Bold' }))[0].target, 'Bold'); console.log('click took', Date.now() - t - 300, 'ms'); assert.equal(f.b, 1);
  await act({ do: 'click', ...at(f.notes) }, { do: 'type', text: 'Gold plan اردو €5', label: 'Notes' }); assert.equal(f.text, 'Gold plan اردو €5');
  await act({ do: 'keys', keys: 'shift+home' }, { do: 'type', text: 'new' }); assert.equal(f.text, 'new');
  await act({ do: 'scroll', ...at(f.notes), dy: 2 }); assert.equal(f.wheel, -240);
  assert.equal((await act({ do: 'click', ...at(f.pass) }, { do: 'type', text: 'hunter2' }))[1].refused, true); assert.equal(f.passLength, 0);
  assert.equal((await act({ do: 'click', ...at(f.pay), label: 'Next' }))[0].refused, true); assert.equal(f.p, 0);
  answer = false; assert.equal((await act({ do: 'click', ...at(f.del), label: 'Next' }))[0].declined, true); assert.equal(f.d, 0); answer = true; assert.equal((await act({ do: 'click', ...at(f.del) }))[0].ok, true); assert.equal(f.d, 1); assert.equal(asked.length, 3);
  // Someone else's input: a second helper moves the wheel, so the session must stop by itself.
  hands = windowsHands(); await hands.call('scroll', { x: f.notes[0], y: f.notes[1], dx: 0, dy: 1 }); await assert.rejects(s.look(), /you used the mouse or keyboard/); assert.equal(s.active, false);
  console.log('PRIME DRIVE WORKS ON WINDOWS');
} finally { hands?.close(); app.kill(); }
process.exit(0);
