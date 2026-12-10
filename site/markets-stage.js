// markets-stage.js — the Markets page in the Horizon look: one metro on
// stage at a time (its name, metro, and the topic's headline figures with
// their ranks) beside a Texas map of every metro, Previous/Next and a rail
// of every metro, then all of them ranked on one figure as bars. Picking a
// bar or a dot puts that metro on stage; "Open <city>" goes to the city's
// own page (markets-view.js).
//
// Motion: the stage moves on to the next metro every few seconds until the
// visitor picks one (a line under the rail fills as it waits, and it holds
// while the pointer or focus is on the stage); the map's ring glides to the
// metro on stage; figures count to their new values; the bars slide into
// their new order and grow to their new lengths. None of it runs with
// reduced motion.
//
// Every figure, rank and "same as <metro>" note comes from market.js, the
// same helpers the table and city pages use. A figure a city repeats from
// its metro is shown with that note and is not ranked twice.
import { defaultOrder, formatValue, ordinal, rankedCount, ranks, sharedWith, sortMarkets } from './market.js';
import { countText, placeOf, texasMap } from './live.js';

const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
/** How long each metro stays on stage before the next one, while nobody has picked one. */
const DWELL_MS = 7000;
/** Labeled on the map whatever is on stage: the big metros, spread out enough not to collide. */
const MAP_LABELS = ['Dallas', 'Houston', 'Austin', 'San Antonio', 'Lubbock'];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** The metro on stage and the figure the bars rank by survive re-renders. */
let onStage = null;
let barKey = null;
let keysBound = false;
/** Once the visitor picks a metro, the stage stops moving on by itself for the rest of the visit. */
let picked = false;

/** "#2 of 11" where the metric has a better end; "3rd highest of 11" where it has none (rent, prices). */
function rankText(markets, metric, city) {
  const market = markets.find((m) => m.city === city);
  if (!market || market.values?.[metric.key] == null) return 'No figure';
  const shared = sharedWith(market, metric.key);
  if (shared) return `Same as ${shared}`;
  const place = ranks(markets, metric).get(city);
  const n = rankedCount(markets, metric.key);
  if (!place) return '';
  return metric.better ? `#${place} of ${n}` : `${ordinal(place)} highest of ${n}`;
}

/** One dot per ranked metro, the metro on stage filled: where it stands at a glance. */
function rankDots(markets, metric, city) {
  const market = markets.find((m) => m.city === city);
  if (!market || market.values?.[metric.key] == null || sharedWith(market, metric.key)) return null;
  const place = ranks(markets, metric).get(city);
  const n = rankedCount(markets, metric.key);
  if (!place || !n) return null;
  const dots = el('span', 'rank-dots');
  dots.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= n; i++) {
    const dot = el('i', i === place ? 'on' : '');
    dot.style.setProperty('--d', String(i));
    dots.append(dot);
  }
  return dots;
}

/**
 * @param {object} o
 * @param {object} o.snapshot    the pruned market snapshot
 * @param {object} o.group       the open topic (its metrics lead the stage)
 * @param {(key: string) => object|undefined} o.metricFor
 * @param {(city: string) => string} o.cityHref   the city page's hash
 */
export function marketStage({ snapshot, group, metricFor, cityHref }) {
  const markets = snapshot.markets;
  const metrics = group.metrics.map(metricFor).filter(Boolean).filter((m) => markets.some((x) => x.values?.[m.key] != null));
  const lead = metrics[0];
  if (!lead) return el('p', 'muted', 'No figures for this topic yet.');
  const order = sortMarkets(markets, lead.key, defaultOrder(lead));
  if (!order.some((m) => m.city === onStage)) onStage = order[0].city;
  if (!metrics.some((m) => m.key === barKey)) barKey = lead.key;
  const shown = metrics.slice(0, 4);
  const popKey = ['population', 'populationEstimate'].find((key) => metricFor(key) && markets.some((m) => m.values?.[key] != null)) ?? null;

  const root = el('div', 'mstage-wrap');

  // ---- The stage.
  const stage = el('section', 'mstage');
  stage.setAttribute('aria-label', 'One market at a time');
  const top = el('div', 'mstage-top');
  const count = el('p', 'mstage-count');
  const arrows = el('div', 'mstage-arrows');
  const prev = el('button', 'mstage-arrow');
  prev.type = 'button';
  prev.setAttribute('aria-label', 'Previous market');
  prev.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3L5 9l6 6"/></svg>';
  const next = el('button', 'mstage-arrow');
  next.type = 'button';
  next.setAttribute('aria-label', 'Next market');
  next.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 3l6 6-6 6"/></svg>';
  arrows.append(prev, next);
  top.append(count, arrows);

  const body = el('div', 'mstage-body');
  const copy = el('div', 'mstage-copy');
  const name = el('h2', 'mstage-city');
  name.setAttribute('aria-live', 'polite');
  const metro = el('p', 'mstage-metro');
  const figs = el('div', 'mstage-figs');
  const open = el('a', 'mstage-open');
  copy.append(name, metro, figs, open);
  const mapBox = el('figure', 'mstage-map');
  const mapNote = el('figcaption', 'mstage-map-note', `Dot size: ${popKey ? 'population' : 'one per metro'} · labels: ${lead.label.toLowerCase()} · a dot puts its metro on stage`);
  body.append(copy, mapBox);

  const rail = el('div', 'mstage-rail');
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', 'Markets');
  for (const m of order) {
    const b = el('button', '', m.city);
    b.type = 'button';
    b.addEventListener('click', () => choose(m.city));
    rail.append(b);
  }
  stage.append(top, body, rail);

  // ---- All of them on one figure.
  const compare = el('section', 'mcompare');
  const chead = el('div', 'mcompare-head');
  chead.append(el('h3', 'mcompare-title', `All ${order.length}, one figure`));
  const pick = el('div', 'mcompare-pick');
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', 'Figure');
  for (const m of metrics) {
    const b = el('button', 'mcompare-chip', m.label);
    b.type = 'button';
    b.dataset.key = m.key;
    b.addEventListener('click', () => {
      barKey = m.key;
      drawBars();
    });
    pick.append(b);
  }
  chead.append(pick);
  const bars = el('div', 'mcompare-bars');
  const note = el('p', 'mcompare-note');
  compare.append(chead, bars, note);
  root.append(stage, compare);

  /** The visitor's own pick: the stage stops moving on by itself. */
  function choose(city) {
    picked = true;
    put(city);
  }

  let mapCity = null;
  function drawMap(city) {
    const lv = (m) => m.values?.[lead.key];
    const pops = popKey ? markets.map((m) => m.values?.[popKey]).filter((v) => v != null) : [];
    const most = Math.max(1, ...pops);
    const places = [];
    const hereAt = placeOf(city)?.at;
    // The metro on stage reads to its left in the crowded east, to its right in the west; labels in that stretch make room.
    const hereLeft = hereAt ? hereAt[0] > -99 : false;
    const near = (at) => {
      if (!hereAt || Math.abs(at[1] - hereAt[1]) > 1.2) return false;
      const dx = at[0] - hereAt[0];
      return hereLeft ? dx > -4.5 && dx < 1.2 : dx > -1.2 && dx < 4.5;
    };
    for (const m of markets) {
      const place = placeOf(m.city);
      if (!place) continue;
      const pop = popKey ? m.values?.[popKey] : null;
      // The metro on stage is always labeled; a neighbor's label makes room for it.
      const labeled = m.city === city || (MAP_LABELS.includes(m.city) && !near(place.at));
      places.push({
        name: m.city,
        at: place.at,
        r: pop != null ? 3 + Math.sqrt(pop / most) * 9 : 4,
        label: labeled ? m.city : '',
        count: labeled && lv(m) != null ? formatValue(lv(m), lead.unit) : null,
        side: m.city === city ? (hereLeft ? -1 : 1) : place.at[0] < -98.2 ? -1 : 1,
        tone: m.city === city ? 'hot' : '',
        onPick: (n) => choose(n)
      });
    }
    // The biggest dots first, so a small metro's dot stays clickable on top of a big neighbor's.
    places.sort((a, b) => b.r - a.r);
    const svg = texasMap(places, { label: `Texas metros; ${city} on stage`, picked: city, from: mapCity, animate: !mapBox.firstChild });
    mapCity = city;
    mapBox.replaceChildren(svg, mapNote);
  }

  /** Each word on one line, the whole name as large as fits: "New Braunfels" never breaks mid-word. */
  let fitWidth = 0;
  function fitName(force = true) {
    const room = name.clientWidth;
    if (!room || (!force && room === fitWidth)) return;
    fitWidth = room;
    name.style.fontSize = '';
    const widest = Math.max(...[...name.querySelectorAll('.word')].map((w) => w.scrollWidth));
    if (widest > room) name.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(name).fontSize) * (room / widest) * 0.98)}px`;
  }

  function put(city) {
    onStage = city;
    const i = order.findIndex((m) => m.city === city);
    const m = order[i];
    count.textContent = `Market ${i + 1} of ${order.length} · ranked by ${lead.label.toLowerCase()}`;
    let k = 0;
    name.replaceChildren(...m.city.split(' ').flatMap((word, w) => {
      const span = el('span', 'word');
      span.append(...[...word].map((c) => {
        const s = el('span', 'ch', c);
        s.style.setProperty('--k', String(k++));
        return s;
      }));
      return w ? [' ', span] : [span];
    }));
    name.setAttribute('aria-label', m.city);
    name.classList.remove('swap');
    void name.offsetWidth; // restart the letters' entrance
    name.classList.add('swap');
    fitName();
    metro.textContent = m.metro ?? '';
    const before = [...figs.querySelectorAll('.mstage-fig b')].map((b) => b.textContent);
    figs.replaceChildren(...shown.map((metric, f) => {
      const box = el('div', 'mstage-fig');
      const shared = sharedWith(m, metric.key);
      const num = el('b', 'num');
      countText(num, before[f] ?? '', formatValue(m.values?.[metric.key], metric.unit), 520);
      box.append(num, el('span', 'label', metric.label));
      const rank = el('span', 'rank');
      const dots = metric.better ? rankDots(markets, metric, m.city) : null;
      if (dots) rank.append(dots);
      rank.append(el('span', '', rankText(markets, metric, m.city)));
      box.append(rank);
      if (shared) box.title = `Same figure as ${shared} (shared metro)`;
      return box;
    }));
    open.href = cityHref(m.city);
    open.textContent = `Open ${m.city} →`;
    for (const b of rail.children) {
      b.setAttribute('aria-current', String(b.textContent === m.city));
      b.style.removeProperty('--wait');
    }
    const current = rail.children[i];
    if (current && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: current.offsetLeft - rail.clientWidth / 2 + current.offsetWidth / 2, behavior: still() ? 'auto' : 'smooth' });
    drawMap(m.city);
    waited = 0;
    drawBars();
  }

  /** Bars keep their element per metro, so a new figure slides them to their new order instead of redrawing. */
  const barFor = new Map();
  function barNode(m) {
    let b = barFor.get(m.city);
    if (b) return b;
    b = el('button', 'mcompare-bar');
    b.type = 'button';
    b.dataset.city = m.city;
    const track = el('span', 'track');
    track.append(el('i'));
    b.append(el('span', 'city', m.city), track, el('span', 'val num'));
    b.addEventListener('click', () => {
      choose(m.city);
      stage.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
    });
    barFor.set(m.city, b);
    return b;
  }

  function drawBars() {
    const metric = metricFor(barKey) ?? lead;
    for (const b of pick.children) b.setAttribute('aria-pressed', String(b.dataset.key === metric.key));
    const rows = sortMarkets(markets, metric.key, defaultOrder(metric)).filter((m) => m.values?.[metric.key] != null);
    const vals = rows.map((m) => m.values[metric.key]);
    const lo = Math.min(0, ...vals);
    const hi = Math.max(0, ...vals);
    const span = hi - lo || 1;
    const was = new Map([...barFor.values()].filter((b) => b.isConnected).map((b) => [b.dataset.city, b.getBoundingClientRect().top]));
    const nodes = rows.map((m) => {
      const v = m.values[metric.key];
      const shared = sharedWith(m, metric.key);
      const b = barNode(m);
      b.classList.toggle('on', m.city === onStage);
      const fill = b.querySelector('.track i');
      // Bars grow from zero, so a negative change reads as a bar to the left of the axis.
      const zero = ((0 - lo) / span) * 100;
      const at = ((v - lo) / span) * 100;
      fill.style.left = `${Math.min(zero, at)}%`;
      fill.style.width = `${Math.max(0.6, Math.abs(at - zero))}%`;
      const val = b.querySelector('.val');
      const text = `${formatValue(v, metric.unit)}${shared ? '*' : ''}`;
      if (val.textContent && val.textContent !== text) countText(val, val.textContent, text, 520);
      else val.textContent = text;
      b.title = shared ? `Same figure as ${shared} (shared metro)` : '';
      return b;
    });
    bars.replaceChildren(...nodes);
    if (was.size && !still()) {
      for (const b of nodes) {
        const from = was.get(b.dataset.city);
        if (from == null) continue;
        const d = from - b.getBoundingClientRect().top;
        if (Math.abs(d) > 1) b.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.04)' });
      }
    }
    const sharedAny = rows.some((m) => sharedWith(m, metric.key));
    note.textContent = `${metric.label}${metric.note ? ` · ${metric.note}` : ''}${sharedAny ? ' · * repeats its metro’s figure' : ''}`;
  }

  const step = (d) => {
    const i = order.findIndex((m) => m.city === onStage);
    put(order[(i + d + order.length) % order.length].city);
  };
  prev.addEventListener('click', () => {
    picked = true;
    step(-1);
  });
  next.addEventListener('click', () => {
    picked = true;
    step(1);
  });
  if (!keysBound) {
    keysBound = true;
    addEventListener('keydown', (e) => {
      const live = document.querySelector('.mstage');
      if (!live || !live.isConnected || live.closest('[hidden]') || e.target.closest?.('input, select, textarea')) return;
      if (e.key === 'ArrowRight') live.querySelector('.mstage-arrow:last-child')?.click();
      if (e.key === 'ArrowLeft') live.querySelector('.mstage-arrow:first-child')?.click();
    });
  }

  // ---- Moving on by itself: only while nobody has picked a metro, the page is showing and nothing is held.
  let waited = 0;
  let last = 0;
  const held = () => stage.matches(':hover') || stage.contains(document.activeElement) || document.hidden;
  const tick = (now) => {
    if (!root.isConnected) return;
    const dt = last ? Math.min(now - last, 100) : 0;
    last = now;
    const current = rail.querySelector('[aria-current="true"]');
    if (picked || still() || root.closest('[hidden]')) {
      current?.style.removeProperty('--wait');
    } else {
      if (!held()) waited += dt;
      current?.style.setProperty('--wait', String(Math.min(1, waited / DWELL_MS)));
      if (waited >= DWELL_MS) step(1);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new ResizeObserver(() => fitName(false)).observe(copy);
  document.fonts?.ready.then(() => fitName());

  put(onStage);
  return root;
}
