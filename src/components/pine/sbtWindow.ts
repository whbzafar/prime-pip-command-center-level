export const historyChanged='ppfx:sbt-history-change';
export function chartWindow(sbt:boolean,inputs:Record<string,unknown>){
  // Keep manual date and window settings intact. The full candle history stays on the chart.
  if(!sbt || inputs.useDR || inputs.visWin===false)return 5000;
  try{return sessionStorage.getItem('ppfx:full-sbt')==='1'?5000:1200}catch{return 1200}
}
export function changeWindow(full:boolean){
  try {
    sessionStorage.setItem('ppfx:full-sbt',full?'1':'0');
    window.dispatchEvent(new Event(historyChanged));
  }catch { /* session storage unavailable */ }
}
