import { sleep } from './agentCapture';

/* On-chart demonstrations for the recorder. The agent really uses the drawing tools: it picks a tool with its real button, then
   moves the pointer across the chart exactly like a person would, so the video shows candles being placed and zones being drawn.
   Everything it adds is undone at the end, so the student's own workspace is left untouched. */

const bigCanvas = (): HTMLCanvasElement | null => {
  const root = (document.querySelector('main') as HTMLElement) || document.body;
  let best: HTMLCanvasElement | null = null; let area = 0;
  root.querySelectorAll<HTMLCanvasElement>('canvas').forEach((c) => { const r = c.getBoundingClientRect(); const a = r.width * r.height; if (r.width > 300 && r.height > 200 && r.top < window.innerHeight && a > area) { best = c; area = a; } });
  return best;
};
const btn = (re: RegExp): HTMLElement | null => Array.from(document.querySelectorAll<HTMLElement>('button, [role=button]')).find((b) => { const t = `${b.getAttribute('title') || ''} ${b.getAttribute('aria-label') || ''}`; if (!re.test(t)) return false; const r = b.getBoundingClientRect(); return r.width > 10 && r.height > 10 && r.bottom > 0 && r.top < window.innerHeight; }) || null;
const ptr = (el: Element, type: string, x: number, y: number, down: boolean) => {
  const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: down ? 1 : 0, pointerId: 41, pointerType: 'mouse', isPrimary: true } as PointerEventInit;
  el.dispatchEvent(new PointerEvent(type, o));
  if (type !== 'pointermove' || down) el.dispatchEvent(new MouseEvent(type.replace('pointer', 'mouse'), o));
};
/** Moves smoothly from one point to another with the button held (a drag), or just clicks when the points are the same. */
async function drag(c: HTMLElement, x0: number, y0: number, x1: number, y1: number, alive: () => boolean, steps = 14) {
  ptr(c, 'pointermove', x0, y0, false); await sleep(160); ptr(c, 'pointerdown', x0, y0, true);
  for (let i = 1; i <= steps && alive(); i++) { const k = i / steps; ptr(c, 'pointermove', x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, true); await sleep(38); }
  ptr(c, 'pointerup', x1, y1, false); await sleep(220);
}
async function tool(re: RegExp, alive: () => boolean) { const b = btn(re); if (!b || !alive()) return false; b.scrollIntoView({ block: 'nearest' }); b.click(); await sleep(520); return true; }

/** Freehand Canvas: places a row of candles, boxes the important ones with outline-only rectangles (highlight), sketches the path with the pencil, then undoes it all. */
export async function demoFreehand(alive: () => boolean): Promise<boolean> {
  let c = bigCanvas(); if (!c) return false;
  c.scrollIntoView({ block: 'center' }); await sleep(700);
  c = bigCanvas() || c; const r = c.getBoundingClientRect(); let acts = 0;
  const X = (f: number) => r.left + r.width * f; const Y = (f: number) => r.top + r.height * f;
  const seq: [boolean, number, number][] = [[true, 0.14, 0.62], [true, 0.24, 0.56], [false, 0.34, 0.54], [true, 0.44, 0.48], [true, 0.54, 0.42], [false, 0.64, 0.44], [true, 0.74, 0.36], [true, 0.84, 0.3]];
  for (const [bull, fx, fy] of seq) { if (!alive()) break; if (!(await tool(bull ? /^Green Candle/i : /^Red Candle/i, alive))) break; await drag(c, X(fx), Y(fy), X(fx), Y(fy), alive, 1); acts++; }
  const fillBtn = () => btn(/^Fill is (ON|OFF)/i); const fillWasOn = /ON/i.test(fillBtn()?.getAttribute('title') || '');
  if (acts && alive() && await tool(/^Rectangle/i, alive)) {
    if (fillWasOn) { fillBtn()?.click(); await sleep(350); }               // outline only, so the candles stay visible
    const bx = 46, by = 100;                                                // box padding around a candle, in pixels
    await drag(c, X(0.44) - bx, Y(0.48) - by, X(0.54) + bx, Y(0.42) + by, alive); acts++;   // the breakout pair
    await drag(c, X(0.74) - bx, Y(0.36) - by, X(0.84) + bx, Y(0.3) + by, alive); acts++;    // the continuation
    if (fillWasOn) { fillBtn()?.click(); await sleep(250); }
  }
  if (acts && alive() && await tool(/^Pencil/i, alive)) { await drag(c, X(0.14), Y(0.8), X(0.5), Y(0.7), alive, 22); await drag(c, X(0.5), Y(0.7), X(0.86), Y(0.16), alive, 28); acts += 2; }
  await sleep(1500);
  // leave the student's workspace as it was
  const undo = btn(/^Undo/i); for (let i = 0; i < acts + 2 && undo; i++) { undo.click(); await sleep(70); }
  await tool(/^Cursor \/ Pointer/i, () => true);
  return acts > 0;
}

/** Any other chart screen (Pro chart, Chart Analysis, Backtesting, Replay, SBT, MT5): the agent moves the crosshair across the candles, zooms in and out, pans, and uses the drawing tools it finds (trend line, horizontal line, zone, Fibonacci), then removes what it drew. Best effort: a screen without a chart is left alone. */
export async function demoChartGeneric(alive: () => boolean): Promise<boolean> {
  let c = bigCanvas(); if (!c) { const f = Array.from(document.querySelectorAll<HTMLElement>('main iframe')).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0]; if (!f) return false; f.scrollIntoView({ block: 'center' }); await sleep(600); return false; }
  c.scrollIntoView({ block: 'center' }); await sleep(700); c = bigCanvas() || c; const r = c.getBoundingClientRect();
  const X = (f: number) => r.left + r.width * f; const Y = (f: number) => r.top + r.height * f; let drawn = 0;
  // 1. crosshair sweep over the candles
  for (let i = 0; i <= 40 && alive(); i++) { const k = i / 40; ptr(c, 'pointermove', X(0.12 + 0.76 * k), Y(0.5 + 0.18 * Math.sin(k * 6.28)), false); await sleep(45); }
  // 2. zoom in then out, like a trader inspecting price
  const wheel = (dy: number) => c!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: X(0.6), clientY: Y(0.5), deltaY: dy }));
  for (let i = 0; i < 6 && alive(); i++) { wheel(-180); await sleep(140); } await sleep(500);
  for (let i = 0; i < 6 && alive(); i++) { wheel(180); await sleep(140); } await sleep(400);
  // 3. pan left and right with a drag
  if (alive()) { await drag(c, X(0.7), Y(0.55), X(0.4), Y(0.55), alive, 18); await drag(c, X(0.4), Y(0.55), X(0.7), Y(0.55), alive, 18); }
  // 4. drawing tools, when the screen offers them
  const tools: [RegExp, [number, number, number, number]][] = [[/trend ?line/i, [0.25, 0.7, 0.7, 0.35]], [/horizontal ?(line|ray)/i, [0.2, 0.5, 0.8, 0.5]], [/rectangle|zone|box/i, [0.4, 0.3, 0.65, 0.6]], [/fib/i, [0.3, 0.7, 0.6, 0.3]]];
  for (const [re, [a, b, d, e]] of tools) { if (!alive()) break; const bt = Array.from(document.querySelectorAll<HTMLElement>('button, [role=button]')).find((x) => re.test(`${x.getAttribute('title') || ''} ${x.getAttribute('aria-label') || ''} ${x.getAttribute('data-tooltip') || ''}`) && x.getBoundingClientRect().width > 10 && !/delete|remove|clear/i.test(x.getAttribute('title') || '')); if (!bt) continue; bt.click(); await sleep(500); await drag(c, X(a), Y(b), X(d), Y(e), alive); drawn++; }
  await sleep(1500);
  const undo = btn(/^Undo/i); for (let i = 0; i < drawn + 1 && undo; i++) { undo.click(); await sleep(80); }
  return true;
}
