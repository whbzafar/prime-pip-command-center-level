import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { MetaTrader5Terminal } from './MetaTrader5Terminal';
it('mounts MT5 immediately without an external launcher or password form',()=>{
  const page = renderToStaticMarkup(<MetaTrader5Terminal/>);
  expect(page.match(/<iframe/g)).toHaveLength(1);
  expect(page).toContain('web.metatrader.app/terminal');
  expect(page).toContain('MT5 demo');
  expect(page).toContain('MT4');
  expect(page).not.toMatch(/target="_blank"|type="password"|<a /);
});
