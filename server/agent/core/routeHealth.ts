// No prompts or user identifiers. Only fixed route classes and configured model IDs.
export class RouteHealth {
  private samples = new Map<string, { time: number; penalty: number }>();
  record(group: string, id: string, ok: boolean, ms: number) {
    const key = group + ':' + id;
    const old = this.penalty(group, id);
    // Availability dominates speed. A single slow response should not cause churn.
    const observed = ok ? Math.min(1, Math.max(0, ms) / 12000) : 6;
    this.samples.set(key, { time: Date.now(), penalty: old * 0.6 + observed * 0.4 });
  }
  penalty(group: string, id: string) {
    const s = this.samples.get(group + ':' + id);
    if (!s || Date.now() - s.time >= 300000) return 0;
    return s.penalty;
  }
  compare(group: string, a: string, b: string) {
    const rank = (id: string) => Math.floor(this.penalty(group, id) * 2);
    return rank(a) - rank(b);
  }
}

export function clientOrder(count: number, cursor: number) {
  return Array.from({length: count}, (_, i) => (cursor + i) % count);
}

export function chatOrder(engines: string[], contents: any[], health: RouteHealth, streaming: boolean) {
  const last = String(contents.at(-1)?.parts?.find((x: any) => typeof x?.text === 'string')?.text || '');
  const vision = contents.some(c => c?.parts?.some((x: any) => x?.inlineData));
  const complex = /\b(build|implement|debug|code|design|strategy|indicator|analyze|analyse|explain|simulate|backtest|prove|calculate|compare|research)\b/i.test(last);
  const simple = !vision && !complex && contents.length <= 6 && last.length > 0 && last.length < 140;
  const group = (streaming ? 'stream:' : 'chat:') + (vision ? 'vision' : simple ? 'quick' : 'reason');
  const priority = (id: string) => Number(/lite/.test(id) === simple ? 0 : 1);
  const order = [...engines].sort((a,b) => {
    const failed = (id: string) => Number(health.penalty(group, id) >= 2);
    return failed(a) - failed(b) || priority(a) - priority(b) || health.compare(group,a,b);
  });
  return { order, group };
}
