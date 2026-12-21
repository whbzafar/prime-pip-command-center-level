import {it,expect} from 'vitest';
import {foregroundStorage} from './fetchGate';
it('separates essential membership reads from background feed traffic',()=>{
  const check=(url:string)=>foregroundStorage(new URL(url),{KV_REST_API_URL:'https://store.test'});
  expect(check('https://kvdb.io/bucket/ppfx_removed_members')).toBe(true);
  expect(check('https://kvdb.io/bucket/ppfx_sealed_users_meta')).toBe(true);
  expect(check('https://kvdb.io/bucket/ppfx_sbt_indicator_grants')).toBe(true);
  expect(check('https://store.test/')).toBe(true);
  expect(check('https://store.test.example/')).toBe(false);
  expect(check('https://kvdb.io/bucket/other')).toBe(false);
});
