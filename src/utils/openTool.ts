/** Opens a tool inside a category ("MARKET_LAB/hours"): remembers it for a page that still has to load, and tells a page that is already open. */
const slot = (category: string) => `ppfx:tool:${category}`;
export const TOOL_EVENT = 'ppfx:open-tool';
export function openTool(key: string, go: (tab: any) => unknown) {
  const [category, tool] = key.split('/');
  if (tool) { try { sessionStorage.setItem(slot(category), tool); } catch { /* storage blocked */ } }
  if (go(category) === false) return;
  if (tool) window.dispatchEvent(new CustomEvent(TOOL_EVENT, { detail: { category, tool } }));
}
/** The tool that was asked for, once. */
export function takeTool(category: string, known: readonly string[]): string | null {
  try { const v = sessionStorage.getItem(slot(category)); sessionStorage.removeItem(slot(category)); return v && known.includes(v) ? v : null; } catch { return null; }
}
export function onTool(category: string, known: readonly string[], open: (tool: string) => void) {
  const on = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.category === category && known.includes(d.tool)) { takeTool(category, known); open(d.tool); } };
  window.addEventListener(TOOL_EVENT, on); return () => window.removeEventListener(TOOL_EVENT, on);
}
/** Opens one of the tools the terminal has built by itself (Market Lab, "Built for today"). */
export function openAutoTool(id: string) {
  try { sessionStorage.setItem(slot('AUTO'), id); } catch { /* storage blocked */ }
  openTool('MARKET_LAB/auto', (tab) => window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab } })));
  window.dispatchEvent(new CustomEvent(TOOL_EVENT, { detail: { category: 'AUTO', tool: id } }));
}
