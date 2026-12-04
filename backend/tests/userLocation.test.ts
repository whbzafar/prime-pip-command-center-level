import { describe, it, expect } from 'vitest';
import { updateUserLocation } from '../../server/authService';

describe('updateUserLocation validation', () => {
  it('requires a province', () => { const r = updateUserLocation('x', { province: '', city: 'Lahore' }); expect(r.ok).toBe(false); expect(r.error).toMatch(/province/i); });
  it('requires a city', () => { const r = updateUserLocation('x', { province: 'Punjab', city: ' ' }); expect(r.ok).toBe(false); expect(r.error).toMatch(/city/i); });
  it('requires an international WhatsApp number', () => {
    expect(updateUserLocation('x', { province: 'Punjab', city: 'Lahore', whatsapp: '12' }).error).toMatch(/whatsapp/i);
    expect(updateUserLocation('x', { province: 'Punjab', city: 'Lahore', whatsapp: '' }).error).toMatch(/international format/i);
    expect(updateUserLocation('missing-user', { province: 'Punjab', city: 'Lahore', whatsapp: '+923001234567' }).error).toMatch(/not found/i);
  });
});
