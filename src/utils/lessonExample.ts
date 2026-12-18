// A Pine comment is inert. Decode only finite OHLC tuples and a short caption.
export type Example = {id:string; bars:number[][]; caption:string}
export function lessonExamples(code:string, ids:string[]):Example[]{
  const examples:Example[]=[]
  for(const line of code.split('\n')){
    const match=/^\s*\/\/ EXAMPLE \[(L\d+)\] (\[.*\]) (.{1,150})$/.exec(line)
    if(!match||!ids.includes(match[1])||examples.some(e=>e.id===match[1])||match[2].length>4000)continue
    try{
      const bars=JSON.parse(match[2])
      if(!Array.isArray(bars)||!bars.length||bars.length>32||!bars.every(b=>Array.isArray(b)&&b.length===4&&
        b.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9)&&b[1]>=Math.max(b[0],b[3])&&b[2]<=Math.min(b[0],b[3]))) continue
      examples.push({id:match[1],bars,caption:match[3]})
    }catch{/* An incomplete line while editing is not a chart. */}
  }
  return examples
}

import type {Lesson} from './courseMap'

// Build only the explicit left-to-right candle colours. Wick lengths and pencil marks
// are illustrative, never inferred market levels.
export function colourPattern(lesson:Lesson,index:number) {
  if(!lesson.approved)throw Error('Approve this drawing first.')
  const marks=(lesson.diagram||[]).filter(m=>m.tool!=='pencil').sort((a,b)=>a.points[0][0]-b.points[0][0])
  if(!marks.length||marks.length>32)throw Error('Draw 1 to 32 candles first.')
  const bars=marks.map(({points:[[x,y],[,end]],tool},i)=>{
    if(y===end||i&&x===marks[i-1].points[0][0])throw Error('Give each candle a body and a distinct horizontal position.')
    const high=1000-Math.min(y,end),low=1000-Math.max(y,end)
    return [tool==='green'?low:high,high+30,low-30,tool==='green'?high:low]
  })
  const checks=marks.map(({tool},i)=>{
    const offset=marks.length-i-1
    return 'close['+offset+'] '+(tool==='green'?'>':'<')+' open['+offset+']'
  })
  const id='[L'+(index+1)+']'
  return [
    '//@version=6',
    'indicator("Prime | Candle sequence", overlay=true)',
    '// '+id+' Only candle direction is matched. No price levels, wicks, or additional lesson conditions.',
    '// EXAMPLE '+id+' '+JSON.stringify(bars)+' '+marks.map(m=>m.tool).join(' then '),
    'matches = '+checks.join(' and '),
    'plotshape(barstate.isconfirmed and matches, title="Sequence", style=shape.diamond, location=location.belowbar, color=color.teal, size=size.small)',
  ].join('\n')
}
