import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { getDataDir } from './dataPath.js';
import { durableEnabled, redisCmd } from './durableStore.js';

type Target = { number: string; kind: 'member' | 'owner' };
export type Preferences = { revision: string; students: boolean; overrides: Record<string, boolean> };
const key = 'ppfx:wa:delivery:v1';
export function recipientId(number: string) {
  return createHash('sha256')
    .update('wa:v1:' + number)
    .digest('hex');
}
export function enabled(p: Preferences, target: Target) {
  return p.overrides[recipientId(target.number)] ?? (target.kind === 'owner' || p.students);
}
export function decode(raw: unknown): Preferences {
  if (raw === null) return { revision: 'initial', students: true, overrides: {} };
  if (typeof raw !== 'string') throw Error('Missing settings response');
  const p = JSON.parse(raw);
  if (
    !p ||
    typeof p.revision !== 'string' ||
    typeof p.students !== 'boolean' ||
    !p.overrides ||
    typeof p.overrides !== 'object' ||
    Array.isArray(p.overrides) ||
    Object.entries(p.overrides).some(([k, v]) => !/^[a-f0-9]{64}$/.test(k) || typeof v !== 'boolean')
  )
    throw Error('Invalid settings');
  return p;
}
export function update(p: Preferences, people: Target[], body: any): Preferences {
  if (typeof body?.enabled !== 'boolean' || typeof body.target !== 'string') throw Error('Invalid switch');
  if (body.revision !== p.revision) throw Error('Conflict');
  const next = { ...p, overrides: { ...p.overrides }, revision: randomUUID() };
  if (body.target === 'students') {
    next.students = body.enabled;
    next.overrides = {};
    for (const owner of people.filter((x) => x.kind === 'owner'))
      if (!enabled(p, owner)) next.overrides[recipientId(owner.number)] = false;
  } else {
    const person = people.find((x) => recipientId(x.number) === body.target);
    if (!person) throw Error('Unknown recipient');
    if (body.enabled === (person.kind === 'owner' || p.students)) delete next.overrides[body.target];
    else next.overrides[body.target] = body.enabled;
  }
  return next;
}
const filename = () => path.join(getDataDir(), 'wa-delivery.json');
function localRead() {
  try {
    return fs.readFileSync(filename(), 'utf8');
  } catch (e: any) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
export async function readDelivery() {
  return decode(durableEnabled ? await redisCmd(['GET', key]) : localRead());
}
export async function saveDelivery(people: Target[], body: unknown) {
  const old = durableEnabled ? await redisCmd(['GET', key]) : localRead();
  const next = update(decode(old), people, body);
  const serialized = JSON.stringify(next);
  if (durableEnabled) {
    const ok = await redisCmd([
      'EVAL',
      "if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2]) return 1",
      1,
      key,
      old ?? '',
      serialized,
    ]);
    if (Number(ok) !== 1) throw Error('Conflict');
  } else {
    const dst = filename(),
      temp = dst + '.' + next.revision;
    fs.writeFileSync(temp, serialized, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, dst);
  }
  return next;
}
