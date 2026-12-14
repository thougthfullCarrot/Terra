// devoverview.js — the Development map's first screen: all of Texas as a dark
// slab with its county lines, and a copper tower standing on each metro. A
// tower's height follows the metro's estimated cost filed in the last 24
// months (or its filing count, with the switch); the list beside it ranks the
// same numbers. Picking a metro (its tower, its label or its row) opens the
// street map for it (devmap.js).
//
// Numbers: filedTotals() over the headline projects in market.json, the same
// window and rules as filed.json and the home page. A metro with nothing
// filed in the window still gets a row and a stub tower. Costs are the
// filers' own estimates; status is never construction progress.
import { TEXAS_PLACES } from './live.js';
import { filedTotals } from './filed.js';
import { COUNTIES, LAND, project } from './texas-geo.js';

const SVG = 'http://www.w3.org/2000/svg';

/** The slab is seen from above and in front: y shrinks by this much. */
const TILT = 0.82;

/** Tallest tower, in map units, and the shortest one still drawn as a block. */
const PEAK = 68;
const STUB = 12;

/**
 * Where each metro's label sits, in map units: off to the side of its tower
 * with a leader, so DFW, the I-35 run and the coast don't print over each
 * other. A metro not listed gets a label just right of its tower.
 */
const LABEL_AT = {
  Dallas: [550, 96],
  'Fort Worth': [404, 136],
  Houston: [617, 272],
  Austin: [370, 230],
  'San Antonio': [339, 345],
  'College Station': [575, 202],
  'El Paso': [50, 150],
  Galveston: [623, 386],
  Midland: [172, 211],
  'New Braunfels': [454, 413],
  Lubbock: [183, 109]
};

const MODES = {
  cost: { label: 'Estimated cost', scale: 'estimated cost' },
  n: { label: 'Filings', scale: 'filing count' }
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** 2976 -> "3.0K", 143 -> "143". */
export function compactCount(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

/** 54198784648 -> "$54.2B", 1.2e9 -> "$1.20B", 499554724 -> "$500M", 12.3e6 -> "$12.3M". */
export function compactCost(n) {
  if (!(n > 0)) return '$0';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n < 2e9 ? 2 : 1)}B`;
  if (n >= 1e6) return `$${Number((n / 1e6).toFixed(n >= 1e8 ? 0 : 1))}M`;
  return `$${Math.round(n / 1e3).toLocaleString('en-US')}K`;
}

/** Per metro: filings on record (the build's TABS count when present) and the projects drawn. */
export function metroCounts(data, cities) {
  const read = new Map((data?.metros ?? []).map((m) => [m.city, m.filings]));
  return cities
    .map((city) => {
      const listed = (data?.projects ?? []).filter((p) => p.city === city);
      return { city, filings: Number.isFinite(read.get(city)) ? read.get(city) : listed.length, listed };
    })
    .sort((a, b) => b.filings - a.filings);
}

/**
 * The overview's numbers: one row per metro in `cities` with the cost and
 * count filed in the window (zero when it has none), the state's totals and
 * the window itself.
 */
export function overviewRows(data, cities) {
  const totals = filedTotals(data?.projects ?? [], data?.asOf);
  const by = new Map(totals.byCity.map((r) => [r.city, r]));
  const rows = cities.map((city) => ({ city, n: by.get(city)?.n ?? 0, cost: by.get(city)?.cost ?? 0 }));
  return {
    rows,
    n: rows.reduce((s, r) => s + r.n, 0),
    cost: rows.reduce((s, r) => s + r.cost, 0),
    since: totals.since,
    asOf: totals.asOf
  };
}

/** Tower height for a value against the biggest: area-like, so small metros still read. */
export function towerHeight(value, peak) {
  if (!(peak > 0) || !(value > 0)) return STUB;
  return Math.max(STUB, Math.round(PEAK * Math.sqrt(value / peak)));
}

/** "2024-12-09" -> "Dec 2024". */
function monthOf(day) {
  const d = new Date(`${String(day).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const show = (row, mode) => (mode === 'cost' ? compactCost(row.cost) : row.n.toLocaleString('en-US'));

const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>';

export function devOverview({ data, cities, onCity, compareHref = '' }) {
  const stats = overviewRows(data, cities);
  let mode = 'cost';
  let focus = '';

  const box = el('section', 'devx-overview');
  box.setAttribute('aria-labelledby', 'devo-title');

  // ---- The rail: title, totals, the switch, the ranked metros.
  const rail = el('div', 'devo-rail');
  const title = el('h2', 'devo-title', 'Texas');
  title.id = 'devo-title';
  title.append(el('span', 'devo-dot', '.'));
  const switcher = el('div', 'devo-switch');
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Rank the metros by');
  const modeButtons = Object.entries(MODES).map(([key, m]) => {
    const b = el('button', '', m.label);
    b.type = 'button';
    b.dataset.mode = key;
    b.addEventListener('click', () => {
      if (mode === key) return;
      mode = key;
      paint();
    });
    switcher.append(b);
    return b;
  });
  const league = el('ol', 'devo-league');
  league.setAttribute('aria-label', 'Metros; pick one to open its map');
  rail.append(
    el('p', 'devo-eyebrow', 'Development map'),
    title,
    el('p', 'devo-sum', `${stats.n.toLocaleString('en-US')} filings · ${compactCost(stats.cost)} in estimated costs`),
    switcher,
    league
  );
  if (compareHref) {
    const compare = el('a', 'devo-compare');
    compare.href = compareHref;
    compare.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15V9M8 15V4M13 15v-8"/></svg><span>Compare market data</span>' + ARROW;
    rail.append(compare);
  }

  // ---- The world: the slab and its towers.
  const world = el('div', 'devo-world');
  const top = el('div', 'devo-top');
  top.innerHTML = `<span>Texas · ${cities.length} metros</span><span class="devo-north" aria-hidden="true"><b>N</b><svg viewBox="0 0 16 17"><path d="M8 0 16 17 8 13 0 17Z" fill="#f5f4ed"/><path d="M8 0v13l8 4Z" fill="#86888b"/></svg></span>`;
  const map = svg('svg', { class: 'devo-map', viewBox: '-40 -12 800 551', role: 'group', 'aria-label': 'Texas development filings by metro' });
  map.innerHTML = `<defs>
      <linearGradient id="devo-face" x1=".3" x2=".8" y1="0" y2="1"><stop stop-color="#33373c"/><stop offset=".55" stop-color="#202327"/><stop offset="1" stop-color="#17191a"/></linearGradient>
      <linearGradient id="devo-copper" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffa467"/><stop offset="1" stop-color="#ed5517"/></linearGradient>
      <radialGradient id="devo-aura"><stop stop-color="#ff7c23" stop-opacity=".57"/><stop offset="1" stop-color="#ff702e" stop-opacity="0"/></radialGradient>
      <path id="devo-shape" d="${LAND}"/>
    </defs>
    <g class="devo-slab" transform="scale(1 ${TILT})" aria-hidden="true">
      <use href="#devo-shape" fill="#000" y="12" opacity=".53"/>
      <use href="#devo-shape" fill="#101113" stroke="#494a4b" stroke-width="1" y="7"/>
      <use href="#devo-shape" fill="url(#devo-face)" stroke="#949699" stroke-width="1.2"/>
      <path d="${COUNTIES}" stroke="#d3d7dc33" stroke-width=".82" fill="none"/>
    </g>`;
  const towers = svg('g', { class: 'devo-towers' });
  map.append(towers);
  const foot = el('div', 'devo-foot');
  const caption = el('span', 'devo-caption');
  const range = [monthOf(stats.since), monthOf(stats.asOf)].filter(Boolean).join(' – ');
  foot.append(Object.assign(el('span', 'devo-key'), { innerHTML: '<i></i>' }), el('span', 'devo-range', range));
  foot.firstChild.append(caption);
  world.append(top, map, foot);

  box.append(rail, world);

  const go = (city) => onCity(city);
  const pressable = (node, city) => {
    node.addEventListener('click', () => go(city));
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go(city);
      }
    });
  };

  /** Light one metro's row and tower together. */
  const setFocus = (city) => {
    focus = city;
    for (const node of box.querySelectorAll('[data-place]')) node.classList.toggle('on', node.dataset.place === city);
  };
  for (const kind of ['pointerover', 'focusin']) {
    box.addEventListener(kind, (e) => {
      const at = e.target.closest?.('[data-place]');
      if (at && at.dataset.place !== focus) setFocus(at.dataset.place);
    });
  }

  function tower(row, peak, i) {
    const at = TEXAS_PLACES[row.city];
    if (!at) return null;
    const [px, py] = project(at);
    const x = Math.round(px);
    const y = Math.round(py * TILT);
    const [lx, ly] = LABEL_AT[row.city] ?? [x + 60, y - 30];
    const right = lx > x;
    const dir = right ? 1 : -1;
    const t = towerHeight(row[mode], peak);
    const value = show(row, mode);
    const floors = Array.from({ length: Math.max(0, Math.floor((t - 2) / 5)) }, (_, k) => `M-8 ${-5 * k - 6}l8 4 8-4`).join('');
    const labelW = Math.max(62, 10 + row.city.length * 8.8);
    const pin = svg('g', {
      class: 'devo-pin',
      tabindex: 0,
      role: 'button',
      'data-place': row.city,
      'aria-label': `${row.city}: ${value}${mode === 'cost' ? ' estimated' : ' filings'}. Open its map.`,
      style: `--lag:${i * 36}ms`
    });
    pin.innerHTML = `<g transform="translate(${x} ${y})">
        <path fill="#0007" d="M-9 -4h17l${(t * 0.52).toFixed(1)} ${(t * 0.2).toFixed(1)} -17 4L-9 -4"/>
        <ellipse class="devo-shine" rx="44" ry="28" fill="url(#devo-aura)"/>
        <path class="devo-landring" d="M-16 0 0 -8 16 0 0 8Z" fill="none"/>
        <g class="devo-column">
          <path d="M-8 -4V${-t - 4}L0 ${-t}V0Z" fill="url(#devo-copper)"/>
          <path d="M0 0V${-t}l8 -4V-4Z" fill="#c64c19"/>
          <path d="${floors}" fill="none" stroke="#ffffff57" stroke-width=".7"/>
          <path d="M-8 ${-t - 4}l8 -4 8 4-8 4Z" fill="#ffbb83" stroke="#ffe6cb" stroke-width=".9"/>
        </g>
      </g>
      <path class="devo-rule" d="M${x} ${y - t - 4} L${lx - 25 * dir} ${ly} H${lx - 6 * dir}" fill="none" vector-effect="non-scaling-stroke"/>
      <g transform="translate(${lx} ${ly})" text-anchor="${right ? 'start' : 'end'}">
        <rect x="${right ? -5 : 5 - labelW}" y="-21" width="${labelW}" height="44" fill="transparent"/>
        <text class="devo-name" y="-2"></text>
        <text class="devo-val" y="16"></text>
      </g>`;
    pin.querySelector('.devo-name').textContent = row.city;
    pin.querySelector('.devo-val').textContent = value;
    pressable(pin, row.city);
    return pin;
  }

  function paint() {
    const ranked = [...stats.rows].sort((a, b) => b[mode] - a[mode] || a.city.localeCompare(b.city));
    const peak = ranked[0]?.[mode] ?? 0;
    for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    league.replaceChildren(
      ...ranked.map((row, i) => {
        const li = el('li');
        const b = el('button', 'devo-row');
        b.type = 'button';
        b.dataset.place = row.city;
        b.setAttribute('aria-label', `${row.city}: ${show(row, mode)}${mode === 'cost' ? ' estimated' : ' filings'}. Open its map.`);
        b.append(el('small', '', String(i + 1).padStart(2, '0')), el('b', '', row.city), el('span', 'devo-v', show(row, mode)));
        b.insertAdjacentHTML('beforeend', ARROW);
        b.addEventListener('click', () => go(row.city));
        li.append(b);
        return li;
      })
    );
    // North to south, so a tower nearer the viewer stands in front of the ones behind it.
    const drawn = ranked.map((row, i) => ({ row, i })).sort((a, b) => (TEXAS_PLACES[b.row.city]?.[1] ?? 0) - (TEXAS_PLACES[a.row.city]?.[1] ?? 0));
    towers.replaceChildren(...drawn.map(({ row, i }) => tower(row, peak, i)).filter(Boolean));
    caption.textContent = `Height scales with √${MODES[mode].scale}`;
    setFocus(focus || ranked[0]?.city || '');
  }
  paint();
  return box;
}
