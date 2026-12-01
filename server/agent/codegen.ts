import type { Condition, Rule } from './rule.js';

/**
 * Turns a validated Prime Agent rule into code that runs where Wahab trades:
 *  - MQL5 Expert Advisor for MetaTrader 5 (same logic as the backtester: signal on the closed bar, entry at the next bar,
 *    stop = ATR × mult, target = R × stop, time stop, one position, risk-% lot size, demo-only unless allowed).
 *  - Pine Script v5 strategy for TradingView, to see every signal on the chart and get TradingView's own report.
 */
const safe = (s: string) => s.replace(/[^A-Za-z0-9 _\-.]/g, '').slice(0, 60) || 'Prime Agent Rule';
const ident = (s: string) => safe(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Rule';

function mqlCond(c: Condition, i: number): { decl: string; init: string; expr: string; release: string } {
  const h = `h${i}`;
  switch (c.type) {
    case 'price_above_ema': case 'price_below_ema':
      return { decl: `int ${h};`, init: `${h}=iMA(_Symbol,_Period,${c.period},0,MODE_EMA,PRICE_CLOSE); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`,
        expr: `Close1 ${c.type === 'price_above_ema' ? '>' : '<'} Buf(${h},1)` };
    case 'ema_cross_up': case 'ema_cross_down':
      return { decl: `int ${h}f,${h}s;`, init: `${h}f=iMA(_Symbol,_Period,${c.fast},0,MODE_EMA,PRICE_CLOSE); ${h}s=iMA(_Symbol,_Period,${c.slow},0,MODE_EMA,PRICE_CLOSE); if(${h}f==INVALID_HANDLE||${h}s==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h}f); IndicatorRelease(${h}s);`,
        expr: c.type === 'ema_cross_up' ? `(Buf(${h}f,2)<=Buf(${h}s,2) && Buf(${h}f,1)>Buf(${h}s,1))` : `(Buf(${h}f,2)>=Buf(${h}s,2) && Buf(${h}f,1)<Buf(${h}s,1))` };
    case 'rsi_below': case 'rsi_above':
      return { decl: `int ${h};`, init: `${h}=iRSI(_Symbol,_Period,${c.period},PRICE_CLOSE); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`,
        expr: `Buf(${h},1) ${c.type === 'rsi_below' ? '<' : '>'} ${c.level}` };
    case 'breakout_high': return { decl: '', init: '', release: '', expr: `Close1 > iHigh(_Symbol,_Period,iHighest(_Symbol,_Period,MODE_HIGH,${c.lookback},2))` };
    case 'breakout_low': return { decl: '', init: '', release: '', expr: `Close1 < iLow(_Symbol,_Period,iLowest(_Symbol,_Period,MODE_LOW,${c.lookback},2))` };
    case 'atr_above_avg':
      return { decl: `int ${h};`, init: `${h}=iATR(_Symbol,_Period,${c.period}); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`,
        expr: `(Buf(${h},1) > AvgBuf(${h},1,${c.period * 3})*${c.mult})` };
    case 'hours_utc':
      return { decl: '', init: '', release: '', expr: c.from <= c.to ? `(Hour1UTC()>=${c.from} && Hour1UTC()<=${c.to})` : `(Hour1UTC()>=${c.from} || Hour1UTC()<=${c.to})` };
    case 'liquidity_sweep_low': return { decl: '', init: '', release: '', expr: `SweepAt(1,${c.swing},${c.lookback},-1)` };
    case 'liquidity_sweep_high': return { decl: '', init: '', release: '', expr: `SweepAt(1,${c.swing},${c.lookback},1)` };
    case 'bos_up': return { decl: '', init: '', release: '', expr: `(BreakAt(1,${c.swing})==1)` };
    case 'bos_down': return { decl: '', init: '', release: '', expr: `(BreakAt(1,${c.swing})==-1)` };
    case 'choch_up': return { decl: '', init: '', release: '', expr: `ChochAt(${c.swing},1)` };
    case 'choch_down': return { decl: '', init: '', release: '', expr: `ChochAt(${c.swing},-1)` };
    case 'fvg_retest_bull': return { decl: '', init: '', release: '', expr: `FvgRetest(${c.maxAge},1)` };
    case 'fvg_retest_bear': return { decl: '', init: '', release: '', expr: `FvgRetest(${c.maxAge},-1)` };
    case 'ob_retest_bull': return { decl: '', init: '', release: '', expr: `ObRetest(${c.swing},${c.maxAge},1)` };
    case 'ob_retest_bear': return { decl: '', init: '', release: '', expr: `ObRetest(${c.swing},${c.maxAge},-1)` };
    case 'macd_cross_up': case 'macd_cross_down':
      return { decl: `int ${h};`, init: `${h}=iMACD(_Symbol,_Period,${c.fast},${c.slow},${c.signal},PRICE_CLOSE); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`,
        expr: c.type === 'macd_cross_up' ? `(Buf(${h},2)<=Buf2(${h},2) && Buf(${h},1)>Buf2(${h},1))` : `(Buf(${h},2)>=Buf2(${h},2) && Buf(${h},1)<Buf2(${h},1))` };
    case 'bb_below_lower': case 'bb_above_upper':
      return { decl: `int ${h};`, init: `${h}=iBands(_Symbol,_Period,${c.period},0,${c.mult},PRICE_CLOSE); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`,
        expr: c.type === 'bb_below_lower' ? `Close1 < BufN(${h},2,1)` : `Close1 > BufN(${h},1,1)` };
    case 'adx_above':
      return { decl: `int ${h};`, init: `${h}=iADX(_Symbol,_Period,${c.period}); if(${h}==INVALID_HANDLE) return(INIT_FAILED);`, release: `IndicatorRelease(${h});`, expr: `Buf(${h},1) > ${c.level}` };
    case 'stoch_below': case 'stoch_above': return { decl: '', init: '', release: '', expr: `StochK(${c.period}) ${c.type === 'stoch_below' ? '<' : '>'} ${c.level}` };
    case 'engulfing_bull': return { decl: '', init: '', release: '', expr: `Engulf(1)` };
    case 'engulfing_bear': return { decl: '', init: '', release: '', expr: `Engulf(-1)` };
    case 'pinbar_bull': return { decl: '', init: '', release: '', expr: `PinBar(${c.ratio},1)` };
    case 'pinbar_bear': return { decl: '', init: '', release: '', expr: `PinBar(${c.ratio},-1)` };
  }
}

/** Smart-money helpers for the EA — same definitions as server/agent/smc.ts (shift 1 = last closed candle). */
const MQL_SMC = `
double H(int s){ return iHigh(_Symbol,_Period,s); } double Lw(int s){ return iLow(_Symbol,_Period,s); }
double C(int s){ return iClose(_Symbol,_Period,s); } double O(int s){ return iOpen(_Symbol,_Period,s); }
bool PivotHigh(int s,int L){ for(int k=1;k<=L;k++){ if(!(H(s)>H(s+k)) || !(H(s)>=H(s-k))) return(false);} return(true); }
bool PivotLow(int s,int L){ for(int k=1;k<=L;k++){ if(!(Lw(s)<Lw(s+k)) || !(Lw(s)<=Lw(s-k))) return(false);} return(true); }
// most recent swing confirmed by the candle at shift 'by' (pivot shift >= by+L), no older than maxBack from shift 'from'; -1 if none
int LastSwing(int dir,int L,int by,int from,int maxBack){ for(int s=by+L; s-from<=maxBack && s<Bars(_Symbol,_Period)-L-1; s++){ if(dir>0 ? PivotHigh(s,L) : PivotLow(s,L)) return(s);} return(-1); }
int BreakAt(int s,int L){
   int h=LastSwing(1,L,s+1,s,300), l=LastSwing(-1,L,s+1,s,300);
   if(h>=0 && C(s)>H(h) && C(s+1)<=H(h)) return(1);
   if(l>=0 && C(s)<Lw(l) && C(s+1)>=Lw(l)) return(-1);
   return(0);
}
bool ChochAt(int L,int dir){ if(BreakAt(1,L)!=dir) return(false); for(int s=2;s<300;s++){ int b=BreakAt(s,L); if(b!=0) return(b==-dir);} return(false); }
bool SweepAt(int s,int L,int lookback,int dir){
   int j=LastSwing(dir<0?-1:1,L,s+1,s,lookback); if(j<0) return(false);
   if(dir<0) return(Lw(s)<Lw(j) && C(s)>Lw(j));
   return(H(s)>H(j) && C(s)<H(j));
}
bool FvgRetest(int maxAge,int dir){
   for(int k=2;k<=maxAge+1;k++){
      double bottom= dir>0 ? H(k+2) : H(k), top= dir>0 ? Lw(k) : Lw(k+2);
      if(!(top>bottom)) continue;
      bool filled=false; for(int m=k-1;m>=2 && !filled;m--) filled = dir>0 ? Lw(m)<=bottom : H(m)>=top;
      if(filled) continue;
      if(dir>0 ? (Lw(1)<=top && C(1)>=bottom) : (H(1)>=bottom && C(1)<=top)) return(true);
   }
   return(false);
}
bool ObRetest(int L,int maxAge,int dir){
   for(int b=2;b<=maxAge+1;b++){
      if(BreakAt(b,L)!=dir) continue;
      int t=-1; for(int s=b+1;s<=b+10;s++){ if(dir>0 ? C(s)<O(s) : C(s)>O(s)){ t=s; break; } }
      if(t<0) continue;
      double lo=Lw(t), hi=H(t); bool broken=false;
      for(int m=b-1;m>=2 && !broken;m--) broken = dir>0 ? C(m)<lo : C(m)>hi;
      if(broken) continue;
      if(dir>0 ? (Lw(1)<=hi && C(1)>=lo) : (H(1)>=lo && C(1)<=hi)) return(true);
   }
   return(false);
}
double StochK(int p){ double hh=H(iHighest(_Symbol,_Period,MODE_HIGH,p,1)), ll=Lw(iLowest(_Symbol,_Period,MODE_LOW,p,1)); return(hh>ll ? (C(1)-ll)/(hh-ll)*100.0 : 50.0); }
bool Engulf(int dir){ if(dir>0) return(C(2)<O(2) && C(1)>O(1) && C(1)>=O(2) && O(1)<=C(2)); return(C(2)>O(2) && C(1)<O(1) && C(1)<=O(2) && O(1)>=C(2)); }
bool PinBar(double ratio,int dir){ double r=H(1)-Lw(1); if(r<=0) return(false); double body=MathMax(MathAbs(C(1)-O(1)),r*0.05), lower=MathMin(O(1),C(1))-Lw(1), upper=H(1)-MathMax(O(1),C(1));
   if(dir>0) return(lower>=ratio*body && C(1)>=Lw(1)+r*2.0/3.0); return(upper>=ratio*body && C(1)<=Lw(1)+r/3.0); }
`;

export function ruleToMql5(r: Rule): string {
  const parts = r.entry.map(mqlCond);
  const name = safe(r.name), dir = r.direction === 'long' ? 1 : -1;
  return `//+------------------------------------------------------------------+
//| ${name}  —  generated by PrimePipFX Prime Agent
//| Logic: ${r.direction.toUpperCase()} when ALL conditions are true on the last CLOSED candle;
//| entry at the next candle, stop = ${r.stop.atrMult} x ATR(${r.stop.atrPeriod}), target = ${r.targetR}R, time stop ${r.maxBars} candles.
//| Test it in the Strategy Tester and on a DEMO account first.
//+------------------------------------------------------------------+
#property copyright "PrimePipFX"
#property version   "1.00"
#property strict
#include <Trade/Trade.mqh>

input double RiskPercent      = 1.0;    // risk per trade, % of balance
input double FixedLots        = 0.0;    // >0 = use this lot size instead of risk %
input long   Magic            = ${Math.abs(hash(r.name)) % 900000 + 100000};
input int    MaxSpreadPoints  = 400;    // skip entries when the spread is wider
input int    BrokerUTCOffset  = 2;      // broker server time minus UTC, hours (used by the session filter)
input bool   AllowRealAccount = false;  // safety: refuses to trade a REAL account unless you switch this on

CTrade trade;
datetime lastBar = 0;
int hATR;
${parts.map((p) => p.decl).filter(Boolean).join('\n')}

double Buf(int handle,int shift){ double b[]; if(CopyBuffer(handle,0,shift,1,b)!=1) return(EMPTY_VALUE); return(b[0]); }
double Buf2(int handle,int shift){ double b[]; if(CopyBuffer(handle,1,shift,1,b)!=1) return(EMPTY_VALUE); return(b[0]); }
double BufN(int handle,int buffer,int shift){ double b[]; if(CopyBuffer(handle,buffer,shift,1,b)!=1) return(EMPTY_VALUE); return(b[0]); }
${MQL_SMC}
double AvgBuf(int handle,int shift,int n){ double b[]; if(CopyBuffer(handle,0,shift,n,b)!=n) return(EMPTY_VALUE); double s=0; for(int i=0;i<n;i++) s+=b[i]; return(s/n); }
int Hour1UTC(){ MqlDateTime t; TimeToStruct(iTime(_Symbol,_Period,1)-BrokerUTCOffset*3600,t); return(t.hour); }
double Close1;

int OnInit(){
   if(!AllowRealAccount && AccountInfoInteger(ACCOUNT_TRADE_MODE)==ACCOUNT_TRADE_MODE_REAL){ Alert("${name}: real account blocked. Test on demo, or set AllowRealAccount=true."); return(INIT_FAILED); }
   trade.SetExpertMagicNumber(Magic);
   hATR=iATR(_Symbol,_Period,${r.stop.atrPeriod}); if(hATR==INVALID_HANDLE) return(INIT_FAILED);
   ${parts.map((p) => p.init).filter(Boolean).join('\n   ')}
   return(INIT_SUCCEEDED);
}
void OnDeinit(const int reason){ IndicatorRelease(hATR); ${parts.map((p) => p.release).filter(Boolean).join(' ')} }

bool HasPosition(ulong &ticket,datetime &opened){
   for(int i=PositionsTotal()-1;i>=0;i--){ ulong t=PositionGetTicket(i); if(PositionSelectByTicket(t) && PositionGetString(POSITION_SYMBOL)==_Symbol && PositionGetInteger(POSITION_MAGIC)==Magic){ ticket=t; opened=(datetime)PositionGetInteger(POSITION_TIME); return(true);} }
   return(false);
}
double LotsFor(double stopDist){
   if(FixedLots>0) return(FixedLots);
   double tv=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_VALUE), ts=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE);
   double step=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP), mn=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN), mx=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX);
   if(tv<=0||ts<=0||stopDist<=0) return(mn);
   double risk=AccountInfoDouble(ACCOUNT_BALANCE)*RiskPercent/100.0;
   double lots=risk/((stopDist/ts)*tv); lots=MathFloor(lots/step)*step;
   return(MathMax(mn,MathMin(mx,lots)));
}

void OnTick(){
   datetime bar=iTime(_Symbol,_Period,0); if(bar==lastBar) return; lastBar=bar;   // act once per new candle
   ulong ticket; datetime opened;
   if(HasPosition(ticket,opened)){
      int held=iBarShift(_Symbol,_Period,opened);
      if(held>=${r.maxBars}) trade.PositionClose(ticket);                         // time stop
      return;
   }
   Close1=iClose(_Symbol,_Period,1);
   bool signal = ${parts.map((p) => p.expr).join('\n              && ')};
   if(!signal) return;
   if(SymbolInfoInteger(_Symbol,SYMBOL_SPREAD)>MaxSpreadPoints) return;
   double atr=Buf(hATR,1); if(atr==EMPTY_VALUE||atr<=0) return;
   double stopDist=atr*${r.stop.atrMult};
   double price=${dir > 0 ? 'SymbolInfoDouble(_Symbol,SYMBOL_ASK)' : 'SymbolInfoDouble(_Symbol,SYMBOL_BID)'};
   double sl=NormalizeDouble(price${dir > 0 ? '-' : '+'}stopDist,_Digits), tp=NormalizeDouble(price${dir > 0 ? '+' : '-'}stopDist*${r.targetR},_Digits);
   double lots=LotsFor(stopDist);
   if(!trade.${dir > 0 ? 'Buy' : 'Sell'}(lots,_Symbol,price,sl,tp,"${ident(r.name)}")) Print("${name}: order failed ",trade.ResultRetcode()," ",trade.ResultRetcodeDescription());
}
`;
}

function pineCond(c: Condition): string {
  switch (c.type) {
    case 'price_above_ema': return `close > ta.ema(close, ${c.period})`;
    case 'price_below_ema': return `close < ta.ema(close, ${c.period})`;
    case 'ema_cross_up': return `ta.crossover(ta.ema(close, ${c.fast}), ta.ema(close, ${c.slow}))`;
    case 'ema_cross_down': return `ta.crossunder(ta.ema(close, ${c.fast}), ta.ema(close, ${c.slow}))`;
    case 'rsi_below': return `ta.rsi(close, ${c.period}) < ${c.level}`;
    case 'rsi_above': return `ta.rsi(close, ${c.period}) > ${c.level}`;
    case 'breakout_high': return `close > ta.highest(high, ${c.lookback})[1]`;
    case 'breakout_low': return `close < ta.lowest(low, ${c.lookback})[1]`;
    case 'atr_above_avg': return `ta.atr(${c.period}) > ta.sma(ta.atr(${c.period}), ${c.period * 3}) * ${c.mult}`;
    case 'hours_utc': return c.from <= c.to ? `(hour(time, "UTC") >= ${c.from} and hour(time, "UTC") <= ${c.to})` : `(hour(time, "UTC") >= ${c.from} or hour(time, "UTC") <= ${c.to})`;
    case 'liquidity_sweep_low': return `(not na(ta.valuewhen(not na(ta.pivotlow(low, ${c.swing}, ${c.swing})), low[${c.swing}], 0)) and low < ta.valuewhen(not na(ta.pivotlow(low, ${c.swing}, ${c.swing})), low[${c.swing}], 0)[1] and close > ta.valuewhen(not na(ta.pivotlow(low, ${c.swing}, ${c.swing})), low[${c.swing}], 0)[1])`;
    case 'liquidity_sweep_high': return `(not na(ta.valuewhen(not na(ta.pivothigh(high, ${c.swing}, ${c.swing})), high[${c.swing}], 0)) and high > ta.valuewhen(not na(ta.pivothigh(high, ${c.swing}, ${c.swing})), high[${c.swing}], 0)[1] and close < ta.valuewhen(not na(ta.pivothigh(high, ${c.swing}, ${c.swing})), high[${c.swing}], 0)[1])`;
    case 'bos_up': case 'choch_up': return `ta.crossover(close, ta.valuewhen(not na(ta.pivothigh(high, ${c.swing}, ${c.swing})), high[${c.swing}], 0)[1])`;
    case 'bos_down': case 'choch_down': return `ta.crossunder(close, ta.valuewhen(not na(ta.pivotlow(low, ${c.swing}, ${c.swing})), low[${c.swing}], 0)[1])`;
    case 'fvg_retest_bull': return `(low[1] > high[3] and low <= low[1] and close >= high[3])`;
    case 'fvg_retest_bear': return `(high[1] < low[3] and high >= high[1] and close <= low[3])`;
    case 'ob_retest_bull': return `(close[1] < open[1] and low <= high[1] and close >= low[1] and close > open)`;
    case 'ob_retest_bear': return `(close[1] > open[1] and high >= low[1] and close <= high[1] and close < open)`;
    case 'macd_cross_up': return `ta.crossover(ta.ema(close, ${c.fast}) - ta.ema(close, ${c.slow}), ta.sma(ta.ema(close, ${c.fast}) - ta.ema(close, ${c.slow}), ${c.signal}))`;
    case 'macd_cross_down': return `ta.crossunder(ta.ema(close, ${c.fast}) - ta.ema(close, ${c.slow}), ta.sma(ta.ema(close, ${c.fast}) - ta.ema(close, ${c.slow}), ${c.signal}))`;
    case 'bb_below_lower': return `close < ta.sma(close, ${c.period}) - ${c.mult} * ta.stdev(close, ${c.period})`;
    case 'bb_above_upper': return `close > ta.sma(close, ${c.period}) + ${c.mult} * ta.stdev(close, ${c.period})`;
    case 'adx_above': return `adx${c.period} > ${c.level}`;
    case 'stoch_below': return `ta.stoch(close, high, low, ${c.period}) < ${c.level}`;
    case 'stoch_above': return `ta.stoch(close, high, low, ${c.period}) > ${c.level}`;
    case 'engulfing_bull': return `(close[1] < open[1] and close > open and close >= open[1] and open <= close[1])`;
    case 'engulfing_bear': return `(close[1] > open[1] and close < open and close <= open[1] and open >= close[1])`;
    case 'pinbar_bull': return `((math.min(open, close) - low) >= ${c.ratio} * math.max(math.abs(close - open), (high - low) * 0.05) and close >= low + (high - low) * 2 / 3)`;
    case 'pinbar_bear': return `((high - math.max(open, close)) >= ${c.ratio} * math.max(math.abs(close - open), (high - low) * 0.05) and close <= low + (high - low) / 3)`;
  }
}
export function ruleToPine(r: Rule): string {
  const long = r.direction === 'long';
  return `//@version=5
// ${safe(r.name)} — generated by PrimePipFX Prime Agent. Same logic as the Prime Agent backtester.
strategy("${safe(r.name)}", overlay=true, process_orders_on_close=false, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.cash_per_order, commission_value=0)
${[...new Set(r.entry.filter((c) => c.type === 'adx_above').map((c: any) => c.period))].map((p) => `[_dip${p}, _dim${p}, adx${p}] = ta.dmi(${p}, ${p})`).join('\n')}
${r.entry.some((c) => /fvg_|ob_|choch_/.test(c.type)) ? '// Note: FVG / order-block / CHoCH checks here are simplified visual aids. The MT5 robot and the Prime Agent backtester use the full definitions.' : ''}
signal = ${r.entry.map(pineCond).join('\n     and ')}
atrv = ta.atr(${r.stop.atrPeriod})
var int entryBar = na
if signal and strategy.position_size == 0
    stopDist = atrv * ${r.stop.atrMult}
    strategy.entry("${long ? 'Long' : 'Short'}", ${long ? 'strategy.long' : 'strategy.short'})
    strategy.exit("Exit", "${long ? 'Long' : 'Short'}", stop=close ${long ? '-' : '+'} stopDist, limit=close ${long ? '+' : '-'} stopDist * ${r.targetR})
    entryBar := bar_index
if strategy.position_size != 0 and not na(entryBar) and bar_index - entryBar >= ${r.maxBars}
    strategy.close_all(comment="Time stop")
plotshape(signal, title="Signal", style=${long ? 'shape.triangleup' : 'shape.triangledown'}, location=${long ? 'location.belowbar' : 'location.abovebar'}, color=${long ? 'color.lime' : 'color.red'}, size=size.small)
alertcondition(signal, "${safe(r.name)} signal", "${safe(r.name)}: setup on {{ticker}} {{interval}} at {{close}}")
`;
}
function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

/** How often a setup happens and how it performed, split by session, weekday and month (from backtest trades). */
export function setupStats(trades: { entryTime: number; r: number; reason: string }[]) {
  const sess = (h: number) => (h < 7 ? 'Asia (00-07 UTC)' : h < 12 ? 'London (07-12 UTC)' : h < 17 ? 'New York (12-17 UTC)' : 'Late (17-24 UTC)');
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const agg = (key: (t: any) => string) => {
    const m = new Map<string, { trades: number; wins: number; losses: number; totalR: number }>();
    for (const t of trades) { const k = key(t); const v = m.get(k) || { trades: 0, wins: 0, losses: 0, totalR: 0 }; v.trades++; if (t.r > 0) v.wins++; else v.losses++; v.totalR += t.r; m.set(k, v); }
    return [...m.entries()].map(([k, v]) => ({ key: k, ...v, winRate: Math.round((v.wins / v.trades) * 1000) / 10, totalR: Math.round(v.totalR * 100) / 100 }));
  };
  const wins = trades.filter((t) => t.r > 0).length;
  const span = trades.length > 1 ? (trades[trades.length - 1].entryTime - trades[0].entryTime) / 86_400_000 : 0;
  return {
    occurrences: trades.length, wins, losses: trades.length - wins, winLossRatio: trades.length - wins ? Math.round((wins / (trades.length - wins)) * 100) / 100 : null,
    perMonth: span > 0 ? Math.round((trades.length / (span / 30.44)) * 10) / 10 : null,
    exits: agg((t) => t.reason), bySession: agg((t) => sess(new Date(t.entryTime).getUTCHours())), byWeekday: agg((t) => days[new Date(t.entryTime).getUTCDay()]),
    byMonth: agg((t) => new Date(t.entryTime).toISOString().slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key)).slice(-18),
  };
}

/** Robustness: (1) parameter grid around the stop and target, (2) Monte Carlo reshuffles of the trade order for a realistic drawdown range. */
import { backtest as bt, type Bar as B } from './backtest.js';
export function robustness(rule: Rule, bars: B[], cost = 0.05) {
  const stops = [1, 1.5, 2, 2.5, 3], targets = [1, 1.5, 2, 2.5, 3];
  const grid = stops.map((sm) => targets.map((tr) => { const r = bt({ ...rule, stop: { ...rule.stop, atrMult: sm }, targetR: tr }, bars, { costPerTradeR: cost }); return { atrMult: sm, targetR: tr, trades: r.all.trades, avgR: r.all.avgR, winRate: r.all.winRate, totalR: r.all.totalR }; }));
  const cells = grid.flat().filter((c) => c.trades >= 10);
  const positive = cells.filter((c) => (c.avgR ?? 0) > 0).length;
  const base = bt(rule, bars, { costPerTradeR: cost });
  const rs = base.trades.map((t) => t.r);
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const dds: number[] = [];
  if (rs.length >= 10) for (let k = 0; k < 500; k++) {
    const a = rs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    let eq = 0, peak = 0, dd = 0; for (const r of a) { eq += r; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); } dds.push(dd);
  }
  dds.sort((x, y) => x - y);
  const pct = (p: number) => (dds.length ? Math.round(dds[Math.min(dds.length - 1, Math.floor(p * dds.length))] * 100) / 100 : null);
  const share = cells.length ? positive / cells.length : 0;
  return {
    grid, cellsTested: cells.length, profitableCells: positive,
    verdict: cells.length < 5 ? 'Not enough trades across the settings to judge robustness.' : share >= 0.7 ? 'Robust: most nearby settings are also profitable, so the result is not one lucky setting.' : share >= 0.4 ? 'Mixed: it only works in part of the settings range. Prefer the middle of the profitable area.' : 'Fragile: most nearby settings lose. The headline result is likely curve-fitted.',
    drawdown: { actual: base.all.maxDrawdownR, median: pct(0.5), worst5pct: pct(0.95) },
  };
}
