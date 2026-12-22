import { brands } from '../assets/brands.js';

const paths = {
  info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  theme:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
  add:'M12 5v14M5 12h14', close:'M6 6l12 12M6 18 18 6',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  settings:'M9.5 4 10 2h4l.5 2 2 .9 2-.8 2.4 3.5-1.6 1.7.4 2.1 2.3 1-.8 4.1-2.3.2-1.4 1.6.1 2.2-3.8 1.5-1.4-1.9h-1l-1.6 1.7L6 20l.3-2.2L5 16l-2.2-.2-.7-4.1 2.2-.9.5-2-1.3-1.9 2.7-3L8 4.8Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  refresh:'M20 10a8 8 0 0 0-14-3l-2 3m0-5v5h5M4 14a8 8 0 0 0 14 3l2-3m0 5v-5h-5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  down:'m6 9 6 6 6-6', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6',
  bars:'M4 19v-5m5 5V5m6 14V9m5 10V3',
  news:'M5 4h16v15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8h2m2-4v17m3-13h8m-8 4h8m-8 4h5',
  calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18m-9-9q-8 9 0 18 8-9 0-18',
  connect:'m9 15 6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2',
  data:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',
  network:'M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m14 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 7l-5 9m7-9 5 9M7 18h10',
  processor:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  car:'M3 11l3-6h12l3 6v7H3zM3 11h18M6 14h2m8 0h2M5 18v2m14-2v2',
  plane:'m2 12 9-4V4a1.5 1.5 0 1 1 3 0v4l8 4v2l-8-1v5l3 2v1l-5-1-5 1v-1l4-2v-5l-9 1Z',
  shirt:'M9 4a3 3 0 0 0 6 0l6 3-2 5-2-1v9H7v-9l-2 1-2-5Z',
  folder:'M3 5h7l2 3h9v12H3Z', menu:'M3 6h18M3 12h18M3 18h18',
  edit:'M4 16 17 3l4 4L8 20l-5 1Z M14 6l4 4',
  more:'M5 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2m7 0a1 1 0 1 0 0 2 1 1 0 1 0 0-2m7 0a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
  check:'m4 12 5 5L20 6', lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  arrow:'M5 19 19 5M7 5h12v12'
};
export const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
export function badge(a) {
  const shape = Object.hasOwn(brands,a.entity) && brands[a.entity];
  const inner = a.entity === 'MSFT' ? '<i class="windows"></i>' :
    shape ? `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="${shape}"/></svg>` : a.ticker.slice(0,2);
  return `<span class="badge" data-logo="${shape ? a.entity : ''}">${inner}</span>`;
}
