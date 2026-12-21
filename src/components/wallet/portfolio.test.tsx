import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {it,expect,afterEach,vi} from 'vitest';
import {identity,summary,readWatch,type Watch} from './portfolio';
import {fetchBalance} from '../../utils/walletBalance';
import WalletHub from './WalletHub';
const a:Watch={id:'one',net:'ERC20',label:'one',address:'0x'+'a'.repeat(40)};
const b:Watch={...a,id:'two',net:'BEP20'};
const quote={usdt:0,native:0,at:10};
afterEach(()=>vi.unstubAllGlobals());
it('distinguishes zero from unavailable and partial data',()=>{
 expect(summary([a],{}).total).toBeNull();
 expect(summary([a],{[identity(a)]:quote})).toMatchObject({complete:true,total:0});
 expect(summary([a,b],{[identity(a)]:{...quote,usdt:4},[identity(b)]:null})).toMatchObject({complete:false,count:1,total:4});
});
it('deduplicates addresses on the same EVM network only',()=>{
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify([a,{...a,address:a.address.toUpperCase()},b,{},null])});
 expect(readWatch('list')).toEqual([a,b]);
});
it.each(['TRC20','ERC20','BEP20'] as const)('rejects missing %s node data',async net=>{
 vi.stubGlobal('fetch',async()=>Response.json({}));
 await expect(fetchBalance(net,a.address)).rejects.toThrow();
});
it('starts with a read-only overview without opening checkout or practice',()=>{
 const html=renderToStaticMarkup(<WalletHub/>);
 expect(html).toContain('Watched balance');
 expect(html).toContain('Practice deals');
 expect(html).not.toContain('<iframe');
 expect(html).not.toContain('0.00 USDT');
});
