import { describe, expect, it } from 'vitest';
import type { StoredUser } from '../../server/authService.js';
import {
  buildTradeChartSvg,
  isWhatsAppTradeAlertRecipient,
  normalizeWhatsAppNumber,
  renderTradeAlertPng,
  type WhatsAppTradeEvent,
} from '../../server/whatsappTradeAlerts.js';

const event: WhatsAppTradeEvent = {
  id: 'EURUSD-ACT-1-1',
  kind: 'ACTIVATED',
  symbol: 'EURUSD',
  display: 'EUR/USD',
  side: 1,
  level: 1,
  time: Date.now(),
  text: 'Confirmed H1 setup',
  price: 1.08,
  stop: 1.075,
  target: 1.09,
  zoneTop: 1.082,
  zoneBottom: 1.078,
  models: ['SBT 1'],
};

const candles = Array.from({ length: 8 }, (_, index) => {
  const open = 1.07 + index * 0.001;
  return { time: Date.now() - (8 - index) * 3_600_000, open, high: open + 0.002, low: open - 0.002, close: open + 0.001 };
});

function subscriber(overrides: Partial<StoredUser> = {}): StoredUser {
  return {
    id: 'student-1',
    name: 'Student',
    username: 'student',
    passwordHash: '',
    salt: '',
    role: 'CUSTOMER',
    subscriptionStatus: 'ACTIVE',
    subscriptionPrice: 100,
    startDate: '2026-01-01',
    expiryDate: '2099-01-01',
    isLifetime: false,
    paymentStatus: 'VERIFIED',
    isDeveloper: false,
    whatsapp: '+923001234567',
    whatsappTradeAlertsOptIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('WhatsApp trade alerts', () => {
  it('only normalizes international-format WhatsApp numbers', () => {
    expect(normalizeWhatsAppNumber('+923001234567')).toBe('923001234567');
    expect(normalizeWhatsAppNumber('03001234567')).toBeNull();
    expect(normalizeWhatsAppNumber('+0123456789')).toBeNull();
  });

  it('requires explicit opt-in, an active customer subscription, and an E.164 number', () => {
    expect(isWhatsAppTradeAlertRecipient(subscriber())).toBe(true);
    expect(isWhatsAppTradeAlertRecipient(subscriber({ whatsappTradeAlertsOptIn: false }))).toBe(false);
    expect(isWhatsAppTradeAlertRecipient(subscriber({ whatsapp: '03001234567' }))).toBe(false);
    expect(isWhatsAppTradeAlertRecipient(subscriber({ subscriptionStatus: 'EXPIRED' }))).toBe(false);
    expect(isWhatsAppTradeAlertRecipient(subscriber({ role: 'ADMIN' }))).toBe(false);
  });

  it('renders a legible candlestick snapshot with the setup levels as PNG', async () => {
    const svg = buildTradeChartSvg(event, candles);
    expect(svg).toContain('EUR/USD');
    expect(svg).toContain('ENTRY / H1 CLOSE');
    expect(svg).toContain('STOP');
    expect(svg).toContain('TARGET');
    expect(await buildTradeChartSvg(event, candles.slice(0, 4))).toBeNull();

    const png = await renderTradeAlertPng(event, candles);
    expect(png?.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });
});
