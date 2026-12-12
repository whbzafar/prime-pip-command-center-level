import {studyLines} from './primeVideo';

import {describe,expect,it} from 'vitest';
import {primeIntent} from './primeIntent';
import {checkFile,parseApp,previewDocument,previewSandbox} from './projectFiles';
import {chooseFormat,formats,ideas,simpleEdit,template} from './projectTemplates';
import {composeSong,songs} from './primeMusic';
import {openPrimeTab} from './primeTerminalActions';
import {Script} from 'node:vm';

describe('Creator routing',()=>{
  it('starts a track instead of asking a model to describe music',()=>{
    expect(primeIntent('Can you play a song?')).toEqual({kind:'play',track:0});
    expect(primeIntent('play Punjabi music')).toEqual({kind:'play',track:1});
    expect(primeIntent('Play a calm song')).toEqual({kind:'play',track:2});
    expect(primeIntent('Play a song by a specific artist')).toMatchObject({request:{page:'music',query:'a song by a specific artist'}});
    expect(primeIntent('play https://youtu.be/XXXXXXXXXXX')).toMatchObject({request:{page:'music',source:'https://youtu.be/XXXXXXXXXXX'}});
    expect(primeIntent('stop the music')).toEqual({kind:'stop'});
    expect(primeIntent('do not play a song')).toBeNull();
  });
  it('supports new and previous work, websites, games and a video brief',()=>{
    for(const prompt of ['Make me a game','Build a website','Create an app'])expect(primeIntent(prompt)).toMatchObject({request:{page:'projects',mode:'new'}});
    expect(primeIntent('Give me five app ideas')).toMatchObject({request:{mode:'ideas'}});
    expect(primeIntent('Change the website theme to gold')).toMatchObject({request:{mode:'edit'}});
    expect(primeIntent('Build an app from https://youtu.be/ABCDEFGHIJK')).toMatchObject({request:{page:'projects',source:'https://youtu.be/ABCDEFGHIJK'}});
    expect(primeIntent('open canva')).toMatchObject({request:{page:'launch',query:'Canva'}});
    expect(primeIntent('Open https://example.com')).toBeNull();
    expect(primeIntent('add it to my chart')).toBeNull();
    expect(primeIntent('make it blue')).toMatchObject({request:{mode:'edit'}});
    expect(primeIntent('open strategy lab')).toBeNull();
    expect(primeIntent('make a sports car')).toMatchObject({request:{page:'car'}});
    expect(primeIntent('sing a song')).toEqual({kind:'play',track:3});
    expect(primeIntent('open MT5')).toBeNull();
    expect(primeIntent('Build a trading indicator for EUR/USD')).toBeNull();
    expect(primeIntent('What is an application?')).toBeNull();
  });
  it('keeps administrative routes unavailable for all agent roles',()=>{
    for (const s of ['Open Admin Panel','show active subscribers','who has subscribed','Open evolution'])expect(primeIntent(s)).toEqual({kind:'private'});
    expect(openPrimeTab('ADMIN')).toBe(false);
    expect(openPrimeTab('evolution')).toBe(false);
  });
});
describe('Creative assets',()=>{
  it.each([...formats])('%s is a standalone document with executable inline script syntax',kind=>{
    const project=template(kind,'Make a '+kind+' called "Echo <script>"');
    expect(project.html).toContain('Echo &lt;script&gt;');
    expect(parseApp(project.html).html).toEqual(project.html);
    const bodies=Array.from(project.html.matchAll(/<script>([\s\S]*?)<\/script>/gi));
    expect(bodies.length).toBe(1);
    for(const body of bodies)expect(()=>new Script(body[1])).not.toThrow();
    expect(previewDocument(project.html)).toContain("connect-src 'none'");
  });
  it('revises copies and generates multiple directions',()=>{
    const starter=template('Game','Build an arcade game');
    const next=simpleEdit(starter.html,starter.title,'Make it purple and rename it "Nova"');
    expect(next.title).toBe('Nova');
    expect(next.html).toContain('--accent:#bb99ff');
    expect(starter.html).toContain('Orbit Run');
    expect(chooseFormat('a website')).toBe('Website');
    expect(ideas('business ideas for school')).toHaveLength(4);
  });
  it('lets local submit handlers run and prevents posting or sharing the terminal origin',()=>{
    const preview=previewDocument(template('Planner','Build a planner').html);
    expect(previewSandbox.split(' ')).toEqual(['allow-scripts','allow-forms']);
    expect(preview.indexOf("form-action 'none'")).toBeGreaterThan(0);
    expect(preview.indexOf("form-action 'none'")).toBeLessThan(preview.indexOf('<form'));
    expect(preview).toContain('e.preventDefault()');
  });
  it('prepares only timestamped cards and leaves model headings and exercises out',()=>{
    const lines=studyLines('### Study cards (Question | Answer)\n1. What event? | An eclipse [00:10 - 00:15]\n**What event?** | Duplicate [00:15]\n| Which team? | Three scientists | 1:10 |\n### Exercise\n- 1:10 Practice it\nNo source? | No timestamp');
    expect(lines).toEqual(['What event? | An eclipse [00:10 - 00:15]','Which team? | Three scientists 1:10']);
    expect(primeIntent('Build a study app from https://youtu.be/ABCDEFGHIJK')).toMatchObject({kind:'video'});
  });
  it('blocks networked and incomplete previews',()=>{
    expect(()=>parseApp('<html><body>missing end')).toThrow();
    for(const text of ['<script src="a"></script>','<iframe></iframe>','<script>fetch("/")</script>','<meta http-equiv="refresh">'])expect(()=>checkFile(text)).toThrow();
  });
  it('renders distinct, non-silent tracks of more than twenty seconds',async()=>{
    const lengths=new Set<number>();
    for(let i=0;i<songs.length;i++){
      const bytes=await composeSong(i).arrayBuffer();
      expect(new TextDecoder().decode(bytes.slice(0,4))).toBe('RIFF');
      expect(bytes.byteLength).toBeGreaterThan(44+22050*20*2);
      expect(new Int16Array(bytes,44).some(x=>Math.abs(x)>10000)).toBe(true);
      lengths.add(bytes.byteLength);
    }
    expect(lengths.size).toBe(songs.length);
  });
});
