import { describe, expect, it } from 'vitest';
import { INTERFACE_TEMPLATES } from './interfaceTemplates';

const referenceThemes = INTERFACE_TEMPLATES.filter((template) => template.id.startsWith('design-'));

describe('reference-inspired interface themes', () => {
  it('exposes each supplied design direction as a selectable built-in theme', () => {
    expect(referenceThemes.map(({ id }) => id)).toEqual([
      'design-horizon-mist',
      'design-quiet-autonomy',
      'design-arch-sunrise',
      'design-mindful-sky',
      'design-crimson-exchange',
      'design-violet-orbit',
      'design-amber-ledger',
      'design-citrus-liquidity',
    ]);
  });

  it('provides complete, distinct palettes for surfaces, text, and charts', () => {
    const ids = new Set(INTERFACE_TEMPLATES.map(({ id }) => id));
    const chartPalettes = new Set<string>();

    for (const theme of referenceThemes) {
      expect(ids.has(theme.id)).toBe(true);
      expect(theme.accent).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.bg).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.surface).toBeTruthy();
      expect(theme.elevated).toBeTruthy();
      expect(theme.border).toBeTruthy();
      expect(theme.ink).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.inkMuted).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.chartUp).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.chartDown).toMatch(/^#[\da-f]{6}$/i);
      expect(theme.chartGrid).toBeTruthy();
      expect(theme.chartText).toMatch(/^#[\da-f]{6}$/i);
      chartPalettes.add(`${theme.chartUp}:${theme.chartDown}:${theme.chartGrid}`);
    }

    expect(chartPalettes.size).toBe(referenceThemes.length);
  });
});
