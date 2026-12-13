import { expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { book, units } from './walletPractice';
vi.mock('../authService.js', () => ({ isActiveCommunityMember: () => true }));
const seller = { id: 'private-seller', admin: false };
const buyer = { id: 'private-buyer', admin: false };
const admin = { id: 'admin', admin: true };
const sqlite =
  Number(process.versions.node.split('.')[0]) >= 22
    ? (process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite'))
    : undefined;
it('uses exact millionths and rejects ambiguous amounts', () => {
  expect(units('700.000001')).toBe(700000001);
  for (const amount of ['-1', '0', '1e3', '1.0000001', '1000001', 'NaN', 0, null])
    expect(() => units(amount)).toThrow();
});
it.skipIf(!sqlite)(
  'matches once, keeps identities private and prevents overdrafts or skipped review steps',
  () => {
    const db = new sqlite!.DatabaseSync(':memory:');
    const { act, view } = book(db);
    const sale = { kind: 'SELL', amount: '700', nonce: randomUUID() };
    act(seller, sale);
    expect(act(seller, sale)).toBe(false);
    expect(view(buyer).board).toHaveLength(1);
    const id = view(buyer).board[0].id;
    const buy = { kind: 'BUY', id, amount: '300', nonce: randomUUID() };
    expect(() => act(seller, buy)).toThrow();
    act(buyer, buy);
    expect(view(buyer).board[0].remaining).toBe(units('400'));
    expect(() => act(buyer, { ...buy, nonce: randomUUID(), amount: '401' })).toThrow();
    expect(view(buyer).mine).toHaveLength(1);
    expect(JSON.stringify(view(buyer))).not.toContain(seller.id);
    expect(JSON.stringify(view(seller))).not.toContain(buyer.id);
    const fill = view(admin).admin!.matches[0];
    const next = { kind: 'advance', id: fill.id, step: 0, nonce: randomUUID() };
    expect(() => act(buyer, next)).toThrow();
    expect(() => act(admin, { ...next, step: 2 })).toThrow();
    for (let step = 0; step < 3; step++) act(admin, { ...next, step, nonce: randomUUID() });
    expect(view(admin).admin!.fees).toBe(2);
    expect(view(seller).fills[0].step).toBe(3);
    act(buyer, { kind: 'BUY', amount: '400', nonce: randomUUID() });
    const order = view(admin).admin!.queue.find((r) => r.side === 'BUY')!;
    act(admin, { kind: 'pair', buy: order.id, sell: id, amount: '200', nonce: randomUUID() });
    expect(view(buyer).board[0].remaining).toBe(units('200'));
    expect(() => act(buyer, { kind: 'cancel', id, nonce: randomUUID() })).toThrow();
    act(seller, { kind: 'cancel', id, nonce: randomUUID() });
    expect(view(buyer).board).toEqual([]);
    expect(view(buyer).fills).toHaveLength(2);
    db.close();
  },
);
