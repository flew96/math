// Значки интерфейса — линейные, одного размера и толщины, цвет берут от текста.
// Контуры из набора Lucide (https://lucide.dev, лицензия ISC).
const PATHS = {
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  steps: '<path d="M10 12h11"/><path d="M10 18h11"/><path d="M10 6h11"/><path d="M4 10h2"/><path d="M4 6h1v4"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
  rotate: '<path d="M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2"/><path d="m15.194 13.707 3.814 1.86-1.86 3.814"/><path d="M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
};

/** Значок 16 px; cls — дополнительный класс (например, для значка внутри строки текста) */
export const icon = (name, cls = '') =>
  `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;

// Условные знаки построений: та же форма, что у построения на чертеже, цвет — цвет построения (--c)
const S = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
const LEGEND = {
  point: '<circle cx="8" cy="8" r="3" fill="currentColor"/>',
  ratio: `<path d="M2.5 13.5 13.5 2.5" ${S}/><circle cx="7" cy="9" r="2.25" fill="currentColor"/>`,
  center: `<path d="M3 3h10v10H3z" fill="currentColor" fill-opacity=".14" ${S}/><circle cx="8" cy="8" r="1.75" fill="currentColor"/>`,
  plane: `<path d="M2 12 5.5 4h8.5L10.5 12z" fill="currentColor" fill-opacity=".28" ${S}/>`,
  sphere: `<circle cx="8" cy="8" r="5.75" fill="currentColor" fill-opacity=".14" ${S}/><path d="M2.25 8c0 1.3 2.6 2.25 5.75 2.25S13.75 9.3 13.75 8" ${S} stroke-width="1.1"/>`,
  segment: `<path d="M3 13 13 3" ${S}/><circle cx="3" cy="13" r="1.75" fill="currentColor"/><circle cx="13" cy="3" r="1.75" fill="currentColor"/>`,
  parallel: `<path d="M2.5 10 10 2.5M6 13.5 13.5 6" ${S}/>`,
  perp: `<path d="M7 2.5v11M2.5 13.5h11M7 10.5h3v3" ${S}/>`,
  angle: `<path d="M2.5 13.5h11M2.5 13.5 10.5 3" ${S}/><path d="M8 13.5a5.5 5.5 0 0 0-2-4.3" ${S} stroke-width="1.1"/>`,
  pyramid: `<path d="M8 2.5 13.5 13h-11z" fill="currentColor" fill-opacity=".14" ${S}/>`,
  pierce: `<path d="M2 12 5.5 6h8.5L10.5 12z" fill="currentColor" fill-opacity=".2" ${S}/><circle cx="8" cy="9" r="2" fill="currentColor"/>`,
  centroid: `<path d="M8 2.5 13.5 13h-11z" ${S}/><circle cx="8" cy="9.5" r="1.75" fill="currentColor"/>`,
};

/** Какой условный знак у построения: на панели инструментов, в списке результатов */
export function legendShape(kind) {
  if (/^(sec|axial|level|chord|apexSec|plane3)/.test(kind)) return 'plane';
  if (/sphere/i.test(kind)) return 'sphere';
  if (kind.startsWith('angle')) return 'angle';
  if (kind === 'parLine') return 'parallel';
  if (['perpPlane', 'perpLine', 'commonPerp', 'perpLineThru', 'normLine'].includes(kind)) return 'perp';
  return { pyrVol: 'pyramid', linePlane: 'pierce' }[kind] || (kind in LEGEND ? kind : 'segment');
}

// Фигуры для строки «Фигура»: видимые рёбра и бледные невидимые
const SOLIDS = {
  cube: ['M4 9h11v11H4zM4 9l5-5h11v11l-5 5M15 9l5-5', 'M9 4v11h11M9 15l-5 5'],
  box: ['M2.5 11h13v8h-13zM2.5 11 8 6h13.5v8l-6 5M15.5 11l6-5', 'M8 6v8h13.5M8 14l-5.5 5'],
  prism: ['M3 7.5 10 10.5 21 6 13 3.5zM3 7.5v10l7 3.5V10.5M10 21l11-5V6', 'M13 3.5V13l-10 4.5M13 13l8 3'],
  pyramid: ['M12 2.5 2.5 17 14 21.5 21.5 15zM12 2.5l2 19', 'M12 2.5 10.5 13l-8 4M10.5 13l11 2'],
  tetra: ['M11.5 3 2.5 17l10 4.5L21.5 16zM11.5 3l1 18.5', 'M2.5 17l19-1'],
  frustum: ['M8 5 14 7l4-2.5L12.5 3zM8 5 3 17l11 4.5 7.5-6L18 4.5M14 7v14.5', 'M12.5 3 11 13.5 3 17M11 13.5l10.5 2'],
  cylinder: ['M5 6a7 2.75 0 0 0 14 0a7 2.75 0 0 0-14 0v12a7 2.75 0 0 0 14 0V6', 'M5 18a7 2.75 0 0 1 14 0'],
  cone: ['M12 2.5 4.5 18a7.5 3 0 0 0 15 0z', 'M4.5 18a7.5 3 0 0 1 15 0'],
  conefrustum: ['M8 5a4 1.6 0 0 0 8 0a4 1.6 0 0 0-8 0L4 18a8 3 0 0 0 16 0L16 5', 'M4 18a8 3 0 0 1 16 0'],
  ball: ['M3 12a9 9 0 0 0 18 0a9 9 0 0 0-18 0M3 12a9 3 0 0 0 18 0', 'M3 12a9 3 0 0 1 18 0'],
};
export const solidIcon = (kind) => {
  const [seen, hid] = SOLIDS[kind];
  return `<svg class="solid" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${hid}" stroke-width="1" stroke-dasharray="1.5 2" opacity=".6"/><path d="${seen}"/></svg>`;
};

export const legend = (shape) =>
  `<svg class="legend" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${LEGEND[shape] || LEGEND.segment}</svg>`;
