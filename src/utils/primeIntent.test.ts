import {describe,it,expect} from 'vitest';
import {primeIntent} from './primeIntent';
import {youtubeId} from './primeVideo';
import {practiceApp} from './practiceApp';
import {terminalAction} from './primeUiCommands';
import {soundtrack} from '../components/agent/primeAudio';

describe('Prime actions',()=>{
  it('routes focused prompts and leaves compound work for the assistant',()=>{
    expect(primeIntent('Apply RSI to EUR/USD H1 and mark 1.1050')).toMatchObject({kind:'chart',timeframe:'H1',indicator:'rsi',level:1.105,symbol:'EURUSD'});
    expect(primeIntent('Open GBPJPY 15m with Prime Pip SBT Pro')).toMatchObject({kind:'chart',library:'Prime Pip SBT Pro'});
    expect(primeIntent('Show SBT model frequency for BTC/USDT')).toEqual({kind:'models',symbol:'BTCUSDT'});
    expect(primeIntent('Compare strategies on EUR/USD')).toEqual({kind:'compare',symbol:'EURUSD'});
    expect(primeIntent('Draw a circle in Freehand Canvas')).toEqual({kind:'canvas',shape:'circle'});
    expect(primeIntent('Open EURUSD with RSI and MACD')).toBeNull();
    expect(primeIntent('Make a 3D poster called Dawn')).toMatchObject({kind:'workspace',request:{page:'create',title:'Dawn'}});
  });
  it('keeps destructive commands out of the agent',async()=>{
    expect(primeIntent('Delete the signals category')).toEqual({kind:'blocked'});
    for(const a of [{clear:true},{hide_indicator:'RSI'},{remove:true}])
      expect(await terminalAction({target:'PRO_TRADING',...a})).toHaveProperty('error');
    expect(await terminalAction({target:'PRO_TRADING',timeframe:'bad'})).toHaveProperty('error');
  });
  it('only accepts single-video identifiers from recognized sites',()=>{
    expect(youtubeId('https://youtu.be/ABCDEFGHIJK?t=1')).toBe('ABCDEFGHIJK');
    expect(youtubeId('https://www.youtube.com/watch?v=ABCDEFGHIJK&list=123')).toBe('ABCDEFGHIJK');
    expect(youtubeId('https://youtube.com.example.org/watch?v=ABCDEFGHIJK')).toBeNull();
    expect(youtubeId('https://www.youtube.com/@school')).toBeNull();
  });
  it('treats notes as data in the downloadable study app',()=>{
    const html=practiceApp('Name | </script><img src=x>');
    expect(html).not.toContain('<img src=x>');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain('Try again');
    expect(()=>practiceApp(' ')).toThrow();
  });
  it('writes local playable PCM audio with a correct WAV header',async()=>{
    const file=soundtrack(1,1);
    const bytes=new Uint8Array(await file.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0,4))).toBe('RIFF');
    expect(bytes.length).toBe(44144);
    expect(bytes.slice(1000).some(v=>v>0)).toBe(true);
  });
});
