// Run only the owner's lightweight structure routine on each secondary series.
// A normal request.security here replays the entire strategy for every column.
const frames = [
  ['MN','M'],['W','W'],['D','D'],['H4','240'],['H3','180'],['H2','120'],
  ['H1','60'],['M30','30'],['M15','15'],['M5','5'],['M3','3'],['M1','1'],
];
const defaults = new Set(['W','D','240','60']);
const normalize = (s:string) => s.toUpperCase().replace(/^1([DWM])$/,'$1');
export function structurePanel(source:string) {
  if (!source.includes('ppInterval0 = tfMN') || !source.includes('ppSeries11 = request.security')) return;
  const routine = source.match(/^f_mtfTrend\(\) =>.*(?:\n(?:[ \t].*|$))*/m)?.[0];
  if (!routine || !/^mssN\s*=\s*input\.int\(2,/m.test(source)) return;
  const scanner = source.includes('PPFXOUT#');
  const chart = source.replace(/^ppSeries(\d+) = request\.security[^\n]+/gm, 'ppSeries$1 = input.int(0, "Internal structure")')
    .replace(/^(tf(?:W|D|H4|H1)\s*=\s*input\.bool\()false,/gm,'$1true,');
  const tiny = '//@version=6\nindicator("Structure")\nmssN = input.int(2, "Confirmation")\n'+routine+
    '\ndirection = f_mtfTrend()\nvar table result = table.new(position.top_right, 1, 1)\nif barstate.islast\n    table.cell(result, 0, 0, str.tostring(direction))';
  return {chart,tiny,scanner};
}
export function panelFrames(market:string, inputs:Record<string,any>={}) {
  if(inputs.statusMode==='Hide') return [];
  return frames.map(([name,tf],index)=>({name,tf,index}))
    .filter(({name,tf})=>tf!==normalize(market) && (inputs['tf'+name] ?? defaults.has(tf)));
}
