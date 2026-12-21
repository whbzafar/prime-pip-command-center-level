import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { MetaTrader5Terminal } from './MetaTrader5Terminal';
it('starts without a third-party session or credential form',()=>{
  const page = renderToStaticMarkup(<MetaTrader5Terminal/>);
  expect(page).toContain('https://web.metatrader.app/terminal?lang=en');
  expect(page).toContain('Broker WebTerminal');
  expect(page).not.toMatch(/<iframe|save_password|metatraderweb\.app|type="password"/);
});
