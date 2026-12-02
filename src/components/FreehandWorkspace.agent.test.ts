import { describe, expect, it } from 'vitest';
import { createAgentCanvasItem } from './FreehandWorkspace';

describe('createAgentCanvasItem', () => {
  it('creates canvas shapes from finite coordinates and sanitizes colors', () => {
    const item = createAgentCanvasItem({ shape: 'arrow', x: 10, y: 20, x2: 40, y2: 50, color: 'red' });
    expect(item).toMatchObject({ tool: 'LINE', arrowHead: true, x1: 10, y1: 20, x2: 40, y2: 50, color: '#f43f5e' });
  });

  it('requires a label for text and rejects non-finite coordinates', () => {
    expect(createAgentCanvasItem({ shape: 'text', x: 1, y: 2, x2: 3, y2: 4 })).toBeNull();
    expect(createAgentCanvasItem({ shape: 'circle', x: Number.NaN, y: 2, x2: 3, y2: 4 })).toBeNull();
  });
});
