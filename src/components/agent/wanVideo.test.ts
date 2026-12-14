import {expect,it,vi} from 'vitest';
import {wanGraph,wanVideo} from './wanVideo';

it('keeps the prompt out of executable graph fields',()=>{
 const graph=wanGraph('a sunset',true,123);
 expect(graph[6].inputs).toMatchObject({width:480,height:832,length:81});
 expect(graph[4].inputs.text).toContain('a sunset');
 expect(graph[11].inputs.format).toBe('mp4');
 expect(graph[8].inputs.seed).toBe(123);
});
it('checks the render ID, waits for the matching result and retrieves an MP4',async()=>{
 vi.useFakeTimers();
 try{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({prompt_id:'abc'}))
 .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({abc:{outputs:{11:{images:[{type:'output',filename:'test.mp4'}]}}}}))
 .mockResolvedValueOnce(new Response('0000ftypisom'));
 vi.stubGlobal('fetch',fetcher);
 const result=wanVideo('a sunset',false,new AbortController().signal,()=>{});
 await vi.advanceTimersByTimeAsync(7000);
 expect((await result).size).toBe(12);
 expect(fetcher.mock.calls[4][0]).toContain('127.0.0.1:8188/view?filename=test.mp4');
 }finally{vi.useRealTimers();vi.unstubAllGlobals()}
});