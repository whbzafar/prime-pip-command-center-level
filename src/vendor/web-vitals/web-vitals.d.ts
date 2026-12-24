/** The two measures used from web-vitals 6.2.3. */
interface Metric { value: number }
export function onLCP(cb: (m: Metric) => void, opts?: { reportAllChanges?: boolean }): void;
export function onINP(cb: (m: Metric) => void, opts?: { reportAllChanges?: boolean }): void;
