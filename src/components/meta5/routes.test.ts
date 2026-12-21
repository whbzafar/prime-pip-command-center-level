import {expect,it} from 'vitest';
import {device,brokerLink} from './routes';
it('recognizes phones, tablets and desktop operating systems independently of window width',()=>{
  expect(device('Linux Android 14',5)).toBe('Android');
  expect(device('iPhone like Mac OS X',5)).toBe('iPhone / iPad');
  expect(device('Macintosh Intel Mac OS X',5)).toBe('iPhone / iPad');
  expect(device('Macintosh Intel Mac OS X',0)).toBe('macOS');
  expect(device('Windows NT 10.0',5)).toBe('Windows');
  expect(device('X11 Linux',0)).toBe('Linux');
});
it.each(['http://broker.com','https://broker.com@else.com','https://127.0.0.1','https://localhost','https://web.metatrader.app/terminal','https://example.com?token=t','https://example.com#login','javascript:alert(1)','https://example.com:4000','https://example.com\\evil','https://xn--test.com'])('rejects %s',v=>expect(brokerLink(v)).toBeNull());
it('keeps the intended broker terminal path',()=>expect(brokerLink('https://trade.example.com/mt5/terminal')?.href).toBe('https://trade.example.com/mt5/terminal'));
