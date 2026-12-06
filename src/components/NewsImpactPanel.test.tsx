import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewsImpactPanel, NewsImpactChips } from './NewsImpactPanel';

describe('NewsImpactPanel', () => {
  it('renders released and pending events without throwing', () => {
    const released = renderToStaticMarkup(<NewsImpactPanel ev={{ currency: 'USD', eventName: 'CPI y/y', importance: 'HIGH', actual: '3.5%', forecast: '3.2%' }} />);
    expect(released).toContain('Expected market impact'); expect(released).toContain('Gold');
    const pending = renderToStaticMarkup(<NewsImpactPanel ev={{ currency: 'EUR', eventName: 'ECB Press Conference', importance: 'HIGH' }} />);
    expect(pending).toContain('If:');
    expect(renderToStaticMarkup(<NewsImpactChips ev={{ currency: 'USD', eventName: 'CPI y/y', importance: 'HIGH', actual: '3.5%', forecast: '3.2%' }} />)).toContain('XAU');
    expect(() => renderToStaticMarkup(<NewsImpactPanel ev={{ currency: '', eventName: '' }} />)).not.toThrow();
  });
});
