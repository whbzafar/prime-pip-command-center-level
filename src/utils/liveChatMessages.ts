const fixtures = new Set([
  'msg-welcome-owner',
  'msg-1790762027561-c3ik0',
  'msg-1790763461530-31g6w',
  'msg-1790843310193-oormd',
  'msg-1790843914204-mvc3q',
]);

const otherCategories = new Set(['SIGNAL', 'SETUP', 'DISPATCH', 'ANALYSIS', 'MARKET_ANALYSIS']);

export const LIVE_CHAT_LIMIT = 100;

export function isConversationMessage(message: {
  id?: unknown;
  userRole?: unknown;
  text?: unknown;
  tradeSetup?: unknown;
  intentCard?: unknown;
  category?: unknown;
} | null | undefined): boolean {
  if (!message || typeof message.id !== 'string' || fixtures.has(message.id)) return false;
  if (message.tradeSetup || message.intentCard || otherCategories.has(String(message.category || '').toUpperCase())) return false;
  // Older admin broadcasts were saved as TEXT, before Signals and Announcements had their own categories.
  return !(message.userRole === 'ADMIN' && typeof message.text === 'string' &&
    /^(?:📢 \*\*OFFICIAL BROADCAST:|📡 \*\*INSTITUTIONAL SIGNAL ALERT\*\*)/.test(message.text));
}
