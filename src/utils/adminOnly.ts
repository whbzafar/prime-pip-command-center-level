/** Categories only the admin may open. Used by every way of switching category, the "What's new" list and the tests. */
export const ADMIN_ONLY: readonly string[] = ['PRIME_AGENT', 'ADMIN'];
export const isAdminOnly = (tab: unknown): boolean => typeof tab === 'string' && ADMIN_ONLY.includes(tab.trim().toUpperCase());
