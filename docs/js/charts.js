import { createChart, AreaSeries, LineSeries, CrosshairMode, LineStyle } from '../vendor/charts.mjs';
import { timeLabel, steps } from './analytics.js';

const charts = new Map();
export function dispose(container) {
  for (const [node, chart] of charts) {
    if (!node.isConnected || container.contains(node)) { chart.remove(); charts.delete(node); }
  }
}

export function draw(node, rows, { interactive=false, percent=false, interval, onCursor }={}) {
  dispose(node);
  const css = getComputedStyle(document.documentElement);
  const color = key => css.getPropertyValue('--' + key).trim();
  const daily = interval === '1day';
  const chart = createChart(node, {
    autoSize:true,
    layout:{ background:{ color:'transparent' }, textColor:color('muted'), fontSize:11,
      fontFamily:'system-ui, sans-serif', attributionLogo:false },
    grid:{ vertLines:{ visible:false }, horzLines:{ color:color('edge'), style:LineStyle.Dotted } },
    crosshair:{ mode:CrosshairMode.Normal, vertLine:{ visible:interactive }, horzLine:{ visible:interactive } },
    rightPriceScale:{ visible:interactive, borderVisible:false, scaleMargins:{ top:0.1,bottom:0.1 } },
    timeScale:{ visible:interactive, timeVisible:!daily, secondsVisible:false, borderVisible:false,
      minBarSpacing:0.05, tickMarkFormatter:t => new Date(t*1000).toLocaleString('es-ES',
        daily ? { day:'numeric', month:'short', timeZone:'UTC' } :
          { day:'numeric', month:'numeric', hour:'2-digit', minute:'2-digit' }) },
    localization:{ locale:'es-ES', timeFormatter:t => timeLabel(t,daily) },
    handleScroll:interactive, handleScale:interactive, kineticScroll:{ touch:true, mouse:false }
  });
  charts.set(node,chart);
  const series = [];
  for (const row of rows) {
    if (!row.points.some(p => Number.isFinite(p.value))) continue;
    const base = { lineWidth:2, priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:interactive,
      priceFormat:percent ? { type:'custom', minMove:0.001, formatter:x => x.toFixed(2) + '%' }
        : { type:'price', precision:2, minMove:0.01 } };
    const s = percent ? chart.addSeries(LineSeries,{ ...base, color:row.color }) :
      chart.addSeries(AreaSeries,{ ...base, lineColor:row.color, topColor:row.color + '45', bottomColor:row.color + '00' });
    // Hide the connecting stroke across missing intraday observations.
    let next;
    const data = [...row.points].reverse().map(point => {
      if (!Number.isFinite(point.value)) return { time:point.time };
      const gap = next && !daily && next.time - point.time > steps[interval];
      next = point;
      return gap ? { ...point, color:'transparent',lineColor:'transparent',topColor:'transparent',bottomColor:'transparent' } : point;
    }).reverse();
    s.setData(data);
    if (!series.length && percent) s.createPriceLine({ price:0,color:color('muted'),lineStyle:LineStyle.Dashed,
      lineWidth:1,axisLabelVisible:false });
    series.push([s,row.label]);
  }
  if (onCursor) chart.subscribeCrosshairMove(param => {
    const parts = [];
    if (param.time) {
      parts.push(timeLabel(param.time,daily));
      for (const [s,label] of series) {
        const value = param.seriesData.get(s)?.value;
        if (Number.isFinite(value)) parts.push(label + ' ' + value.toFixed(2) + (percent ? '%' : ''));
      }
    }
    onCursor(parts.join('  ·  '));
  });
  chart.timeScale().fitContent();
  return chart;
}
