import {describe,it,expect} from 'vitest'
import {parseDevice,destination} from './deviceActions'
describe('Device commands',()=>{
  it.each(['open Google','Google kholo','Google کھولو','Open Google and search for charts','google par charts search karo','Search for candles','search maps for Lahore','Search YouTube for charts'])('%s',t=>expect(parseDevice(t)?.kind).toBe('web'))
  it.each(['open javascript:alert(1)','I want you to explain Google','open https://example.com','open google.evil.com','search my files'])('ignores %s',t=>expect(parseDevice(t)).toBeNull())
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
