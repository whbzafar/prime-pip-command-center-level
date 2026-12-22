// Budget the actual retained candles, not just the number of markets.
// Only disposable feed responses live here. The backing history is untouched.
type Entry<T> = { at: number; bars: T[] };
export class CandleCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private retained = 0;
  constructor(private readonly maxBars: number, private readonly maxKeys = 300) {}
  get count() { return this.retained; }
  get size() { return this.entries.size; }
  private remove(key:string) {
    const previous = this.entries.get(key);
    if (previous) {
      this.retained -= previous.bars.length;
      this.entries.delete(key);
    }
  }
  set(key:string, value:Entry<T>) {
    this.remove(key);
    if (!value.bars.length || value.bars.length > this.maxBars) return;
    this.entries.set(key, value);
    this.retained += value.bars.length;
    while (this.retained > this.maxBars || this.entries.size > this.maxKeys)
      this.remove(this.entries.keys().next().value!);
  }
  get(key:string, ttl:number, now=Date.now()) {
    const hit = this.entries.get(key);
    if (!hit || now - hit.at >= ttl) return undefined;
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit;
  }
  covering(prefix:string, count:number, ttl:number, now=Date.now()) {
    let newest: string | undefined;
    for (const [key, value] of this.entries) {
      if (key.startsWith(prefix) && value.bars.length >= count && now-value.at < ttl &&
          (!newest || value.at > this.entries.get(newest)!.at)) newest = key;
    }
    return newest ? this.get(newest,ttl,now) : undefined;
  }
}
