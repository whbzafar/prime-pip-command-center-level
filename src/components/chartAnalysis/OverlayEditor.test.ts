import {expect,it} from 'vitest'
import {parseOverlay} from './OverlayEditor'
it('parses an explicit close average',()=>{
 expect(parseOverlay('//@version=6\nindicator("Sample", overlay=true)\nplot(ta.ema(close, 20))')).toEqual({name:'EMA',calcParams:[20]})
 expect(parseOverlay('plot(ta.sma(close,50))').name).toBe('MA')
})
it('rejects unsupported scripts instead of silently changing the meaning',()=>{
 for(const s of ['plot(ta.ema(close,0))','plot(ta.ema(high,9))','strategy("test")','plot(ta.sma(close,9))\nalert("x")'])expect(()=>parseOverlay(s)).toThrow()
})