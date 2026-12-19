// home-view.js — the signed-in Home (#home): this week across Texas, for the
// member's metro. Everything on it comes from the site's own files:
//   filed.json        filed cost per metro (the market card's total and mix)
//   market.json       members' project list: the small skyline and new filings
//   the jobs feed     open roles, roles for you, the roles sparkline (app.js)
//   news.json         headlines;  events.json  upcoming events
//   the tracker       stage counts, when the member uses it
// A file that is missing or empty leaves its part out rather than a guess.
import { filterEvents, dateParts, zoneOf } from './events.js';
import { filterHeadlines } from './news.js';
import { categoryList, projectCategory } from './market.js';
import { countLabel, daysSince, homeDate, homeFeed, metroChoices, newSince, nextVisit, perDay, pickMetro, rolesFor, shortMoney, sinceLabel, skylineBlocks, slotDay, timeAgo } from './home.js';
import { trackerOn, trackedRows } from './tracker-view.js';
import { groupByStage } from './tracker.js';
import { metroProjects, marketSnapshot, showSection } from './markets-view.js';
import { homeSky } from './home-sky.js';

const $ = (id) => document.getElementById(id);
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const CATS = new Map(categoryList().map((c) => [c.key, c]));
const colorOf = (p) => CATS.get(projectCategory(p))?.color ?? '#9b958d';
const labelOf = (p) => CATS.get(projectCategory(p))?.label ?? '';
const ROLE_COLOR = '#8fd3a8';
const KINDS = [
  ['all', 'All'],
  ['filing', 'Filings'],
  ['role', 'Roles'],
  ['news', 'News']
];
const TRACK_COLORS = { Saved: '#9b958d', Applied: '#6874c8', Interviewing: '#e7c76a', Offer: '#8fd3a8' };

let account = null;
let hooks = { isSaved: () => false, toggleSave: () => {}, openJob: () => {} };
let jobs = [];
let homeCity = '';
let files = null;
let loading = null;
let metro = '';
let kind = 'all';
let sky = null;
let visit = null;
const VISIT_KEY = 'terra-home-visit';

/** Whether the hash opens Home (markets-view.js asks). */
export function homeOpen(hash = location.hash) {
  return new URLSearchParams(hash.replace(/^#/, '')).has('home');
}

/** account.js hands over its profile and tour openers once a member is in, and null on sign-out. */
export function setHomeAccount(next) {
  account = next;
  // The Home tab only exists for a signed-in member.
  $('tab-home').hidden = !next;
  showSection();
  if (!next) {
    files = null;
    loading = null;
    metro = '';
    drawn.clear();
    for (const id of ['home-jobs-count', 'home-news-count', 'home-events-count']) $(id).hidden = true;
  }
  draw();
}

/** app.js calls this whenever the feed is drawn: the open roles. */
export function setHomeJobs(total, list = []) {
  jobs = list;
  setCount('home-jobs-count', countLabel(total, 'open role', 'listed now'));
  draw();
}

/** app.js: the member's profile, for their home city. */
export function setHomeProfile(profile) {
  homeCity = profile?.homeCity ?? '';
  if (!metro && files) metro = pickMetro(homeCity, files.filed?.byCity);
  draw();
}

/** Saved state changed elsewhere (a star in Jobs, the tracker): redraw the stars. */
export function homeSavedChanged() {
  draw();
}

/** app.js hands over how a job is saved and opened, so Home's stars and rows act as the Jobs page's do. */
export function startHome(next = {}) {
  hooks = { ...hooks, ...next };
  $('home-profile').addEventListener('click', () => account?.openProfile());
  $('home-tour').addEventListener('click', () => account?.openTour());
  window.addEventListener('hashchange', draw);
  const canvas = $('home-sky');
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    sky?.tilt((e.clientX - r.left) / r.width - 0.5);
  });
  canvas.addEventListener('pointerleave', () => sky?.tilt(0));
  canvas.addEventListener('click', () => $('home-mk-open').click());
  draw();
}

/** This visit's record: the end of the last one, read once per page and kept up to date as the member leaves. */
function lookVisit() {
  if (visit) return visit;
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(VISIT_KEY) ?? 'null');
  } catch {
    stored = null;
  }
  visit = nextVisit(stored);
  const save = () => {
    try {
      localStorage.setItem(VISIT_KEY, JSON.stringify({ last: visit.last, at: Date.now() }));
    } catch {
      // Private browsing or storage off: every visit counts the past week.
    }
  };
  save();
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
  return visit;
}

let revision=0, stopDashboard;
async function copperHome(id) {
  if (!files.filed?.byCity?.some(c=>c.city===metro)) return;
  const [{dashboard},projects] = await Promise.all([import('./copper/dashboard.js'),metroProjects(metro)]);
  if(id!==revision || !account || !homeOpen())return;
  const host = $('copper-home');
  const events=upcoming(metro);
  const headlines=files.news?filterHeadlines(files.news,{city:metro}):[];
  stopDashboard=dashboard(host,metro,files,projects,headlines,
    [...events,...upcoming().filter(e=>!events.includes(e))], city=>{metro=city;draw()});
  $('home-view').classList.add('with-copper');
}

function draw() {
  const id=++revision;
  stopDashboard?.();
  stopDashboard=null;
  if (!homeOpen() || !account) {
    $('home-view').classList.remove('with-copper');
    $('copper-home').shadowRoot?.replaceChildren();
  }
  // markets-view.js shows and hides the section itself; this fills it in.
  if (!homeOpen() || !account) {
    sky?.stop();
    sky = null;
    const canvas = $('home-sky');
    if (canvas) canvas.dataset.metro = '';
    return;
  }
  $('home-tracker-item').hidden = !trackerOn();
  $('home-today').textContent = homeDate();
  if (!files) {
    const request = loading ??= loadFiles().then((got) => {
      if (request !== loading || !account) return;
      files = got;
      metro ||= pickMetro(homeCity, got.filed?.byCity);
      counts();
      draw();
    });
    return;
  }
  if (files.filed?.byCity?.some(c=>c.city===metro)) {
    copperHome(id).catch(() => {
      if(id!==revision) return;
      $('home-view').classList.remove('with-copper');
      drawStats();drawSince();drawMarket();drawFeed();drawEvents();
    });
    return;
  }
  drawStats();
  drawSince();
  drawMarket();
  drawFeed();
  drawRoles();
  drawTrack();
  drawEvents();
}

async function loadFiles() {
  const [filed, news, events, market] = await Promise.all([readJson('filed.json'), readJson('news.json'), readJson('events.json'), marketSnapshot().catch(() => null)]);
  return { filed, news, events, projects: market?.developments?.projects ?? [] };
}

/** The four doors' counts: headlines and upcoming events across Texas. */
function counts() {
  const headlines = (files.news?.cities ?? []).reduce((sum, city) => sum + (city.headlines?.length ?? 0), 0);
  setCount('home-news-count', countLabel(headlines, 'headline', 'in the latest update'));
  setCount('home-events-count', countLabel(upcoming().length, 'upcoming event', 'listed'));
}

function upcoming(city = '') {
  try {
    return files?.events ? filterEvents(files.events, { city }) : [];
  } catch {
    return [];
  }
}

// ---- This week's three numbers, each with its recent trend as a line.
function drawStats() {
  const here = upcoming(metro);
  const stats = [];
  if (jobs.length) {
    const days = perDay(jobs.map((j) => j.postedAt));
    const week = days.slice(-7).reduce((a, b) => a + b, 0);
    stats.push({ cap: 'Open roles', value: jobs.length.toLocaleString('en-US'), note: week ? `${week} posted in the last 7 days` : 'Across Texas', line: days, verb: 'posted on', color: ROLE_COLOR, href: '#' });
  }
  const headlines = files.news ? filterHeadlines(files.news, { city: metro }) : [];
  if (headlines.length) {
    const days = perDay(headlines.map((h) => h.publishedAt));
    stats.push({ cap: 'Headlines', value: headlines.length.toLocaleString('en-US'), note: `About ${metro}, latest update`, line: days, verb: 'published on', color: '#6874c8', href: '#news' });
  }
  const all = upcoming();
  if (all.length) {
    const soon = here.length ? here : all;
    stats.push({ cap: 'Upcoming events', value: soon.length.toLocaleString('en-US'), note: here.length ? `In ${metro}` : 'Across Texas', line: null, color: '#e7c76a', href: '#events' });
  }
  if (!changed('stats', JSON.stringify(stats.map((s) => [s.cap, s.value, s.note, s.line])))) return;
  $('home-stats').replaceChildren(
    ...stats.map((s, i) => {
      const li = el('li');
      const a = el('a', 'hd-stat');
      a.href = s.href;
      a.append(el('span', 'hd-cap', s.cap), el('b', '', s.value), el('span', 'hd-stat-note', s.note));
      if (s.line?.some((v) => v > 0)) {
        const wrap = el('span', 'hd-spark-wrap');
        wrap.append(spark(s.line, s.color, i), el('i', 'hd-spark-guide'), el('i', 'hd-spark-dot'));
        wrap.style.setProperty('--c', s.color);
        a.append(wrap);
        scrubbable(a, s, wrap);
      }
      li.append(a);
      return li;
    })
  );
}

// ---- Since you were here: what's new since the last visit, under the welcome.
function drawSince() {
  const { last } = lookVisit();
  const headlines = files.news ? filterHeadlines(files.news, { city: metro }) : [];
  const n = newSince({ projects: files.projects, jobs, headlines, metro, last });
  const chips = [];
  if (n.filings) chips.push({ n: n.filings, text: `new ${n.filings === 1 ? 'filing' : 'filings'} in ${metro}`, extra: shortMoney(n.filedCost), href: `#markets&tool=map&city=${encodeURIComponent(metro)}` });
  if (n.roles) chips.push({ n: n.roles, text: `new ${n.roles === 1 ? 'role' : 'roles'}`, href: '#' });
  if (n.headlines) chips.push({ n: n.headlines, text: n.headlines === 1 ? 'headline' : 'headlines', href: '#news' });
  const label = sinceLabel(last);
  if (!changed('since', JSON.stringify([label, chips]))) return;
  const box = $('home-since');
  const head = el('span', 'hd-cap hd-since-cap', label.replace(/^./, (c) => c.toUpperCase()));
  if (!chips.length) {
    box.replaceChildren(head, el('span', 'hd-since-quiet', 'Nothing new yet. New filings and roles land each morning.'));
    return;
  }
  box.replaceChildren(
    head,
    ...chips.map((c, i) => {
      const a = el('a', 'hd-since-chip');
      a.href = c.href;
      const b = el('b', '', '0');
      a.append(b, ` ${c.text}`);
      if (c.extra) a.append(el('span', 'hd-since-extra', c.extra));
      roll(b, c.n, 0, 500 + i * 120);
      return a;
    })
  );
}

/** Rolls a number from `from` to `to` (a quick count, never scrambled digits); instant with reduced motion. */
function roll(node, to, from = Number(String(node.textContent).replace(/[^0-9.-]/g, '')) || 0, ms = 320) {
  cancelAnimationFrame(node._roll ?? 0);
  if (reduced() || from === to) {
    node.textContent = to.toLocaleString('en-US');
    return;
  }
  const start = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - start) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    node.textContent = Math.round(from + (to - from) * e).toLocaleString('en-US');
    if (k < 1) node._roll = requestAnimationFrame(step);
  };
  node._roll = requestAnimationFrame(step);
}

/**
 * Drag or hover along a stat's line to read each day: the big number rolls to
 * that day's count and the note names the day; leaving rolls back.
 */
function scrubbable(a, s, wrap) {
  const big = a.querySelector('b');
  const note = a.querySelector('.hd-stat-note');
  const total = Number(String(s.value).replace(/[^0-9.-]/g, '')) || 0;
  const guide = wrap.querySelector('.hd-spark-guide');
  const dot = wrap.querySelector('.hd-spark-dot');
  const n = s.line.length;
  const max = Math.max(...s.line, 1);
  let at = -1;
  const show = (k) => {
    if (k === at) return;
    at = k;
    const x = (k / (n - 1)) * 100;
    guide.style.left = dot.style.left = `${x}%`;
    dot.style.top = `${((32 - (s.line[k] / max) * 28) / 34) * 100}%`;
    wrap.classList.add('on');
    roll(big, s.line[k]);
    note.textContent = `${s.verb} ${slotDay(k, n)}`;
  };
  const hide = () => {
    if (at < 0) return;
    at = -1;
    wrap.classList.remove('on');
    roll(big, total);
    note.textContent = s.note;
  };
  wrap.addEventListener('pointermove', (e) => {
    const r = wrap.getBoundingClientRect();
    show(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  });
  wrap.addEventListener('pointerleave', hide);
  wrap.addEventListener('pointercancel', hide);
}

function spark(values, color, i) {
  const max = Math.max(...values, 1);
  const pts = values.map((v, k) => `${((k / (values.length - 1)) * 100).toFixed(1)},${(32 - (v / max) * 28).toFixed(1)}`);
  const svg = svgEl('svg', { viewBox: '0 0 100 34', preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'hd-spark' });
  svg.append(svgEl('path', { d: `M${pts.join('L')}L100,34L0,34Z`, class: 'hd-spark-area' }));
  const line = svgEl('path', { d: `M${pts.join('L')}`, stroke: color, pathLength: '400', class: 'hd-spark-line' });
  line.style.animationDelay = `${0.3 + i * 0.1}s`;
  svg.append(line);
  return svg;
}

// ---- The market card: the metro's skyline, its total, and the metro switches.
function drawMarket() {
  const rows = files.filed?.byCity ?? [];
  const row = rows.find((r) => r.city === metro);
  $('home-market').hidden = !row;
  if (!row) {
    sky?.stop();
    sky = null;
    return;
  }
  $('home-mk-total').textContent = shortMoney(row.cost);
  $('home-mk-sub').textContent = `${metro} · ${row.n.toLocaleString('en-US')} filings`;
  $('home-mk-open').href = `#markets&tool=map&view=copper&city=${encodeURIComponent(metro)}`;
  $('home-metros').replaceChildren(
    ...metroChoices(rows, metro).map((city) => {
      const b = el('button', 'hd-pill', city);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(city === metro));
      b.addEventListener('click', () => {
        if (city === metro) return;
        metro = city;
        draw();
      });
      return b;
    })
  );
  const blocks = skylineBlocks(files.projects, metro, colorOf);
  const canvas = $('home-sky');
  const mix = $('home-mix');
  if (blocks.length >= 6) {
    canvas.hidden = false;
    mix.hidden = true;
    canvas.setAttribute('aria-label', `${metro}'s ${blocks.length} biggest filings as a small 3D skyline, each block as tall as the square root of its filed cost. Opens the development map.`);
    $('home-mk-key').textContent = `Biggest ${blocks.length} filings · height is filed cost`;
    if (!sky) {
      sky = homeSky(canvas, { reduced: reduced() });
      canvas.dataset.metro = '';
    }
    if (canvas.dataset.metro !== metro) {
      canvas.dataset.metro = metro;
      sky.set(blocks);
    }
  } else {
    // No project list (or too few located projects): the category mix instead, from filed.json.
    sky?.stop();
    sky = null;
    canvas.hidden = true;
    canvas.dataset.metro = '';
    mix.hidden = false;
    const cats = (files.filed.categories ?? []).filter((c) => row.mix?.[c.key] > 0).sort((a, b) => row.mix[b.key] - row.mix[a.key]);
    mix.replaceChildren(
      ...cats.map((c) => {
        const bar = el('div', 'hd-mix-row');
        const fill = el('i');
        fill.style.setProperty('--w', `${Math.max(2, (row.mix[c.key] / row.mix[cats[0].key]) * 100)}%`);
        fill.style.setProperty('--c', c.color);
        bar.append(el('span', '', c.label), fill, el('b', '', shortMoney(row.mix[c.key])));
        return bar;
      })
    );
    $('home-mk-key').textContent = 'Filed cost by kind of project';
  }
}

// ---- New this week: filings, roles and headlines in one list.
function drawFeed() {
  $('home-kinds').replaceChildren(
    ...KINDS.map(([key, label]) => {
      const b = el('button', 'hd-chip', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(kind === key));
      b.addEventListener('click', () => {
        kind = key;
        drawFeed();
      });
      return b;
    })
  );
  const headlines = files.news ? filterHeadlines(files.news, { city: metro }) : [];
  const items = homeFeed({ projects: files.projects, jobs, headlines, metro, labelOf }, 6).filter((i) => kind === 'all' || i.kind === kind);
  const list = $('home-feed');
  if (!changed('feed', `${kind}|${items.slice(0, 6).map((i) => `${i.kind}${i.title}${i.at}`).join('|')}`)) return;
  if (!items.length) {
    list.replaceChildren(el('li', 'hd-empty', 'Nothing new here yet.'));
    return;
  }
  list.replaceChildren(
    ...items.slice(0, 6).map((item, i) => {
      const li = el('li');
      const color = item.kind === 'filing' ? colorOf(item.ref) : item.kind === 'role' ? ROLE_COLOR : '#f0f0fa';
      const row = item.kind === 'news' ? el('a', 'hd-row') : el('button', 'hd-row');
      if (item.kind === 'news') {
        row.href = item.ref.url;
        row.target = '_blank';
        row.rel = 'noopener noreferrer';
      } else {
        row.type = 'button';
        row.addEventListener('click', () => (item.kind === 'role' ? hooks.openJob(item.ref) : (location.hash = `markets&tool=map&city=${encodeURIComponent(metro)}`)));
      }
      row.style.setProperty('--c', color);
      row.style.animationDelay = `${i * 0.05}s`;
      const text = el('span', 'hd-row-text');
      text.append(el('b', '', item.title), el('span', '', item.meta));
      const right = el('span', 'hd-row-r');
      right.append(el('b', '', item.value), el('span', '', timeAgo(item.at)));
      row.append(el('i', 'hd-dot'), text, right);
      li.append(row);
      return li;
    })
  );
}

// ---- Roles for you: three roles, how fresh each is, and a star to save it.
function drawRoles() {
  const list = $('home-roles');
  const picks = rolesFor(jobs, metro);
  if (!changed('roles', picks.map((j) => `${j.id}${hooks.isSaved(j.id)}`).join('|'))) return;
  if (!picks.length) {
    list.replaceChildren(el('li', 'hd-empty', 'Roles show here once the job list loads.'));
    return;
  }
  list.replaceChildren(
    ...picks.map((job, i) => {
      const li = el('li', 'hd-role');
      const days = daysSince(job.postedAt);
      const ring = svgEl('svg', { viewBox: '0 0 38 38', class: 'hd-ring', 'aria-hidden': 'true' });
      // The ring empties over a role's first 30 days: a full ring is just posted.
      const fresh = days == null ? 0 : Math.max(0.04, 1 - Math.min(days, 30) / 30);
      ring.style.setProperty('--off', String(Math.round(100 - fresh * 100)));
      ring.style.setProperty('--rc', days != null && days <= 7 ? ROLE_COLOR : days != null && days <= 21 ? '#e7c76a' : '#e2725b');
      ring.style.setProperty('--rd', `${0.3 + i * 0.12}s`);
      ring.append(svgEl('circle', { cx: 19, cy: 19, r: 15.9, class: 'hd-ring-bg' }), svgEl('circle', { cx: 19, cy: 19, r: 15.9, pathLength: 100, class: 'hd-ring-fg' }));
      const label = svgEl('text', { x: 19, y: 19 });
      label.textContent = days == null ? '' : days === 0 ? 'new' : `${days}d`;
      ring.append(label);
      const open = el('button', 'hd-role-open');
      open.type = 'button';
      open.append(el('b', '', job.role), el('span', '', [job.firm, job.city, days != null ? `posted ${days === 0 ? 'today' : `${days}d ago`}` : ''].filter(Boolean).join(' · ')));
      open.addEventListener('click', () => hooks.openJob(job));
      const on = hooks.isSaved(job.id);
      const star = el('button', `hd-save${on ? ' on' : ''}`);
      star.type = 'button';
      star.setAttribute('aria-pressed', String(on));
      star.setAttribute('aria-label', `${on ? 'Remove' : 'Save'} ${job.role} at ${job.firm}${on ? ' from saved' : ''}`);
      star.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
      star.addEventListener('click', () => {
        hooks.toggleSave(job);
        drawRoles();
      });
      li.append(ring, open, star);
      return li;
    })
  );
}

// ---- The tracker in one bar, when the member uses it.
function drawTrack() {
  const rows = trackerOn() ? trackedRows() : [];
  $('home-track').hidden = !rows.length;
  if (!rows.length) return;
  const groups = groupByStage(rows);
  const stages = Object.keys(TRACK_COLORS)
    .map((stage) => [stage, groups.get(stage)?.length ?? 0])
    .filter(([, n]) => n > 0);
  $('home-track-bar').replaceChildren(
    ...stages.map(([stage, n]) => {
      const i = el('i');
      i.style.flex = String(n);
      i.style.setProperty('--c', TRACK_COLORS[stage]);
      return i;
    })
  );
  $('home-track-key').replaceChildren(
    ...stages.map(([stage, n]) => {
      const li = el('li');
      li.style.setProperty('--c', TRACK_COLORS[stage]);
      li.append(el('i'), document.createTextNode(`${n} ${stage}`));
      return li;
    })
  );
}

// ---- Up next: the next three events, the metro's first.
function drawEvents() {
  const here = upcoming(metro);
  const next = [...here, ...upcoming().filter((e) => !here.includes(e))].slice(0, 3);
  const list = $('home-events-list');
  if (!changed('events', next.map((e) => e.id ?? e.url).join('|'))) return;
  if (!next.length) {
    list.replaceChildren(el('li', 'hd-empty', 'No upcoming events listed right now.'));
    return;
  }
  list.replaceChildren(
    ...next.map((event) => {
      const li = el('li');
      const a = el('a', 'hd-event');
      a.href = event.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const parts = dateParts(event.start, zoneOf(event));
      const date = el('span', 'hd-date');
      date.append(el('small', '', parts?.month ?? ''), el('b', '', parts?.day ?? ''));
      const text = el('span', 'hd-event-text');
      text.append(el('b', '', event.title), el('span', '', [parts?.weekday, event.organizer, event.city].filter(Boolean).join(' · ')));
      a.append(date, text);
      li.append(a);
      return li;
    })
  );
}

/** Rebuilds a list only when what it shows changed, so its entrance doesn't replay on every redraw. */
const drawn = new Map();
function changed(id, key) {
  if (drawn.get(id) === key) return false;
  drawn.set(id, key);
  return true;
}

function setCount(id, text) {
  const node = $(id);
  node.textContent = text;
  node.hidden = !text;
}

async function readJson(path) {
  try {
    const response = await fetch(path, { cache: 'no-cache' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function el(tag, cls = '', text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function svgEl(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}
