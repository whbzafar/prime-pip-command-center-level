import {IndicatorSeries,getSupportedIndicators,registerIndicator,type KLineData,type Chart} from 'klinecharts'

export const extraStudies:Record<string,[string,string,number,boolean]>={
  ATR:['Average True Range','Volatility',14,false],
  DC:['Donchian Channels','Volatility',20,true],
  WMA:['Weighted Moving Average','Trend',20,true],
  VWMA:['Volume Weighted Moving Average','Volume',20,true],
  VWAP:['Volume Weighted Average Price · UTC day','Volume',1,true],
  CMF:['Chaikin Money Flow','Volume',20,false],
  CMO:['Chande Momentum Oscillator','Momentum',14,false],
  AROON:['Aroon Up / Down','Momentum',25,false],
}
const DAY=86400000
export function calculate(name:string,bars:KLineData[],period:number){
  let atr=0,total=0,volume=0
  return bars.map((bar,i)=>{
    if(name==='ATR'){
      const prev=bars[i-1]?.close??bar.close
      const range=Math.max(bar.high,prev)-Math.min(bar.low,prev)
      atr=i<period?atr+range/period:(atr*(period-1)+range)/period
      return i+1<period?{}:{value:atr}
    }
    if(name==='VWAP'){
      if(i&&Math.floor(bars[i-1].timestamp/DAY)!==Math.floor(bar.timestamp/DAY)){total=0;volume=0}
      const v=bar.volume||0
      total+=(bar.high+bar.low+bar.close)/3*v
      volume+=v
      return volume?{value:total/volume}:{}
    }
    const start=i-period+1
    if(start<0||(!start&&(name==='CMO'||name==='AROON')))return {}
    let high=-Infinity,low=Infinity,hi=0,lo=0,n=0,d=0
    for(let j=name==='AROON'?start-1:start;j<=i;j++){
      const b=bars[j],v=b.volume||0
      if(b.high>=high){hi=j;high=b.high}
      if(b.low<=low){lo=j;low=b.low}
      if(name==='WMA'){const w=j-start+1;n+=w*b.close;d+=w}
      if(name==='VWMA'){n+=v*b.close;d+=v}
      if(name==='CMF'){n+=b.high===b.low?0:v*(2*b.close-b.high-b.low)/(b.high-b.low);d+=v}
      if(name==='CMO'){const delta=b.close-bars[j-1].close;n+=100*delta;d+=Math.abs(delta)}
    }
    if(name==='DC')return {upper:high,middle:(high+low)/2,lower:low}
    if(name==='AROON')return {up:100*(period-i+hi)/period,down:100*(period-i+lo)/period}
    return d?{value:n/d}:{}
  })
}
export const priceStudy=(name:string)=>extraStudies[name]?.[3]??['MA','EMA','SMA','BOLL','SAR','BBI','AVP'].includes(name)
export function availableStudies(){
  const supported=new Set(getSupportedIndicators())
  for(const [name,[,,period,price]] of Object.entries(extraStudies)){
    if(supported.has(name))continue
    const keys=name==='DC'?['upper','middle','lower']:name==='AROON'?['up','down']:['value']
    registerIndicator({
      name,shortName:name,series:price?IndicatorSeries.Price:IndicatorSeries.Normal,calcParams:name==='VWAP'?[]:[period],
      figures:keys.map(key=>({key,type:'line',title:(key==='value'?name:key)+' '})),
      calc:(data,ind)=>calculate(name,data,Number(ind.calcParams[0])||period)
    })
  }
  return getSupportedIndicators().sort()
}
export function addStudy(chart:Chart,name:string){
  const main=priceStudy(name)
  const id=chart.createIndicator(name,main,main?{id:'candle_pane'}:{height:105})
  if(!id||!chart.getIndicatorByPaneId(id,name))throw Error(name+' could not be applied.')
  return id
}
