import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { blocks, RichText } from './RichText';

describe('showing an answer', () => {
  it('turns headings, tables, lists, code and links into real elements', () => {
    const t = '# Plan\n\nA **bold** word and `code`, see https://a.com/x.\n\n| When | What |\n|---|:--:|\n| Mon | Film \\| cut |\n\n1. First\n   more of it\n2. Second\n   - inner\n- [x] done\n\n```js\nconst a = 1 < 2;\n```\n\n> quote\n\n---\nEnd';
    expect(blocks(t).map((b) => b.k)).toEqual(['h', 'p', 'table', 'list', 'code', 'quote', 'hr', 'p']); const h = renderToStaticMarkup(<RichText text={t} />); expect(h).toContain('<strong'); expect(h).toMatch(/<a href="https:\/\/a\.com\/x"[^>]*>https:\/\/a\.com\/x<\/a>\./); expect(h).toContain('Film | cut'); expect(h).toContain('const a = 1 &lt; 2;'); expect(h).toContain('☑'); expect(h).not.toMatch(/\*\*|\|---/);
  });
  it('never treats an answer as page code, and unfinished marks neither hang nor lose text', () => {
    const h = renderToStaticMarkup(<RichText text={'<img src=x onerror=alert(1)> [click](javascript:alert(1)) **open\n\n```\nnever closed\n| a |\n'} />); expect(h).not.toContain('<img'); expect(h).not.toMatch(/href="javascript/); expect(h).toContain('never closed'); expect(h).toContain('**open'); expect(blocks('')).toEqual([]); expect(blocks('| not a table').length).toBe(1);
  });
});
