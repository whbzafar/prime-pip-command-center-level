import type {Chart} from 'klinecharts'
import {snapshotOverlays,type SavedOverlay} from './chartPersist'
import {getSelected} from './chartTools'

// The simulator's draggable SL, TP and entry lines belong to the running trade.
function objects(chart:Chart){
  const map=(chart as any)._chartStore?.getOverlayStore?.()._instances
  if(!(map instanceof Map))throw Error('Drawing store unavailable')
  return [...map.values()].flat().filter(o=>o.name!=='ppfxLevel'&&o.groupId!=='replay-position')
}
export function clearReplayObjects(chart:Chart){
  for(const o of objects(chart))chart.removeOverlay(o.id)
}
export function replayStore(chart:Chart,user:string,onList:(ids:string[],selected:string|null)=>void,status:(s:string)=>void){
  let key='',last='',ids='',error=false
  function snapshot(){
    const all=objects(chart).filter(o=>o.currentStep===-1)
    const drawings=snapshotOverlays(chart,true)
    if(drawings.length!==all.length)throw Error('Waiting for dated points')
    const selection=getSelected(chart)
    const names=all.map(o=>o.id)
    const selected=names.includes(selection?.id)?selection!.id:null
    const signature=JSON.stringify([names,selected])
    if(ids!==signature){ids=signature;onList(names,selected)}
    return JSON.stringify(drawings)
  }
  function save(){
    if(!key||!chart.getDataList().length)return
    try{
      const json=snapshot()
      if(json!==last){localStorage.setItem(key,json);last=json;status('Saved on this device')}
      else if(error)status('Auto-save on')
      error=false
    }catch{error=true;status('Drawing save pending · check storage and chart points')}
  }
  function pause(){
    save();key='';last='';ids=''
    clearReplayObjects(chart)
    const pending=(chart as any)._chartStore?.getOverlayStore?.()._progressInstanceInfo?.instance
    if(pending&&pending.name!=='ppfxLevel')chart.removeOverlay(pending.id)
  }
  function restore(ticker:string){
    const next='ppfx:replay:v2:'+JSON.stringify([user,ticker])
    try{
      const rows:SavedOverlay[]=JSON.parse(localStorage.getItem(next)||'[]')
      for(const row of rows)if(row.name!=='ppfxLevel')chart.createOverlay(row as any,'candle_pane')
      last=snapshot()
      if(JSON.parse(last).length!==rows.length)throw Error('Incomplete restore')
      key=next;status(rows.length?'Restored · auto-save on':'Auto-save on')
    }catch{status('Could not restore all drawings · saving paused')}
  }
  const after=()=>queueMicrotask(save)
  const timer=window.setInterval(save,700)
  window.addEventListener('pointerup',after,true)
  window.addEventListener('pagehide',save)
  document.addEventListener('visibilitychange',save)
  return {save,pause,restore,stop(){
    save();key=''
    window.clearInterval(timer)
    window.removeEventListener('pointerup',after,true)
    window.removeEventListener('pagehide',save)
    document.removeEventListener('visibilitychange',save)
  }}
}
