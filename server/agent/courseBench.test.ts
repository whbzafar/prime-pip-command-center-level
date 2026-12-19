import {describe,it,expect} from 'vitest';
import {courseInput,courseOutput,driveClip} from './courseBench';
import {primeIntent} from '../../src/utils/primeIntent';
const lessons=[{source:'S',notes:'do not send',approved:false},{source:'T',notes:'plot 20 EMA',approved:true}];
const pine=courseInput({mode:'pine',question:'overlay',lessons});
describe('course map',()=>{
  it('routes recaps, screen lessons and indicator lessons through the map',()=>{
    for(const q of ['What have you learned so far?','Share my screen','Build a strategy from our lessons','Make an indicator from https://youtu.be/ABCDEFGHIJK'])
      expect(primeIntent(q)).toMatchObject({kind:'workspace',request:{page:'teach'}});
    expect(primeIntent('Delete my course map')).toEqual({kind:'blocked'});
  });
  it('uses only reviewed rules and original lesson indexes',()=>{
    expect(JSON.stringify(pine.parts)).not.toContain('do not send');
    expect(pine.ids).toEqual(['L2']);
    expect(()=>courseInput({mode:'app',question:'test',lessons:lessons.slice(0,1)})).toThrow();
    expect(()=>courseInput({mode:'app',question:'test',lessons:[{...lessons[0],approved:'yes'}]})).toThrow();
  });
  it('rejects missing citations, wrong code types and incomplete results',()=>{
    expect(()=>courseOutput(pine,'//@version=6\nindicator("A")\n// [L1]')).toThrow();
    expect(()=>courseOutput(pine,'//@version=6\nstrategy("A")\n// [L2]')).toThrow();
    expect(courseOutput(pine,'NEEDS: length?')).toEqual({question:'length?'});
    expect(courseOutput(pine,'//@version=6\nindicator("A")\n// [L2]\nplot(ta.ema(close,20))').text).toContain('ta.ema');
  });
  it('canonicalizes public videos and requires permission',()=>{
    const video={mode:'study',url:'https://youtu.be/ABCDEFGHIJK?t=5',question:''};
    expect(()=>courseInput(video)).toThrow();
    expect(()=>courseInput({...video,url:'https://localhost',rights:true})).toThrow();
    expect(courseInput({...video,rights:true}).parts[0].fileData.fileUri).toBe('https://www.youtube.com/watch?v=ABCDEFGHIJK');
    expect(()=>courseInput({...video,rights:true,image:'data:image/jpeg;base64,YQ=='})).toThrow();
  });
});

it('rejects unconfirmed crossover markers even if a comment or title says confirmed',()=>{
 const input=courseInput({mode:'pine',question:'build',lessons:[{approved:true,notes:'Show a crossover on confirmed candle close',source:'teacher'}]});
 const base='//@version=6\nindicator("barstate.isconfirmed")\n// [L1] barstate.isconfirmed\na=ta.crossover(close,open)\n';
 expect(()=>courseOutput(input,base+'plotshape(a)')).toThrow('Missing close');
 expect(()=>courseOutput(input,base+'plotshape(barstate.isconfirmed and a)\nplotchar(a)')).toThrow('Missing close');
 expect(courseOutput(input,base+'plotshape(barstate.isconfirmed and a)').text).toContain('and a');
});

it('passes 18 consecutive 20-minute sections for a six-hour video and rejects invalid ranges',()=>{
 const params={mode:'study',rights:true,url:'https://www.youtube.com/watch?v=abcdefghijk',question:'teach'}
 for(let i=0;i<18;i++){
   const start=i*1200,end=start+1200
   expect(courseInput({...params,segment:{start,end}}).parts[0].videoMetadata).toEqual({startOffset:start+'s',endOffset:end+'s'})
 }
 expect(()=>courseInput({...params,segment:{start:0,end:21600}})).toThrow()
 expect(()=>courseInput({...params,segment:{start:1,end:0}})).toThrow()
})

it('requires permission, matching clip headers and timestamped notes',()=>{
 const clip={mimeType:'video/webm',data:'GkXfowAAAAAAAAAAAAAA'}
 const req={clip,mode:'study',question:'summarize',rights:true}
 expect(()=>courseInput({...req,rights:false})).toThrow()
 expect(()=>courseInput({...req,clip:{...clip,mimeType:'video/mp4'}})).toThrow()
 const input=courseInput(req)
 expect(input.parts[0].inlineData).toEqual(clip)
 expect(()=>courseOutput(input,'No video')).toThrow()
 expect(courseOutput(input,'00:01 A diagram').text).toContain('diagram')
})

it('rejects unsafe Drive inputs before fetching and checks audio containers',async()=>{
  for(const driveId of ['../invalid-path','abc&other=true','https://example.org']){
    await expect(driveClip({mode:'study',rights:true,driveId})).rejects.toThrow()
  }
  await expect(driveClip({mode:'study',rights:false,driveId:'abcdefghijk'})).rejects.toThrow()
  const data=Buffer.from('1a45dfa3'+'00'.repeat(20),'hex').toString('base64')
  const input={mode:'voice',question:'',attachment:{data,mimeType:'audio/webm'}}
  expect(courseInput(input).parts[0].inlineData.data).toBe(data)
  expect(()=>courseInput({...input,attachment:{data,mimeType:'audio/mp4'}})).toThrow()
  expect(()=>courseInput({...input,mode:'ask'})).toThrow()
})
