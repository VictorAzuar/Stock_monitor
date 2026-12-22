import { createChart, AreaSeries, LineSeries, CrosshairMode, LineStyle, TickMarkType } from '../vendor/charts.mjs';
import { steps } from './analytics.js';

const charts = new Map();
export function dispose(container) {
  for (const [node, chart] of charts) {
    if (!node.isConnected || container.contains(node)) { node.querySelector('.scrub-layer')?.remove(); node.querySelector('.plot-readout')?.remove(); chart.remove(); charts.delete(node); }
  }
}

export function axisTick(t,type,daily) {
  const date = new Date(t*1000);
  const zone = daily ? { timeZone:'UTC' } : {};
  if (type === TickMarkType.Year) return date.toLocaleString('es-ES',{ ...zone,year:'numeric' });
  if (type === TickMarkType.Month) return date.toLocaleString('es-ES',{ ...zone,month:'short',year:'2-digit' });
  if (type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds)
    return date.toLocaleString('es-ES',{ ...zone,hour:'2-digit',minute:'2-digit' });
  return date.toLocaleString('es-ES',{ ...zone,day:'2-digit',month:'2-digit' });
}

const cursorDate = (t,daily) => new Date(t*1000).toLocaleString('es-ES',daily
  ? { day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC' }
  : { day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit' });
const cursorValue = (x,percent,currency) => x.toLocaleString('es-ES',{ minimumFractionDigits:2,
  maximumFractionDigits:Math.abs(x) < 1 && x ? 4 : 2 }) + (percent ? '%' : currency ? ' ' + currency : '');

// The currency suffix is opt-in to retain the compact default scale.
export const priceAxisLabel = (value,currency) => value.toLocaleString('es-ES',{
  minimumFractionDigits:2,maximumFractionDigits:2
}) + (currency?' '+currency:'');
export function draw(node, rows, { interactive=false, scrub=false, full=false, compact=false, percent=false, interval, currency, axisDetails=false, onCursor }={}) {
  dispose(node);
  const css = getComputedStyle(document.documentElement);
  const color = key => css.getPropertyValue('--' + key).trim();
  const daily = interval === '1day';
  let first = Infinity, last = -Infinity;
  for (const row of rows) for (const p of row.points) {
    first = Math.min(first,p.time);
    last = Math.max(last,p.time);
  }
  const span = last >= first ? last-first : 0;
  const intradayAxis = !daily && span <= 36*3600;
  const chart = createChart(node, {
    autoSize:true,
    layout:{ background:{ color:'transparent' }, textColor:color('muted'), fontSize:compact ? 9 : full ? 13 : 11,
      fontFamily:'system-ui, sans-serif', attributionLogo:false },
    grid:{ vertLines:{ visible:false }, horzLines:{ color:color('edge'), style:LineStyle.Dotted } },
    crosshair:{ mode:CrosshairMode.Magnet, vertLine:{ visible:interactive || scrub, labelVisible:interactive || full },
      horzLine:{ visible:interactive, labelVisible:interactive } },
    rightPriceScale:{ visible:true, borderVisible:false, scaleMargins:{ top:0.1,bottom:0.1 } },
    timeScale:{ visible:true, timeVisible:intradayAxis, secondsVisible:false, borderVisible:false,
      tickMarkMaxCharacterLength:compact ? 10 : 9, minBarSpacing:0.05,
      tickMarkFormatter:(t,type) => axisTick(t,type,daily) },
    localization:{ locale:'es-ES', timeFormatter:t => cursorDate(t,daily) },
    handleScroll:interactive, handleScale:interactive, kineticScroll:{ touch:true, mouse:false }
  });
  charts.set(node,chart);
  const series = [];
  for (const row of rows) {
    if (!row.points.some(p => Number.isFinite(p.value))) continue;
    const base = { lineWidth:compact ? 1 : 2, priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:interactive || scrub,
      priceFormat:percent ? { type:'custom', minMove:0.001, formatter:x => x.toFixed(2) + '%' }
        : axisDetails && currency ? { type:'custom',minMove:0.01,formatter:x=>priceAxisLabel(x,currency) } : { type:'price', precision:2, minMove:0.01 } };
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
    series.push([s,row.label,new Map(row.points.filter(p => Number.isFinite(p.value)).map(p => [p.time,p.value]))]);
  }
  // Keep the selected price prominent inside the plot, away from the finger.
  const readout = document.createElement('div');
  readout.className = 'plot-readout' + (compact ? ' compact-readout' : '');
  readout.hidden = true;
  readout.setAttribute('aria-hidden','true');
  const readoutPrice = document.createElement('strong');
  const readoutDate = document.createElement('small');
  readout.append(readoutPrice,readoutDate);
  if (!percent && (interactive || scrub)) node.append(readout);
  const showReadout = (t,value,x) => {
    if (!readout.isConnected || !Number.isFinite(value)) return;
    readoutPrice.textContent = cursorValue(value,false,currency);
    readoutDate.textContent = cursorDate(t,daily);
    readout.hidden = false;
    const half = readout.offsetWidth / 2;
    const width = chart.timeScale().width();
    readout.style.left = Math.max(half,Math.min(width-half,x)) + 'px';
  };
  if (onCursor || readout.isConnected) chart.subscribeCrosshairMove(param => {
    const parts = [];
    if (param.time) {
      parts.push(cursorDate(param.time,daily));
      for (const [s,label] of series) {
        const value = param.seriesData.get(s)?.value;
        if (Number.isFinite(value)) {
          parts.push(label + ' ' + cursorValue(value,percent,currency));
          if (series.length === 1) showReadout(param.time,value,param.point?.x ?? chart.timeScale().timeToCoordinate(param.time) ?? 0);
        }
      }
    }
    if (!param.time && !scrub) readout.hidden = true;
    onCursor?.(parts.join('  ·  '));
  });
  chart.timeScale().fitContent();
  if (scrub && series.length) {
    // The card is a scrub surface: horizontal drags select actual samples;
    // Vertical gestures scroll the page on cards; full view defaults to scrubbing.
    const layer = document.createElement('div');
    layer.className = 'scrub-layer' + (full ? ' full-scrub' : '');
    layer.setAttribute('aria-hidden','true');
    node.append(layer);
    const [s,label,values] = series[0];
    const select = e => {
      const x = e.clientX - node.getBoundingClientRect().left;
      if (x < 0 || x >= chart.timeScale().width()) return;
      const t = chart.timeScale().coordinateToTime(x);
      const value = values.get(t);
      if (!Number.isFinite(value)) return;
      chart.setCrosshairPosition(value,t,s);
      showReadout(t,value,chart.timeScale().timeToCoordinate(t) ?? x);
      onCursor?.(cursorDate(t,daily) + ' · ' + label + ' ' + cursorValue(value,percent,currency));
    };
    layer.addEventListener('pointerdown', e => { if(e.pointerType!=='mouse')layer.setPointerCapture(e.pointerId); select(e); });
    layer.addEventListener('pointermove',select);
    layer.addEventListener('pointerleave',e=>{
      if(e.pointerType!=='mouse')return; // Preserve touch selection on finger release.
      const rect=node.getBoundingClientRect();
      if(e.clientY<=rect.top&&e.clientX>=rect.left&&e.clientX<=rect.right)return;
      readout.hidden=true;
      chart.clearCrosshairPosition();
      onCursor?.('');
    });
  }
  return chart;
}

