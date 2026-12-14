import {describe,it,expect} from 'vitest';
import {sceneParts} from './sceneParts';
import {telescope} from './assemble';
import {recall} from '../../server/agent/conversations';
import {outlookWindows} from '../../server/macro/outlook';
describe('Studio and outlook',()=>{
 it('builds a valid telescope with internal parts',()=>{
 const parts=sceneParts(JSON.stringify(telescope('red telescope')));
 expect(parts.length).toBeGreaterThan(60);
 expect(parts.some(p=>p.name==='Internal baffle')).toBe(true);
 });
 it('handles wrapped parts and rejects untrusted geometry',()=>{
 const p={type:'cube',color:'#fff',position:[0,0,0],size:[1,1,1]};
 expect(sceneParts(JSON.stringify({parts:[p]}))[0].color).toBe('#ffffff');
 expect(()=>sceneParts(JSON.stringify([{...p,size:[0,1,2]}]))).toThrow();
 });
 it('uses PKT Monday boundaries',()=>{
 const sunday=outlookWindows(Date.parse('2026-12-13T18:59:59Z'));
 expect(sunday.daily).toBe(999);expect(sunday.short).toBe(999);
 expect(outlookWindows(Date.parse('2026-12-13T19:00:00Z')).short).toBe(7*86400000-1)
 });
 it('retrieves prior personal lines and excludes tools and current chat',()=>{
 const space={history:[],memories:[],conversations:['a','b'].map(id=>({id,revision:1,updated:1,lines:['you','tool'].map(who=>({who,text:'blue telescope '+id,at:1}))}))};
 expect(recall(space,'b','blue telescope')).toEqual([{hits:2,role:'you',text:'blue telescope a',at:1}]);
 expect(recall(space,'b','hello')).toEqual([]);
 });
});