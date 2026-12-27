import { describe, expect, it, vi } from 'vitest';
import { CompanionHub } from './companion';
import { instant, PrimeDrive } from './primeDrive';
// Plain JavaScript that runs on the owner's computer.
import { cleanCommand, DriveSession, judge, parseKeys } from '../../../public/companion/prime-drive.mjs';

const win = (process = 'chrome', title = 'Page') => ({ process, title }); const el = (name = '', x = {}) => ({ name, kind: 'Button', password: false, known: true, ...x });
const at = (name: string, proc = 'chrome', x = {}) => ({ window: win(proc), element: el(name, x) });
const v = (c: any, t: any) => judge(cleanCommand(c), t).verdict; const click = (label = '') => ({ do: 'click', x: 500, y: 500, label });

describe('Prime Drive: rules on the computer', () => {
  it('lets ordinary steps through', () => {
    expect(v(click('Bold'), at('Bold'))).toBe('ok'); expect(v({ do: 'type', text: 'hello' }, at('Text editor', 'notepad'))).toBe('ok'); expect(v({ do: 'keys', keys: 'ctrl+t' }, at(''))).toBe('ok'); expect(v({ do: 'keys', keys: 'enter' }, at('Address and search bar'))).toBe('ok');
  });
  it('never touches command lines, security windows, password managers, trading platforms or its own window', () => {
    for (const p of ['cmd', 'powershell', 'WindowsTerminal', 'conhost', 'regedit', 'consent', 'SystemSettings', '1Password', 'KeePassXC', 'terminal64']) for (const c of [click(), { do: 'type', text: 'y' }, { do: 'keys', keys: 'enter' }, { do: 'scroll', dy: 2 }]) expect(v(c, at('', p)), p).toBe('refuse');
    expect(v(click(), { window: win('', ''), element: el() })).toBe('refuse');
  });
  it('trusts what Windows says over what the model claims', () => {
    expect(v(click('Next'), at('Pay now'))).toBe('refuse'); expect(v(click('Open'), at('Delete account'))).toBe('ask'); expect(v({ do: 'type', text: 'abc', label: 'Name' }, at('', 'chrome', { password: true }))).toBe('refuse');
    expect(v(click('Buy'), at(''))).toBe('refuse'); expect(v({ do: 'keys', keys: 'enter' }, at('Message'))).toBe('ask'); expect(v({ do: 'keys', keys: 'alt+f4' }, at(''))).toBe('ask');
  });
  it('does not mistake what you wrote for a button, and never reports it', () => {
    const essay = 'My plan: buy gold only after the sweep, then delete old alerts and send the weekly report'; const t = at(essay, 'notepad', { kind: 'Document' });
    expect(v(click(), t)).toBe('ok'); expect(v({ do: 'type', text: 'more' }, t)).toBe('ok'); expect(v({ do: 'keys', keys: 'enter' }, t)).toBe('ask');
  });
  it('refuses ways of starting programs and rejects malformed commands', () => {
    expect(v({ do: 'keys', keys: 'win+r' }, at(''))).toBe('refuse'); expect(v({ do: 'type', text: 'powershell -c x' }, at('Search', 'SearchHost'))).toBe('refuse'); expect(v({ do: 'type', text: 'hi\n' }, at('Message'))).toBe('ask');
    for (const bad of [null, { do: 'run', command: 'x' }, { do: 'click', x: 2000, y: 1 }, { do: 'click', x: 'a', y: 1 }, { do: 'keys', keys: 'ctrl+alt+nope' }, { do: 'keys', keys: 'ctrl' }, { do: 'type', text: '' }]) expect(cleanCommand(bad)).toBeNull();
    expect(parseKeys('Ctrl + T')).toEqual(['ctrl', 't']);
  });
});

function pc(over: Record<string, any> = {}) {
  let input = 1; const calls: any[] = []; const target: any = { ...at('Bold'), ...over };
  const hands = () => ({ close: vi.fn(), call: async (op: string, a: any = {}) => { calls.push({ op, ...a }); if (op === 'cursor') return { input }; if (op === 'look') return { base64: 'cGlj', width: 1920, height: 1080, x: 960, y: 540, window: target.window }; if (op === 'at' || op === 'focus') return target; if (op === 'window') return { window: target.window }; input++; return { input }; } });
  return { hands, calls, target, touch: () => { input += 100; } };
}
const session = (p: ReturnType<typeof pc>, answers: boolean[] = [], now = () => 0) => { const confirm = vi.fn(async () => answers.length ? answers.shift()! : true); return { confirm, s: new DriveSession({ confirm, hands: p.hands, wait: async () => undefined, now }) }; };
describe('Prime Drive: a session on the computer', () => {
  it('needs permission, maps positions, and ends on time', async () => {
    let t = 0; const p = pc(); const { s, confirm } = session(p, [false, true], () => t);
    await expect(s.look()).rejects.toThrow(/No screen session/); expect(await s.start({ goal: 'x' })).toEqual({ declined: true }); expect(p.calls).toEqual([]);
    await s.start({ goal: 'x', minutes: 99 }); expect(String(confirm.mock.calls[1])).toMatch(/up to 10 minutes/); await s.look();
    expect((await s.act({ commands: [click('Bold')] })).results[0]).toMatchObject({ ok: true }); expect(p.calls.find((c) => c.op === 'click')).toMatchObject({ x: 960, y: 540, count: 1 });
    t = 10 * 60_000; await expect(s.look()).rejects.toThrow(/ended/);
  });
  it('stops the moment the person uses the mouse or keyboard', async () => {
    const p = pc(); const { s } = session(p); await s.start({ goal: 'x' }); p.touch(); await expect(s.act({ commands: [click()] })).rejects.toThrow(/you used the mouse/); expect(p.calls.some((c) => c.op === 'click')).toBe(false); await expect(s.look()).rejects.toThrow(/No screen session/);
  });
  it('asks before a final step, obeys no, and refuses without asking', async () => {
    const p = pc({ ...at('Send') }); const { s, confirm } = session(p, [true, false, true]); await s.start({ goal: 'x' });
    expect((await s.act({ commands: [click(), click()] })).results).toEqual([expect.objectContaining({ declined: true })]); expect(p.calls.some((c) => c.op === 'click')).toBe(false);
    expect((await s.act({ commands: [click()] })).results[0].ok).toBe(true); const n = confirm.mock.calls.length; p.target.element = el('Pay now'); expect((await s.act({ commands: [click()] })).results[0]).toMatchObject({ refused: true }); expect(confirm.mock.calls.length).toBe(n);
  });
  it('after permission to press Enter it waits for a click back, then lets that same step through once', async () => {
    const p = pc({ ...at('Message') }); const { s, confirm } = session(p); await s.start({ goal: 'x' }); const enter = { do: 'keys', keys: 'enter' };
    expect((await s.act({ commands: [enter] })).results[0]).toMatchObject({ ok: false, again: true }); expect(p.calls.some((c) => c.op === 'keys')).toBe(false);
    expect((await s.act({ commands: [enter] })).results[0].ok).toBe(true); expect(confirm).toHaveBeenCalledTimes(2); expect((await s.act({ commands: [enter] })).results[0].again).toBe(true);
  });
  it('sends no picture while a password manager is in front', async () => { const p = pc({ window: win('Bitwarden') }); const { s } = session(p); await s.start({ goal: 'x' }); await expect(s.look()).rejects.toThrow(/no picture was sent/); });
});

describe('Prime Drive: the planner', () => {
  it('knows instant commands and leaves the rest to the model', () => {
    expect(instant('Please scroll down')).toEqual([{ do: 'scroll', dx: 0, dy: 5 }]); expect(instant('scroll up 3')).toEqual([{ do: 'scroll', dx: 0, dy: -3 }]); expect(instant('neeche karo')?.[0].dy).toBe(5); expect(instant('next tab.')).toEqual([{ do: 'keys', keys: 'ctrl+tab' }]); expect(instant('type "Hello"')).toEqual([{ do: 'type', text: 'Hello' }]);
    expect(instant('open notepad and write hello')).toBeNull(); expect(instant('scroll down and delete it')).toBeNull();
  });
  const make = (answers: any[], reply: (a: string, args: any) => any = () => undefined, caps = ['drive']) => {
    const sent: any[] = []; const prompts: any[] = []; let hold: Promise<any> | null = null;
    const d = new PrimeDrive({ devices: async () => [{ id: 'd', name: 'PC', online: true, capabilities: caps }], router: () => ({ route: async (r: any) => { prompts.push(r); return { json: answers.shift() }; } }),
      send: async (_u: any, _d: any, a: any, args: any) => { sent.push([a, args]); if (hold && a === 'drive_start') await hold; return reply(a, args) ?? (a === 'drive_look' ? { base64: 'cGlj', pointer: [1, 2], window: { title: 'T', process: 'p' } } : a === 'drive_act' ? { results: args.commands.map((c: any) => ({ ok: true, what: c.do })) } : {}); } });
    return { d, sent, prompts, holdStart: (p: Promise<any>) => { hold = p; } };
  };
  const end = async (d: PrimeDrive, id: string) => { await vi.waitFor(() => expect(['asking', 'working']).not.toContain(d.get('u', id).state)); await new Promise((r) => setTimeout(r, 5)); return d.get('u', id); };
  it('requires a process receipt for desktop launch and skips vision',async()=>{
    for(const launched of [true,false]){
      const {d,sent,prompts}=make([],()=>({launched,approved:true}),['drive','launch-v1'])
      const r=await end(d,(await d.start('u',{goal:'Open Google Chrome'})).id)
      expect(r.state).toBe(launched?'done':'failed')
      expect(sent[0]).toEqual(['drive_start',{goal:'Open Google Chrome',launch:true,runId:r.id}])
      expect(prompts).toHaveLength(0)
    }
  })
  it('looks, acts, looks again, finishes and closes the session', async () => {
    const { d, sent, prompts } = make([{ say: 'Opening', steps: [click('Notepad')], finished: false }, { say: 'It is open.', steps: [], finished: true }]); const r = await end(d, (await d.start('u', { goal: 'open notepad' })).id);
    expect(r).toMatchObject({ state: 'done', answer: 'It is open.' }); expect(sent.map((x) => x[0])).toEqual(['drive_start', 'drive_look', 'drive_act', 'drive_look', 'drive_stop']); expect(prompts[0].images).toEqual(['cGlj']); expect(JSON.stringify(r)).not.toContain('cGlj');
  });
  it('does nothing in show mode, needs no model for instant commands, and never reveals typed text', async () => {
    const a = make([{ say: 'I would click', steps: [click('X'), { do: 'type', text: 'my secret note' }], finished: false }]); const r = await end(a.d, (await a.d.start('u', { goal: 'do a thing', mode: 'show' })).id); expect(a.sent.some((x) => x[0] === 'drive_act')).toBe(false); expect(JSON.stringify(r)).not.toContain('secret note');
    const b = make([]); expect((await end(b.d, (await b.d.start('u', { goal: 'scroll down' })).id)).state).toBe('done'); expect(b.prompts).toEqual([]);
  });
  it('stops on a refusal, a no, a limit, or your Stop, even while the computer is still asking', async () => {
    const refuse = make([{ say: '', steps: [click('Pay')], finished: false }], (a) => a === 'drive_act' ? { results: [{ ok: false, refused: true, what: 'click', why: 'Prime does not pay.' }] } : undefined); expect(await end(refuse.d, (await refuse.d.start('u', { goal: 'pay it' })).id)).toMatchObject({ state: 'stopped', answer: 'Prime does not pay.' });
    const no = make([], (a) => a === 'drive_start' ? { declined: true } : undefined); expect((await end(no.d, (await no.d.start('u', { goal: 'thing' })).id)).answer).toMatch(/said no/);
    const loop = make(Array.from({ length: 40 }, () => ({ say: '', steps: [click('x')], finished: false }))); expect(await end(loop.d, (await loop.d.start('u', { goal: 'forever' })).id)).toMatchObject({ state: 'stopped' }); expect(loop.prompts.length).toBe(20);
    let go!: (x?: any) => void; const late = make([]); late.holdStart(new Promise((r) => { go = r; })); const run = await late.d.start('u', { goal: 'thing' }); expect(late.d.stop('u', run.id).state).toBe('stopped'); go(); await vi.waitFor(() => expect(late.sent.map((x: any) => x[0])).toEqual(['drive_start', 'drive_stop'])); expect(() => late.d.get('someone', run.id)).toThrow();
    await expect(make([], undefined, []).d.start('u', { goal: 'thing' })).rejects.toThrow(/three files/);
  });
  it('cannot be reached through the general computer commands', async () => {
    const store = new Map<string, any>(); const kv: any = { get: async (k: string) => store.get(k) ?? null, set: async (k: string, x: any) => { store.set(k, x); }, put: async (k: string, x: any) => { store.set(k, x); }, del: async (k: string) => { store.delete(k); }, list: async (p = '') => [...store.keys()].filter((k) => k.startsWith(p)) };
    await expect(new CompanionHub(kv).enqueue('u', 'd', 'drive_act', { commands: [click()] })).rejects.toThrow(/Unknown action/);
  });
});
