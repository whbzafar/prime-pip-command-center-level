import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** The workbench in a real browser: sample programs the way a model writes them, good ones and bad ones. Skipped where there is no browser. */
const chrome = [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => p && fs.existsSync(p));
const red = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z', 'base64');
describe.skipIf(!chrome)('the workbench', () => {
  let browser: any, page: any, server: http.Server;
  beforeAll(async () => {
    const esbuild = await import('esbuild'); const here = path.resolve('src/utils/maker'); const raw = { name: 'raw', setup(b: any) { b.onResolve({ filter: /\?raw$/ }, (a: any) => ({ path: path.resolve(a.resolveDir, a.path.replace('?raw', '')), namespace: 'raw' })); b.onLoad({ filter: /.*/, namespace: 'raw' }, (a: any) => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text' })); } };
    const out = await esbuild.build({ stdin: { contents: "export { runProgram } from './desk';", resolveDir: here, loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'M', plugins: [raw], logLevel: 'silent' }); const js = out.outputFiles[0].text;
    server = http.createServer((q, r) => { if (q.url === '/m.js') { r.setHeader('content-type', 'text/javascript; charset=utf-8'); return void r.end(js); } if (q.url === '/api/agent/core/create/picture') { r.setHeader('content-type', 'image/jpeg'); return void r.end(red); } r.setHeader('content-type', 'text/html'); r.end('<!doctype html><div id=p style="width:400px;height:300px"></div><script src=/m.js></script>'); }).listen(0, '127.0.0.1'); await new Promise((ok) => server.once('listening', ok));
    const { chromium } = await import('playwright-core'); browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] }); page = await browser.newPage(); await page.goto(`http://127.0.0.1:${(server.address() as any).port}/`);
  }, 90_000);
  afterAll(async () => { await browser?.close(); server?.close(); });
  const run = (code: string) => page.evaluate(async (c: string) => { const o = await (window as any).M.runProgram(c, { place: document.getElementById('p') }); return { problems: o.problems, files: o.files.map((f: any) => f.name), ok: o.checks.every((x: any) => x.ok), moments: o.moments, look: o.look.length }; }, code);
  const page1 = "const c=P.canvas(1000,1400),x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,1000,1400); x.fillStyle='#246'; x.fillRect(50,50,300,200);";
  it('makes a picture, a calendar and a sound, and checks them', async () => expect(await run(`${page1} P.text(x,'Hello صبر',{x:50,y:300,w:900,size:60}); await P.save('a.png',c); await P.save('a.ics',['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:1','DTSTART:20270104T120000Z','END:VEVENT','END:VCALENDAR'].join('\\r\\n')); await P.wav('a.wav',await P.audio(1,ac=>{const o=ac.createOscillator();o.connect(ac.destination);o.start()}));`)).toEqual({ problems: [], files: ['a.png', 'a.ics', 'a.wav'], ok: true, moments: false, look: 1 }), 40_000);
  it('makes an animation and says that the preview shows moments', async () => expect(await run("await P.gif('g.gif',{w:120,h:120,seconds:1,fps:10,draw(g,t){g.fillStyle='#fff';g.fillRect(0,0,120,120);g.fillStyle='#c00';g.fillRect(t*90,40,30,30)}})")).toMatchObject({ problems: [], files: ['g.gif'], moments: true }), 40_000);
  it('draws comic panels without any text trouble, wide and tall', async () => expect(await run(`${page1} const a=await P.picture('two traders'); P.grid(50,300,900,1050,{rows:[1,2]}).forEach((b,i)=>P.panel(x,b,a,{bubbles:[{text:'It is falling! Sell everything before we lose it all!'},{text:'Wait.'}],caption:'Morning '+i})); await P.save('c.png',c);`)).toMatchObject({ problems: [], files: ['c.png'] }), 40_000);
  it('names mistakes so that they can be corrected', async () => {
    const r = await run(`${page1} x.fillStyle='#000'; x.font='80px sans-serif'; x.fillText('far too long for this page, really',300,500); x.font='8px sans-serif'; x.fillText('tiny',50,900); P.text(x,'a long sentence in a very small box',{x:50,y:1000,w:60,h:20,size:30}); await P.save('b.png',c); oops();`);
    expect(r.ok).toBe(false); const all = r.problems.join('\n'); expect(all).toMatch(/runs over the edge/); expect(all).toMatch(/needs at least 12 px.*"tiny" is 8 px/); expect(all).toMatch(/it needs \d+×\d+ px, or \d+×\d+ px on one line/); expect(all).toMatch(/oops is not defined/);
  }, 40_000);
  it('the program cannot reach the site or the network', async () => { const r = await run(`let a='',b=''; try{ a=String(parent.document.title) }catch(e){ a='closed' } try{ await fetch('/m.js'); b='open' }catch(e){ b='closed' } await P.save('r.txt',a+' '+b); P.check('closed',a==='closed'&&b==='closed',a+' '+b)`); expect(r.problems).toEqual([]); }, 40_000);
  it('stops a loop that never ends', async () => { const r = await run('let y=0;\nwhile (y < 3) {\n y += 0;\n}\nawait P.save("x.txt","x");'); expect(r.problems[0]).toMatch(/12 seconds without coming to an end \(line 2/); }, 60_000);
});
