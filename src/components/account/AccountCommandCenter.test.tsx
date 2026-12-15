import React from 'react';
import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {AccountCommandCenter} from './AccountCommandCenter';
import {createDefaultFundedConfig} from '../../utils/fundedRiskEngine';
import {calculateNextTradeReadiness} from '../../utils/readinessEngine';
import type {AccountSettings} from '../../types';
function render(overrides:Partial<AccountSettings>){
  const account:AccountSettings={id:'a',accountType:'PERSONAL_LIVE',accountName:'Example',traderName:'User',broker:'Manual',currency:'USD',initialBalance:10000,currentBalance:10000,currentEquity:10000,maxDailyTrades:4,maxRiskPerTradePercent:0.5,maxDailyLossPercent:4,maxDrawdownPercent:8,...overrides};
  return renderToStaticMarkup(<AccountCommandCenter account={account} trades={[]} readiness={calculateNextTradeReadiness([],account)} onOpenNewTrade={()=>{}} onNavigateToTab={()=>{}}/>);
}
it('separates personal, practice and evaluation objectives',()=>{
  expect(render({accountCategory:'PERSONAL',targetBalance:12000})).toContain('12,000');
  expect(render({accountCategory:'DEMO',practiceTrades:12})).toContain('0 / 12 closed trades');
  const html=render({accountCategory:'FUNDED',fundedConfig:createDefaultFundedConfig(10000),evaluationFee:139,minimumPhaseTrades:6});
  expect(html).toContain('139');
  expect(html).toContain('6 minimum');
  expect(html).toContain('Daily reset');
});
