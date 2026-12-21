import { durableEnabled, redisCmd, sealedEnabled, privateListGet, privateListUpdate } from '../durableStore.js';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { TRIAL_MINUTES } from '../authService.js';

const knownExpiries = new Map<string, number>();

/** Inspect access without consuming a subscriber's one-time trial. */
export async function readSubscriberSbtTrial(userId: string): Promise<number> {
  const cached = knownExpiries.get(userId);
  if (cached !== undefined) return cached;
  if (durableEnabled) return Number(await redisCmd(['GET', 'ppfx:sbt:trial:' + userId])) || 0;
  const trials = safeReadJsonFile<Record<string, number>>('sbt_trials.json', {});
  if (Object.hasOwn(trials, userId)) return trials[userId];
  if (!sealedEnabled) return 0;
  const rows = await privateListGet('sbt_trials');
  if (!rows) throw new Error('SBT trial storage is unavailable.');
  return rows.find(row => row.id === userId)?.expiry || 0;
}

export async function startSubscriberSbtTrial(userId: string, now = Date.now(), cap = Infinity): Promise<number> {
  const known = knownExpiries.get(userId);
  if (known !== undefined) return known;
  const candidate = Math.min(cap, now + TRIAL_MINUTES * 60_000);
  let expiry: number;
  if (durableEnabled) {
    const key = `ppfx:sbt:trial:${userId}`;
    // Keep the record after expiration so opening another device cannot restart it.
    expiry = await redisCmd(['SET', key, candidate, 'NX']) === 'OK' ? candidate : Number(await redisCmd(['GET', key]));
    if (!(expiry > 0)) throw new Error('SBT trial storage is unavailable.');
  } else {
    const trials = safeReadJsonFile<Record<string, number>>('sbt_trials.json', {});
    expiry = Object.hasOwn(trials, userId) ? trials[userId] : candidate;
    if (!Object.hasOwn(trials, userId) && sealedEnabled) {
      const rows = await privateListUpdate('sbt_trials', list =>
        list.some(row => row.id === userId) ? list : [...list, {id:userId, expiry:candidate}]);
      expiry = rows.find(row => row.id === userId).expiry;
    } else if (!Object.hasOwn(trials, userId)) {
      trials[userId] = expiry;
      safeWriteJsonFile('sbt_trials.json', trials);
    }
  }
  knownExpiries.set(userId, expiry);
  if (knownExpiries.size > 2000) knownExpiries.delete(knownExpiries.keys().next().value!);
  return expiry;
}
