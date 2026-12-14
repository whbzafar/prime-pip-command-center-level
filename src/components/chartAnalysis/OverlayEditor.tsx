import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Chart } from 'klinecharts';
export function parseOverlay(source: string) {
  const text = source
    .replace(/\/\/[^\n]*/g, '')
    .trim()
    .replace(/^indicator\s*\(\s*["'][^"']+["']\s*,\s*overlay\s*=\s*true\s*\)/, '')
    .trim();
  const m = /^plot\s*\(\s*ta\.(ema|sma)\s*\(\s*close\s*,\s*(\d{1,4})\s*\)\s*\)$/.exec(text);
  if (!m || +m[2] < 1 || +m[2] > 2000)
    throw Error('Use one supported plot with a period from 1 to 2000. No changes applied.');
  return { name: m[1] === 'ema' ? 'EMA' : 'MA', calcParams: [+m[2]] };
}
export function OverlayEditor({ chart }: { chart: () => Chart | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, edit] = useState(
      '//@version=6\nindicator("My average", overlay=true)\nplot(ta.ema(close, 20))',
    ),
    [status, report] = useState('');
  return (
    <>
      <button
        type="button"
        className="rounded-lg border border-violet-400/40 bg-slate-950 px-2 py-1 text-xs text-violet-100"
        onClick={() => dialog.current?.showModal()}
      >
        Indicator Editor
      </button>
      {createPortal(
        <dialog ref={dialog} className="pp-pal p-5" style={{ zIndex: 2147483646 }}>
          <h3>Indicator Editor</h3>
          <p>
            Quick overlay supports one Pine plot of ta.ema or ta.sma on close. Applying replaces the chart’s
            settings for that average. Strategies and other syntax require a full Pine editor.
          </p>
          <textarea
            rows={7}
            aria-label="Pine overlay"
            className="w-full bg-slate-950 font-mono text-sm p-2"
            value={source}
            onChange={(e) => {
              edit(e.target.value);
              report('');
            }}
          />
          <p role="status">{status}</p>
          <button
            className="rounded-lg bg-teal-700 p-2"
            onClick={() => {
              try {
                const spec = parseOverlay(source),
                  c = chart();
                if (!c || !c.getDataList().length) throw Error('Load candles first.');
                const pane = c.createIndicator(spec, true, { id: 'candle_pane' });
                if (!pane) throw Error('Chart rejected this average.');
                c.overrideIndicator(spec, 'candle_pane');
                report(spec.name + ' (' + spec.calcParams[0] + ') applied.');
              } catch (e: any) {
                report(e.message);
              }
            }}
          >
            Apply to chart
          </button>
          <button className="ml-4" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </dialog>,
        document.body,
      )}
    </>
  );
}
