import {expect,it} from 'vitest';
import {terminals} from './routes';
it.each([4] as const)('requests MT%i with server selection and password saving off',version=>{
  const u=new URL(terminals.MT4);
  expect(u.origin).toBe('https://metatraderweb.app');
  expect(u.searchParams.get('startup_version')).toBe(String(version));
  expect(u.searchParams.get('demo_all_servers')).toBe('1');
  expect(u.searchParams.get('save_password')).toBe('off');
});
it('keeps the practice endpoint separate',()=>expect(new URL(terminals['MT5 demo']).hostname).toBe('web.metatrader.app'));
