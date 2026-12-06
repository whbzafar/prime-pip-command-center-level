import { describe, expect, it } from 'vitest';
import { isConversationMessage } from './liveChatMessages';

describe('Live Chat history', () => {
  it('hides legacy sample posts by their known IDs', () => {
    for (const id of ['msg-welcome-owner', 'msg-1790762027561-c3ik0', 'msg-1790763461530-31g6w', 'msg-1790843310193-oormd', 'msg-1790843914204-mvc3q']) {
      expect(isConversationMessage({ id })).toBe(false);
    }
  });

  it('keeps real conversations and excludes running signals and broadcasts', () => {
    expect(isConversationMessage({ id: 'new-student-message', text: 'Test announcement for our study group' })).toBe(true);
    expect(isConversationMessage({ id: 'new-owner-room-message', userRole: 'ADMIN', text: 'Welcome to class.' })).toBe(true);
    expect(isConversationMessage({ id: 'signals-feed', category: 'SIGNAL' })).toBe(false);
    expect(isConversationMessage({ id: 'owner-broadcast', userRole: 'ADMIN', text: '📢 **OFFICIAL BROADCAST: Class update**' })).toBe(false);
    expect(isConversationMessage({ id: 'owner-signal', userRole: 'ADMIN', text: '📡 **INSTITUTIONAL SIGNAL ALERT**' })).toBe(false);
  });
});
