import { describe, expect, it } from 'vitest';
import { ACCESS_FEE, MONTHLY_FEE, OWNER_WHATSAPP, foundingWaLink, isBundleOfferActive } from './pricing';

describe('founding offer', () => {
  it('is $100 once plus $10 a month, sent to the owner on WhatsApp', () => {
    expect([ACCESS_FEE, MONTHLY_FEE]).toEqual([100, 10]);
    const u = new URL(foundingWaLink()); expect(u.pathname).toBe(`/${OWNER_WHATSAPP}`);
    const t = u.searchParams.get('text') || ''; expect(t).toContain('$100'); expect(t).toContain('$10 per month');
  });
  it('a coupon changes only the one-time part of the message', () => { const t = new URL(foundingWaLink(50)).searchParams.get('text') || ''; expect(t).toContain('$50'); expect(t).toContain('$10 per month'); });
  it('the SBT bundle offer is live in December 2026', () => { expect(isBundleOfferActive(Date.parse('2026-12-15T00:00:00+05:00'))).toBe(true); });
});
