import {walletOnramp} from './walletOnramp.js';
import { Router, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { isActiveCommunityMember, type StoredUser } from '../authService.js';

type DB = import('node:sqlite').DatabaseSync;
type Actor = { id: string; admin: boolean };
const fail = (reason: string): never => {
  throw new RangeError(reason);
};
export function units(value: unknown) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,6})(\.\d{1,6})?$/.test(value))
    return fail('Enter a positive amount with up to six decimals.');
  const [whole, fraction = ''] = value.split('.');
  const n = Number(whole) * 1e6 + Number(fraction.padEnd(6, '0'));
  if (!n || n > 1e12) return fail('Enter between 0.000001 and 1,000,000 USDT.');
  return n;
}
export function book(db: DB) {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  db.exec(
    'CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, owner TEXT, side TEXT, total INTEGER, remaining INTEGER CHECK(remaining>=0), created INTEGER, cancelled INTEGER DEFAULT 0);' +
      'CREATE INDEX IF NOT EXISTS mine ON orders(owner,created); CREATE INDEX IF NOT EXISTS available ON orders(created) WHERE remaining>0 AND cancelled=0;' +
      'CREATE TABLE IF NOT EXISTS fills(id TEXT PRIMARY KEY, buy TEXT REFERENCES orders(id), sell TEXT REFERENCES orders(id), amount INTEGER, step INTEGER DEFAULT 0, created INTEGER, updated INTEGER);' +
      'CREATE INDEX IF NOT EXISTS buys ON fills(buy); CREATE INDEX IF NOT EXISTS sells ON fills(sell);' +
      'CREATE TABLE IF NOT EXISTS actions(actor TEXT, nonce TEXT, created INTEGER, PRIMARY KEY(actor,nonce));',
  );
  const find = (id: string) =>
    db.prepare('SELECT * FROM orders WHERE id=? AND remaining>0 AND cancelled=0').get(id) as any;
  function match(buy: string, sell: string, amount: number, now: number) {
    const a = find(buy),
      b = find(sell);
    if (
      a?.side !== 'BUY' ||
      b?.side !== 'SELL' ||
      a.owner === b.owner ||
      amount > Math.min(a.remaining, b.remaining)
    )
      fail('Offer changed or unavailable. Refresh the board and check the amount.');
    db.prepare('UPDATE orders SET remaining=remaining-? WHERE id IN (?,?)').run(amount, buy, sell);
    db.prepare('INSERT INTO fills(id,buy,sell,amount,created,updated) VALUES(?,?,?,?,?,?)').run(
      randomUUID(),
      buy,
      sell,
      amount,
      now,
      now,
    );
  }
  function act(user: Actor, data: any) {
    const now = Date.now();
    if (typeof data?.nonce !== 'string' || !/^[a-f0-9-]{36}$/.test(data.nonce)) fail('Missing request ID.');
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!db.prepare('INSERT OR IGNORE INTO actions VALUES(?,?,?)').run(user.id, data.nonce, now).changes) {
        db.exec('ROLLBACK');
        return false;
      }
      if (
        !user.admin &&
        Number(
          db
            .prepare('SELECT COUNT(*) AS n FROM actions WHERE actor=? AND created>?')
            .get(user.id, now - 60000)?.n,
        ) > 20
      )
        fail('Please wait a minute.');
      const { kind, id } = data;
      if (kind === 'BUY' || kind === 'SELL') {
        if (
          Number(
            db
              .prepare('SELECT COUNT(*) AS n FROM orders WHERE owner=? AND remaining>0 AND cancelled=0')
              .get(user.id)?.n,
          ) >= 10
        )
          fail('Cancel an open request first. Limit 10.');
        const n = units(data.amount),
          key = randomUUID();
        db.prepare('INSERT INTO orders(id,owner,side,total,remaining,created) VALUES(?,?,?,?,?,?)').run(
          key,
          user.id,
          kind,
          n,
          n,
          now,
        );
        if (kind === 'BUY' && id) match(key, id, n, now);
      } else if (kind === 'cancel') {
        if (
          !db
            .prepare('UPDATE orders SET cancelled=1 WHERE owner=? AND id=? AND remaining>0 AND cancelled=0')
            .run(user.id, id).changes
        )
          fail('No open quantity to cancel.');
      } else if (user.admin && kind === 'pair') {
        match(data.buy, data.sell, units(data.amount), now);
      } else if (user.admin && kind === 'advance' && [0, 1, 2].includes(data.step)) {
        if (
          !db.prepare('UPDATE fills SET step=step+1,updated=? WHERE id=? AND step=?').run(now, id, data.step)
            .changes
        )
          fail('Stage changed. Refresh to continue.');
      } else fail('Action unavailable.');
      db.exec('COMMIT');
      return true;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function view(user: Actor) {
    const board = db
      .prepare(
        "SELECT id,remaining,created FROM orders WHERE side='SELL' AND cancelled=0 AND remaining>0 AND owner<>? ORDER BY created DESC LIMIT 100",
      )
      .all(user.id);
    const mine = db
      .prepare(
        'SELECT id,side,total,remaining,cancelled,created FROM orders WHERE owner=? ORDER BY (remaining>0 AND cancelled=0) DESC,created DESC LIMIT 100',
      )
      .all(user.id);
    const joins = ' FROM fills f JOIN orders b ON b.id=f.buy JOIN orders s ON s.id=f.sell ';
    const fills = db
      .prepare(
        "SELECT f.id,f.amount,f.step,f.updated,CASE WHEN b.owner=? THEN 'BUY' ELSE 'SELL' END side,CASE WHEN b.owner=? THEN b.id ELSE s.id END ticket" +
          joins +
          'WHERE b.owner=? OR s.owner=? ORDER BY (step<3) DESC,f.updated DESC LIMIT 100',
      )
      .all(user.id, user.id, user.id, user.id);
    const admin = user.admin
      ? {
          queue: db
            .prepare('SELECT * FROM orders WHERE cancelled=0 AND remaining>0 ORDER BY created LIMIT 200')
            .all(),
          matches: db
            .prepare(
              'SELECT f.*,b.owner buyer,s.owner seller' +
                joins +
                'ORDER BY (step<3) DESC,f.updated DESC LIMIT 200',
            )
            .all(),
          fees: Number(db.prepare('SELECT COUNT(*)*2 AS fees FROM fills WHERE step=3').get()?.fees),
        }
      : undefined;
    return { board, mine, fills, admin };
  }
  return { act, view };
}

export function walletPractice(
  auth: (req: Request) => Promise<StoredUser | null>,
  names: () => Map<string, string>,
) {
  const router = Router(),
    listeners = new Set<Response>();
  let store: ReturnType<typeof book> | undefined;
  router.use(async (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const user = await auth(req).catch(() => null);
    if (!user) return res.sendStatus(401);
    const admin = !!(user.isDeveloper || user.role === 'ADMIN' || user.role === 'DEVELOPER');
    if (user.subscriptionStatus === 'SUSPENDED' || (!admin && !isActiveCommunityMember(user)))
      return res.sendStatus(403);
    res.locals.actor = { id: user.id, admin };
    next();
  });
  walletOnramp(router);
  router.get('/events', (req, res) => {
    res.set({
      'Content-Type': 'text/event-stream',
      'X-Accel-Buffering': 'no',
      'Cache-Control': 'no-store, no-transform',
    });
    res.write('retry: 5000\n\ndata: ready\n\n');
    listeners.add(res);
    const timer = setInterval(() => res.write(': heartbeat\n\n'), 25000);
    const end = setTimeout(() => res.end(), 300000);
    res.on('close', () => {
      listeners.delete(res);
      clearInterval(timer);
      clearTimeout(end);
    });
  });
  router.route('/').get(handle).post(handle);
  function handle(req: Request, res: Response) {
    try {
      if (!store) {
        mkdirSync('data', { recursive: true });
        const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
        store = book(
          new sqlite.DatabaseSync(
            process.env.NODE_ENV === 'production' ? 'data/wallet-practice.sqlite' : ':memory:',
          ),
        );
      }
      const actor = res.locals.actor;
      if (req.method === 'POST') {
        if (!req.is('application/json') || req.headers['x-wallet-mode'] !== 'practice')
          return res.sendStatus(400);
        if (store.act(actor, req.body)) for (const listener of listeners) listener.write('data: changed\n\n');
      }
      const result = store.view(actor);
      if (result.admin) {
        const labels = names();
        for (const row of [...result.admin.queue, ...result.admin.matches])
          for (const k of ['owner', 'buyer', 'seller'])
            if (row[k]) row[k + 'Name'] = labels.get(String(row[k])) || 'Member';
      }
      return res.json(result);
    } catch (e) {
      if (e instanceof RangeError) return res.status(409).json({ error: e.message });
      return res.status(503).json({ error: 'Practice board unavailable. Refresh before trying again.' });
    }
  }
  return router;
}
