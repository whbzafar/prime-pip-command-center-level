import {describe,it,expect} from 'vitest';
import {calculateNextTradeReadiness as plan} from './readinessEngine';
import {calculateDashboardMetrics,journalChange} from './tradeAnalytics';
import {createDefaultFundedConfig} from './fundedRiskEngine';
import {getKarachiDate} from './time';
import type {AccountSettings,Trade} from '../types';
const account:AccountSettings={id:'one',accountCategory:'PERSONAL',accountType:'PERSONAL_LIVE',accountName:'Personal',traderName:'Tester',broker:'Manual',currency:'USD',initialBalance:10000,currentBalance:10000,currentEquity:10000,maxRiskPerTradePercent:0.75,maxDailyTrades:3,maxDailyLossPercent:3,maxDailyRiskPercent:2,maxDrawdownPercent:8};
const trade=(riskAmount:number,profitLoss=0,accountId='one')=>({id:'test',accountId,date:getKarachiDate(),time:'09:00',status:'CLOSED',profitLoss,riskAmount} as Trade);
describe('account-aware limits',()=>{
  it('keeps daily exposure separate from losses',()=>{
    const r=plan([trade(175,50)],account);
    expect(r.remainingDailyRiskDollars).toBe(25);
    expect(r.dailyLossDollars).toBe(0);
    expect(r.recommendedRiskDollars).toBeLessThanOrEqual(25);
  });
  it('uses configured daily loss and remaining room',()=>{
    const r=plan([trade(10,-290)],account);
    expect(r.dailyLossLimitDollars).toBe(300);
    expect(r.recommendedRiskDollars).toBeLessThanOrEqual(10);
  });
  it('caps at overall drawdown and pauses at zero equity',()=>{
    expect(plan([],{...account,currentBalance:9205,currentEquity:9205}).recommendedRiskDollars).toBeLessThanOrEqual(5);
    expect(plan([],{...account,currentEquity:0}).recommendedRiskDollars).toBe(0);
  });
  it('does not mix accounts',()=>{
    expect(plan([trade(200)],account).status).toBe('RED');
    const demo=plan([trade(200)],{...account,id:'two',accountCategory:'DEMO',targetRiskPerTradePercent:0.25});
    expect(demo.tradesToday).toBe(0);
    expect(demo.recommendedRiskDollars).toBe(25);
  });
  it('preserves a saved balance with no local journal',()=>{
    expect(calculateDashboardMetrics([],{...account,currentBalance:8500}).accountBalance).toBe(8500);
  });
  it('reconciles open, closed and removed trades against imported equity',()=>{
    const a={...account,currentBalance:8500,currentEquity:8500};
    const open={...trade(30,-10),status:'OPEN' as const};
    const b=journalChange(a,[],[open]);
    expect([b.currentBalance,b.currentEquity]).toEqual([8500,8490]);
    const c=journalChange(b,[open],[trade(30,-15)]);
    expect([c.currentBalance,c.currentEquity]).toEqual([8485,8485]);
    expect(journalChange(c,[trade(30,-15)],[]).currentBalance).toBe(8500);
  });
  it('respects funded deadline and daily count',()=>{
    const f={...account,accountCategory:'FUNDED' as const,fundedConfig:createDefaultFundedConfig(10000)};
    expect(plan([],{...f,phaseDeadline:'2020-01-01'}).status).toBe('RED');
    expect(plan([trade(5)],{...f,maxDailyTrades:1}).recommendedRiskDollars).toBe(0);
  });
});
