import {describe,it,expect} from 'vitest'
import {parseDevice,destination} from './deviceActions'
describe('Device commands',()=>{
  it.each(['open Google','Google kholo','Google کھولو','Open Google and search for charts','google par charts search karo','Search for candles','search maps for Lahore','Search YouTube for charts'])('%s',t=>expect(parseDevice(t)?.kind).toBe('web'))
  it.each(['open javascript:alert(1)','I want you to explain Google','open http://example.com','open https://user@example.com','open https://127.0.0.1','open google.evil.com','search my files'])('ignores %s',t=>expect(parseDevice(t)).toBeNull())
  it.each([['Open Facebook','www.facebook.com'],['facebook kholo','www.facebook.com'],['فیس بک کھولو','www.facebook.com'],['open youtube and play my video','www.youtube.com'],['play song test on youtube','www.youtube.com'],['Open Instagram','www.instagram.com'],['Search Facebook for a & b','www.facebook.com'],['Search YouTube for robotics','www.youtube.com'],['search AI tutorials','www.google.com']])('routes %s to %s',(t,host)=>{const a=parseDevice(t);expect(a?.kind==='web'&&new URL(destination(a)).hostname).toBe(host)})
  it('requires explicit review of custom websites',()=>expect(parseDevice('open https://example.org/test')).toEqual({kind:'address',url:'https://example.org/test'}))
  it.each(['Google Chrome ओपन करें।','Open Google Chrome','chrome kholo','گوگل کروم کھولیں'])('routes desktop request %s',t=>expect(parseDevice(t)).toEqual({kind:'pc',text:'Open Google Chrome'}))
  it('keeps searches on the expected origin',()=>{
    const a=parseDevice('Search Google for A &next=https://example.org')
    if(a?.kind!=='web')throw Error()
    const u=new URL(destination(a))
    expect(u.origin).toBe('https://www.google.com')
    expect([...u.searchParams.keys()]).toEqual(['q'])
    expect(u.searchParams.get('q')).toBe(a.text)
  })
  it('separates desktop requests and mobile share',()=>{
    expect(parseDevice('Open Notepad')?.kind).toBe('pc')
    expect(parseDevice('Share text Hi')).toEqual({kind:'share',text:'Hi'})
  })
})
