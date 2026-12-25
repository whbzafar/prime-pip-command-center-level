/**
 * FAIR USE — members use the same free AI allowance as the owner. Each member gets a share per day, and all members together get a ceiling,
 * so nobody (and no single busy day) can use up the allowance for everyone else. Days are counted in UTC, because the AI services reset then.
 */
export class FairUse {
  private day = ''; private used = new Map<string, number>(); private total = 0;
  constructor(private readonly each: number, private readonly all: number, private readonly what: string, private readonly now: () => number = Date.now) {}
  private turn() { const d = new Date(this.now()).toISOString().slice(0, 10); if (d !== this.day) { this.day = d; this.used.clear(); this.total = 0; } }
  /** Takes one use. Returns a reason in plain words when none is left. */
  take(user: string): string | null {
    this.turn(); const n = this.used.get(user) || 0;
    if (n >= this.each) return `You have used your ${this.each} ${this.what} for today. You get ${this.each} new ones tomorrow; ordinary questions still work.`;
    if (this.total >= this.all) return `All ${this.what} for today have been used by the members. They are back tomorrow; ordinary questions still work.`;
    this.used.set(user, n + 1); this.total++; return null;
  }
  /** Gives a use back when the work never started. */
  back(user: string) { this.turn(); const n = this.used.get(user) || 0; if (n > 0) { this.used.set(user, n - 1); this.total--; } }
  left(user: string) { this.turn(); return Math.max(0, Math.min(this.each - (this.used.get(user) || 0), this.all - this.total)); }
}
