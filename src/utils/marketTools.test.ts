import { describe, expect, it } from 'vitest';
import { fundamentalsSymbolFromText } from './marketTools';

describe('fundamentalsSymbolFromText', () => {
  it('routes a named slash-separated forex pair without substituting a default symbol', () => {
    expect(fundamentalsSymbolFromText('Extract the fundamentals for USD/JPY')).toBe('USDJPY');
  });

  it('accepts spaced pairs and common asset names', () => {
    expect(fundamentalsSymbolFromText('USD JPY macro outlook')).toBe('USDJPY');
    expect(fundamentalsSymbolFromText('Show gold fundamentals')).toBe('XAUUSD');
  });

  it('does not route ordinary messages to market research', () => {
    expect(fundamentalsSymbolFromText('Draw a house on the canvas')).toBeNull();
  });
});
