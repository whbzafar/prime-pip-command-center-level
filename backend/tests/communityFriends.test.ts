import { describe, expect, it } from 'vitest';
import { mergeAcceptedFriendIds } from '../../server/supabaseCommunityService.js';

describe('durable community friend relationships', () => {
  it('keeps accepted requests visible even if the friendship index row is missing', () => {
    expect(mergeAcceptedFriendIds('me', [], [
      { sender_id: 'friend-a', receiver_id: 'me' },
      { sender_id: 'me', receiver_id: 'friend-b' },
    ])).toEqual(['friend-a', 'friend-b']);
  });

  it('deduplicates persisted friendships and accepted requests', () => {
    expect(mergeAcceptedFriendIds('me', [
      { user_id_1: 'friend-a', user_id_2: 'me' },
    ], [
      { sender_id: 'friend-a', receiver_id: 'me' },
      { sender_id: 'me', receiver_id: 'me' },
    ])).toEqual(['friend-a']);
  });
});
