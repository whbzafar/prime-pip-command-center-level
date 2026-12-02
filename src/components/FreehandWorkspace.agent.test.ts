import { describe, expect, it } from 'vitest';
import { createAgentCanvasItem, createAgentCanvasItems } from './FreehandWorkspace';

describe('createAgentCanvasItem', () => {
  it('creates canvas shapes from finite coordinates and sanitizes colors', () => {
    const item = createAgentCanvasItem({ shape: 'arrow', x: 10, y: 20, x2: 40, y2: 50, color: 'red' });
    expect(item).toMatchObject({ tool: 'LINE', arrowHead: true, x1: 10, y1: 20, x2: 40, y2: 50, color: '#f43f5e' });
  });

  it('requires a label for text and rejects non-finite coordinates', () => {
    expect(createAgentCanvasItem({ shape: 'text', x: 1, y: 2, x2: 3, y2: 4 })).toBeNull();
    expect(createAgentCanvasItem({ shape: 'circle', x: Number.NaN, y: 2, x2: 3, y2: 4 })).toBeNull();
  });

  it('creates a complete multi-mark scene from grid cells atomically', () => {
    const items = createAgentCanvasItems([
      { shape: 'line', cell: 'C2', endCell: 'D1' },
      { shape: 'rectangle', cell: 'B3', endCell: 'D5' },
    ], 800, 600, { x: 0, y: 0 }, 1);

    expect(items).toHaveLength(2);
    expect(items?.[0]).toMatchObject({ tool: 'LINE', x1: 250, y1: 150, x2: 350, y2: 50 });
    expect(items?.[1]).toMatchObject({ tool: 'RECTANGLE', x1: 150, y1: 250, x2: 350, y2: 450 });
    expect(createAgentCanvasItems([
      { shape: 'line', cell: 'C2' },
      { shape: 'text', cell: 'D2' },
    ], 800, 600, { x: 0, y: 0 }, 1)).toBeNull();
  });
});
