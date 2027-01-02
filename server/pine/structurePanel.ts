// Run only the owner's lightweight structure routine on each secondary series.
// A normal request.security here replays the entire strategy for every column.
const frames = [
  ['MN','M'],['W','W'],['D','D'],['H4','240'],['H3','180'],['H2','120'],
  ['H1','60'],['M30','30'],['M15','15'],['M5','5'],['M3','3'],['M1','1'],
];
const defaults = new Set(['W','D','240','60']);
const normalize = (s:string) => s.toUpperCase().replace(/^1([DWM])$/,'$1');
export function structurePanel(source:string) {
  // 6.15 supplies a drawing-free version of the full chart logic. Evaluate it
  // separately because dynamic security calls in a loop lose series in PineTS.
  const start=source.indexOf('\nf_trendTF() =>');
  const end=source.indexOf('\nvar array<string> mtfTf =',start);
  const requests=source.indexOf('\nvar array<int> mtfT =',end);
  const firstCall=source.indexOf('request.security(syminfo.tickerid, tf, f_trendTF()',requests);
  // 6.16 branches between higher and lower intervals. Consume both calls.
  const last=firstCall<0 ? -1 : source.indexOf('\n',source.lastIndexOf('request.security(syminfo.tickerid, tf, f_trendTF()'));
  if(start>0 && end>start && requests>end && last>requests && /^indicator\(".*SBT/m.test(source)){
    const columns=frames.map((_,i)=>'ppSeries'+i);
    const chart=source.slice(0,start)+source.slice(end,requests)+'\n'+
      columns.map(k=>k+' = input.int(0, "Internal structure")').join('\n')+
      '\nvar array<int> mtfT = array.from('+columns.join(', ')+')'+source.slice(last);
    const tiny=source.slice(0,end)+'\nppDirection = f_trendTF()\nvar table ppResult = table.new(position.top_right, 1, 1)\nif barstate.islast\n    table.cell(ppResult, 0, 0, str.tostring(ppDirection))';
    return {chart,tiny,scanner:source.includes('PPFXOUT#'),exact:true};
  }
  if (!source.includes('ppInterval0 = tfMN') || !source.includes('ppSeries11 = request.security')) return;
  const routine = source.match(/^f_mtfTrend\(\) =>.*(?:\n(?:[ \t].*|$))*/m)?.[0];
  if (!routine || !/^mssN\s*=\s*input\.int\(2,/m.test(source)) return;
  const scanner = source.includes('PPFXOUT#');
  const chart = source.replace(/^ppSeries(\d+) = request\.security[^\n]+/gm, 'ppSeries$1 = input.int(0, "Internal structure")')
    .replace(/^(tf(?:W|D|H4|H1)\s*=\s*input\.bool\()false,/gm,'$1true,');
  const tiny = '//@version=6\nindicator("Structure")\nmssN = input.int(2, "Confirmation")\n'+routine+
    '\ndirection = f_mtfTrend()\nvar table result = table.new(position.top_right, 1, 1)\nif barstate.islast\n    table.cell(result, 0, 0, str.tostring(direction))';
  return {chart,tiny,scanner,exact:false};
}
export function panelFrames(market:string, inputs:Record<string,any>={},exact=false) {
  if(inputs.statusMode==='Hide') return [];
  return frames.map(([name,tf],index)=>({name,tf,index}))
    .filter(({name,tf})=>tf!==normalize(market) && (inputs['tf'+name] ?? (defaults.has(tf) || exact && tf==='M')));
}
