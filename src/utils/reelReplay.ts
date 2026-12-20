import type {Box} from './sectionDirector'
// Isolated teaching replay. One point per unit, 25 units, fixed example bars.
const prices=[94,96,95,97,100,99,98,100,102,101,103,102,104,103,102,103,104,106,108,110,109,108,109,110,112,114]
export function simulation(step:number,progress:number){
  const end=step<2?15:(step===2?15:21)+Math.floor(4*Math.min(1,Math.max(0,progress)*1.4))
  const bars=prices.slice(0,end+1)
  let balance=10000
  const trades=[]
  for(const [start,direction] of [[15,1],[21,-1]]){
    if(start>end||step<2)continue
    const entry=prices[start],sl=entry-direction*3,tp=entry+direction*6
    const exit=bars.slice(start+1).find(p=>(p-entry)*direction<=-3||(p-entry)*direction>=6)
    const fill=exit===undefined?undefined:(exit-entry)*direction<0?sl:tp
    if(fill!==undefined)balance+=(fill-entry)*direction*25
    trades.push({entry,sl,tp,fill,direction})
  }
  return {bars,balance,trade:trades.at(-1)}
}
export function paintReplay(c:CanvasRenderingContext2D,b:Box,step:number,p:number){
  const {bars,balance,trade}=simulation(step,p)
  c.save();c.translate(b.x,b.y);c.scale(b.w/900,b.h/800)
  c.fillStyle='#091727';c.fillRect(0,0,900,800)
  function label(text:string,x:number,y:number,size:number,color='#e8f4ff'){
    c.font='bold '+size+'px Arial';c.fillStyle=color;c.fillText(text,x,y)
  }
  label('PAPER REPLAY   /   EXAMPLE DATA',40,38,28,'#64e5dd')
  label('$'+balance.toLocaleString('en-US'),40,90,60)
  if(step>0)label('SMA 5',680,100,32,'#ffce6b')
  const y=(v:number)=>630-(v-92)*18
  for(let i=94;i<=116;i+=4){c.fillStyle='#22364c';c.fillRect(35,y(i),818,2)}
  bars.forEach((v,i)=>{
    const x=55+i*25,open=bars[i-1]??v-1
    c.fillStyle=v>=open?'#26d6ae':'#ff6b82'
    c.fillRect(x-1,y(Math.max(v,open)+1),3,(Math.abs(v-open)+2)*18)
    c.fillRect(x-8,y(Math.max(v,open)),16,Math.max(3,Math.abs(v-open)*18))
  })
  if(step>0){
    c.beginPath();bars.slice(4).forEach((_,i)=>c.lineTo(155+i*25,y(bars.slice(i,i+5).reduce((a,b)=>a+b,0)/5)))
    c.strokeStyle='#ffce6b';c.lineWidth=4;c.stroke()
  }
  if(trade){
    const {entry,sl,tp,direction,fill}=trade
    for(const [name,value,color] of [['TP',tp,'#26d6ae'],['SL',sl,'#ff728c'],[direction===1?'BUY':'SELL',entry,'#f7fbff']] as const){
      c.fillStyle=color;c.fillRect(420,y(value),265,3);label(name+' '+value,692,y(value)-14,29,color)
    }
    label(fill===undefined?'Open   /   25 units':fill===tp?'TP hit   +$150':'SL hit   −$75',40,690,44)
  }else label(step?'5 candles ki average':'Starting balance',40,690,40)
  c.restore()
}