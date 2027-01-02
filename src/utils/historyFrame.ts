export function historyFrame(value:string){
 const frames:Record<string,string>={'1':'M1','3':'M3','5':'M5','15':'M15','30':'M30','60':'H1','120':'H2','180':'H3','240':'H4',D:'D1',W:'W1',M:'MN1','1M':'MN1'}
 const v=frames[value]||value.toUpperCase().replace(/^(\d+)([MHDW])$/,'$2$1')
 return Object.values(frames).includes(v)?v:''
}
export function reportLink(text:string){
 const match=/^(Model (10|[1-9])|SBT frequency) · ((?:FOREXCOM|BINANCE):[A-Z0-9]+) · (\w+)/.exec(text)
 if(!match||!historyFrame(match[4]))return
 return {symbol:match[3].split(':')[1],frame:match[4],initial:Number(match[2]||0)}
}
