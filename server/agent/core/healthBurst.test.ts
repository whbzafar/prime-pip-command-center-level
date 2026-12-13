import { describe, it, expect } from 'vitest';
import { pdfSelfTest, chromiumPath } from './pdfEngine';
import { cachedMediaHealth, _resetMediaHealthCache } from './mediaHealth';

describe('public health checks cannot be used to pile up heavy work', () => {
  it.skipIf(!chromiumPath())('concurrent PDF self-tests share one render', async () => { const rs = await Promise.all(Array.from({ length: 6 }, () => pdfSelfTest(true))); expect(new Set(rs).size).toBe(1); expect(rs[0].ok).toBe(true); expect(typeof rs[0].browserReadyMs).toBe('number'); }, 90_000);
  it('concurrent media checks share one run', async () => { _resetMediaHealthCache(); const rs = await Promise.all(Array.from({ length: 6 }, () => cachedMediaHealth())); expect(new Set(rs).size).toBe(1); }, 90_000);
});
