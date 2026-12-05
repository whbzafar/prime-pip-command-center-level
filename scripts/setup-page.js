// Runs INSIDE the headless browser page that draws the WhatsApp setup picture (KLineCharts, same engine as the Pro Chart).
// Source of server/setupPageJs.ts — regenerate with: node scripts/gen-setup-page.cjs
(function (d) {
  var k = window.klinecharts; var bars = d.bars; var s = d.s;
  var fm = function (v) { return Number(v).toFixed(d.dec); };
  var grid = 'rgba(148,163,184,0.10)'; var txt = '#94a3b8';
  var chart = k.init('c', { styles: {
    grid: { horizontal: { color: grid }, vertical: { color: grid } },
    candle: { bar: { upColor: '#26a69a', downColor: '#ef5350', noChangeColor: '#888', upBorderColor: '#26a69a', downBorderColor: '#ef5350', upWickColor: '#26a69a', downWickColor: '#ef5350' },
      priceMark: { last: { upColor: '#26a69a', downColor: '#ef5350', text: { color: '#fff' } }, high: { color: txt }, low: { color: txt } }, tooltip: { showRule: 'none' } },
    xAxis: { axisLine: { color: '#1e293b' }, tickText: { color: txt, size: 12 }, tickLine: { color: '#1e293b' } },
    yAxis: { axisLine: { color: '#1e293b' }, tickText: { color: txt, size: 12 }, tickLine: { color: '#1e293b' } },
    separator: { color: '#1e293b' }, crosshair: { show: false },
    indicator: { tooltip: { showRule: 'always', text: { color: txt, size: 11 } } }
  } });
  chart.setPriceVolumePrecision(Math.max(2, Math.min(6, d.dec)), 0);
  chart.setOffsetRightDistance(80);
  chart.setBarSpace(11);
  chart.applyNewData(bars.map(function (b) { return { timestamp: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }; }));
  chart.createIndicator({ name: 'MA', calcParams: [20, 50], styles: { lines: [{ color: '#fbbf24', size: 1.4 }, { color: '#60a5fa', size: 1.4 }] } }, true, { id: 'candle_pane' });
  if (bars.some(function (b) { return b.volume > 0; })) chart.createIndicator('VOL', false, { height: 70 });
  chart.createIndicator({ name: 'RSI', calcParams: [14] }, false, { height: 90 });
  var base = { lock: true, needDefaultPointFigure: false, needDefaultXAxisFigure: false, needDefaultYAxisFigure: false };
  var plain = { backgroundColor: 'transparent', borderSize: 0 };
  k.registerOverlay(Object.assign({ name: 'ppBox', totalStep: 3, createPointFigures: function (a) {
    var e = a.overlay.extendData || {}; var x0 = a.coordinates[0].x; var x1 = a.bounding.width; var y0 = a.coordinates[0].y; var y1 = a.coordinates[1].y;
    var out = [{ type: 'rect', attrs: { x: x0, y: Math.min(y0, y1), width: x1 - x0, height: Math.max(2, Math.abs(y1 - y0)) }, styles: { style: 'stroke_fill', color: e.fill, borderColor: e.border, borderSize: 1 } }];
    if (e.label) out.push({ type: 'text', attrs: { x: x0 + 8, y: Math.min(y0, y1) - 9, text: e.label, baseline: 'bottom' }, styles: Object.assign({ color: e.border, size: 13, weight: 'bold' }, plain) });
    return out;
  } }, base));
  k.registerOverlay(Object.assign({ name: 'ppLine', totalStep: 2, createPointFigures: function (a) {
    var e = a.overlay.extendData || {}; var x0 = a.coordinates[0].x; var y = a.coordinates[0].y;
    return [{ type: 'line', attrs: { coordinates: [{ x: x0, y: y }, { x: a.bounding.width, y: y }] }, styles: { style: 'dashed', color: e.color, size: 1.6, dashedValue: [6, 4] } },
      { type: 'text', attrs: { x: a.bounding.width - 6, y: y - 4, text: e.label, align: 'right', baseline: 'bottom' }, styles: Object.assign({ color: e.color, size: 12, weight: 'bold' }, plain) }];
  } }, base));
  k.registerOverlay(Object.assign({ name: 'ppMark', totalStep: 2, createPointFigures: function (a) {
    var e = a.overlay.extendData || {}; var x = a.coordinates[0].x; var y = a.coordinates[0].y; var up = e.up; var my = up ? y + 22 : y - 22;
    var tri = up ? [{ x: x, y: my - 14 }, { x: x - 11, y: my + 6 }, { x: x + 11, y: my + 6 }] : [{ x: x, y: my + 14 }, { x: x - 11, y: my - 6 }, { x: x + 11, y: my - 6 }];
    return [{ type: 'polygon', attrs: { coordinates: tri }, styles: { style: 'fill', color: e.color } },
      { type: 'text', attrs: { x: x, y: up ? my + 12 : my - 12, text: e.label, align: 'center', baseline: up ? 'top' : 'bottom' }, styles: Object.assign({ color: '#f8fafc', size: 12, weight: 'bold' }, plain) }];
  } }, base));
  var n = bars.length; var tFirst = bars[Math.max(0, n - 30)].time; var tLast = bars[n - 1].time;
  function ov(name, points, extendData) { chart.createOverlay({ name: name, points: points, lock: true, extendData: extendData }); }
  var fin = function (v) { return typeof v === 'number' && isFinite(v); };
  if (fin(s.zoneTop) && fin(s.zoneBottom)) ov('ppBox', [{ timestamp: tFirst, value: s.zoneTop }, { timestamp: tLast, value: s.zoneBottom }, { timestamp: tLast, value: s.zoneBottom }], { fill: 'rgba(251,191,36,0.16)', border: 'rgba(251,191,36,0.95)', label: 'LEVEL ' + (s.level || '') + ' ZONE' });
  if (s.kind === 'ACTIVATED' && fin(s.price) && fin(s.stop) && fin(s.target)) {
    ov('ppBox', [{ timestamp: tLast, value: s.target }, { timestamp: tLast, value: s.price }, { timestamp: tLast, value: s.price }], { fill: 'rgba(34,197,94,0.15)', border: 'rgba(34,197,94,0)' });
    ov('ppBox', [{ timestamp: tLast, value: s.price }, { timestamp: tLast, value: s.stop }, { timestamp: tLast, value: s.stop }], { fill: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0)' });
    ov('ppLine', [{ timestamp: tLast, value: s.price }], { color: '#e2e8f0', label: 'ENTRY ' + fm(s.price) });
    ov('ppLine', [{ timestamp: tLast, value: s.stop }], { color: '#f87171', label: 'SL ' + fm(s.stop) });
    ov('ppLine', [{ timestamp: tLast, value: s.target }], { color: '#4ade80', label: 'TP ' + fm(s.target) });
  }
  var b = bars[n - 1]; var up = s.side > 0;
  ov('ppMark', [{ timestamp: b.time, value: up ? b.low : b.high }], { up: up, color: up ? '#22c55e' : '#ef4444', label: 'L' + (s.level || '') + (s.kind === 'ACTIVATED' ? ' SIGNAL' : ' READY') });
})
