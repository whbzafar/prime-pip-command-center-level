import { durableEnabled, redisCmd } from '../durableStore.js';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { TRIAL_MINUTES } from '../authService.js';

const knownExpiries = new Map<string, number>();

export async function startSubscriberSbtTrial(userId: string, now = Date.now()): Promise<number> {
  const known = knownExpiries.get(userId);
  if (known !== undefined) return known;
  const candidate = now + TRIAL_MINUTES * 60_000;
  let expiry: number;
  if (durableEnabled) {
    const key = `ppfx:sbt:trial:${userId}`;
    // Keep the record after expiration so opening another device cannot restart it.
    expiry = await redisCmd(['SET', key, candidate, 'NX']) === 'OK' ? candidate : Number(await redisCmd(['GET', key]));
    if (!(expiry > 0)) throw new Error('SBT trial storage is unavailable.');
  } else {
    const trials = safeReadJsonFile<Record<string, number>>('sbt_trials.json', {});
    expiry = Object.hasOwn(trials, userId) ? trials[userId] : candidate;
    if (expiry === candidate) {
      trials[userId] = expiry;
      safeWriteJsonFile('sbt_trials.json', trials);
    }
  }
  knownExpiries.set(userId, expiry);
  if (knownExpiries.size > 2000) knownExpiries.delete(knownExpiries.keys().next().value!);
  return expiry;
}
