import { panorama, illustration } from './copper/press.js';
// events-view.js — draws the events section. The rules live in events.js.
//
// Real estate networking and industry events by city, from events.json
// (chapter calendars, refreshed with the site). Each event links out to the
// organizer's page.
import { stateBox } from './labels.js';
import {
  canExport,
  dateParts,
  occurrenceStart,
  eventBadges,
  eventCounts,
  eventIcs,
  eventWhen,
  marketNote,
  ONLINE,
  zoneOf,
  filterEvents,
  googleCalendarUrl,
  groupByMonth,
  monthGrid,
  readEventsHash,
  writeEventsHash
} from './events.js';
import { glidePill } from './glide.js';
import { countText, placeOf, texasMap } from './live.js';
import { pagePulse } from './page-topo.js';

const $ = (id) => document.getElementById(id);

let file = null;
let loading = null;
let state = null;
let bound = false;
/** The month the mini calendar shows, 'YYYY-MM'; reset when the city changes. */
let calMonth = '';
/** Days picked on the strip or the calendar, ['YYYY-MM-DD', 'YYYY-MM-DD']; null shows every date. Not in the hash. */
let days = null;
/** Only the events marked "I'm going". */
let goingOnly = false;
const GOING_KEY = 'terra-events-going';
const going = new Set(readGoing());
let ticker = 0;
let mapCity = null;

const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function readGoing() {
  try {
    const list = JSON.parse(localStorage.getItem(GOING_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeGoing() {
  try {
    localStorage.setItem(GOING_KEY, JSON.stringify([...going]));
  } catch {
    // Private mode: the marks last for this visit only.
  }
}

export function startEvents() {
  if (bound) return;
  bound = true;
  window.addEventListener('hashchange', show);
  $('e-going').addEventListener('click', () => {
    goingOnly = !goingOnly;
    render();
  });
  $('e-days').addEventListener('click', () => {
    days = null;
    render();
  });
  $('e-next').addEventListener('click', goNext);
  document.addEventListener('visibilitychange', tick);
  show();
}

async function load() {
  const response = await fetch('events.json', { cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`events.json returned ${response.status}`);
  return response.json();
}

function update(change) {
  if ('city' in change) {
    calMonth = '';
    days = null;
  }
  state = { ...state, ...change };
  history.replaceState(null, '', `${location.pathname}${location.search}${writeEventsHash(state)}`);
  render();
}

async function show() {
  const open = readEventsHash(location.hash, null).open;
  $('events-view').hidden = !open;
  if (!open) {
    tick();
    return;
  }
  if (!file) {
    message('Loading events…', 'loading');
    loading ??= load();
    try {
      const data = await loading;
      if (!data?.cities?.length) {
        loading = null;
        message('Events are being gathered. Check back in a few minutes.');
        return;
      }
      file = data;
    } catch (error) {
      loading = null;
      message(`Couldn't load events. ${error instanceof Error ? error.message : ''}`.trim(), true);
      return;
    }
  }
  state = readEventsHash(location.hash, file);
  render();
}

function render() {
  panorama('events',state.city);
  const now = new Date();
  const counts = eventCounts(file, now);
  $('e-cities').replaceChildren(
    chip('All', '', filterEvents(file, {}, now).length),
    ...file.cities.map((c) => chip(c.city, c.city, counts.get(c.city) ?? 0)),
    chip(ONLINE, ONLINE, counts.get(ONLINE) ?? 0)
  );
  glidePill($('e-cities'), '[aria-pressed="true"]', 'event-cities');

  // The city's events feed the calendar, strip and map; the picked days and "Going" narrow only the list.
  const cityEvents = filterEvents(file, state, now);
  let events = cityEvents;
  if (days) events = events.filter((e) => onDays(e, days));
  if (goingOnly) events = events.filter((e) => going.has(e.id));
  $('e-count').textContent = `${events.length} upcoming ${events.length === 1 ? 'event' : 'events'}${state.city === ONLINE ? ' online' : state.city ? ` in ${state.city}` : ' across Texas'}`;

  drawCalendar(cityEvents);
  drawStrip(cityEvents);
  drawMap(now);
  drawWeek(cityEvents);
  drawGoing();
  $('e-days').hidden = !days;
  if (days) $('e-days').textContent = `${dayLabel(days[0])}${days[1] > days[0] ? `–${dayLabel(days[1])}` : ''} · Show all dates`;
  const list = $('e-list');
  const was = snap(list);
  if (!events.length) {
    // A market whose calendars were all unreadable says so, instead of reading as a quiet month.
    const note = state.city && state.city !== ONLINE ? marketNote(file, state.city) : null;
    message(
      goingOnly && !going.size
        ? 'Nothing marked yet. Press "I\'m going" on an event to keep it here.'
        : goingOnly || days
          ? `No events ${goingOnly ? "you're going to " : ''}${days ? 'on those dates' : 'here'}.`
          : note
            ? note.empty
            : state.city === ONLINE
              ? 'No virtual events listed right now.'
              : 'No events listed yet.'
    );
  } else {
    let i = 0;
    list.replaceChildren(
      ...groupByMonth(events, now).map((group) => {
        const section = el('section', 'events-month');
        section.append(el('h3', 'eyebrow events-month-title', group.month), ...group.events.map((e) => item(e, i++)));
        return section;
      })
    );
    glideFrom(list, was);
  }
  tick();

  const updated = new Date(file.generatedAt);
  const names = (file.sources ?? []).filter((s) => s.url).map((s) => s.organizer).join(', ');
  $('e-sources').replaceChildren(
    el(
      'p',
      '',
      `Events from ${names || 'chapter'} calendars${
        Number.isNaN(updated.getTime()) ? '' : `, updated ${updated.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      }. Each one opens on the organizer's site to register. Times are the venue's local time.`
    ),
    reportDetails()
  );
}

/** "Collection report": per market, calendars read, failures and the last good read. */
function reportDetails() {
  const rows = file.report ?? [];
  const box = el('details', 'events-report');
  if (!rows.length) return box;
  box.append(el('summary', '', 'Collection report'));
  const list = el('ul', 'events-report-list');
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');
  for (const r of rows) {
    const verdict = r.state === 'no-sources' ? 'no readable calendar yet' : r.state === 'unreadable' ? 'calendars could not be read' : r.state === 'none-found' ? 'no upcoming events found' : `${r.upcoming} upcoming`;
    const li = el('li', `report-${r.state}`);
    li.append(el('b', '', r.city), el('span', '', ` · ${verdict} · ${r.sourcesOk}/${r.sourcesChecked} calendars read${r.raw != null ? ` · ${r.raw} listings collected, ${r.displayed ?? r.upcoming} shown` : ''}${r.duplicatesRemoved ? ` · ${r.duplicatesRemoved} duplicates merged` : ''} · last verified ${fmt(r.lastVerifiedAt)}`));
    list.append(li);
  }
  box.append(list);
  return box;
}

function chip(label, city, count) {
  const button = el('button', `chip${count ? '' : ' empty'}`, label);
  button.type = 'button';
  button.setAttribute('aria-pressed', String(state.city === city));
  button.append(el('span', 'chip-count', String(count)));
  button.addEventListener('click', (event) => {
    if (event.clientX || event.clientY) pagePulse(event.clientX, event.clientY, 0.8);
    update({ city });
  });
  return button;
}

function item(event, index) {
  const card = el('article', 'card event-card');
  card.style.setProperty('--i', String(Math.min(index, 20)));
  if (event.id) card.dataset.id = event.id;
  if (going.has(event.id)) card.classList.add('is-going');
  // A course's date block shows its next session.
  const shown = occurrenceStart(event);
  const parts = dateParts(shown, zoneOf(event));
  if (parts) card.dataset.day = parts.ymd;

  const block = el('time', 'date-block');
  block.dateTime = shown;
  if (parts) block.append(el('small', '', parts.month), el('b', '', parts.day), el('span', '', parts.weekday));

  const body = el('div', 'event-body');
  const title = el('h3', 'event-title');
  if (event.url) {
    const link = el('a', '', event.title);
    link.href = event.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    title.append(link);
  } else {
    title.textContent = event.title;
  }
  if (event.status === 'cancelled') card.classList.add('is-cancelled');
  // The time (the date is in the block), then where.
  const when = eventWhen(event);
  const place = event.format === 'virtual' ? 'Online' : event.venue || 'Venue not listed';
  const where = [place, state.city && state.city !== ONLINE ? '' : event.format === 'virtual' ? '' : event.city].filter(Boolean).join(', ');
  body.append(title, el('p', 'event-where', [when, where].filter(Boolean).join(' · ')));
  if (event.address && event.format !== 'virtual') body.append(el('p', 'event-address', event.address));
  const tags = el('div', 'event-tags');
  const org = el('span', 'chip org', event.organizer);
  org.prepend(el('i'));
  tags.append(org);
  for (const b of eventBadges(event)) {
    const tag = el('span', `chip badge-${b.kind}`, b.text);
    if (b.title) tag.title = b.title;
    tags.append(tag);
  }
  body.append(tags);
  // What a reader must know before going: deadline, a move, and how fresh the listing is.
  const notes = [];
  if (event.registrationDeadline) notes.push(`Register by ${new Date(event.registrationDeadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: zoneOf(event) })}`);
  if (event.rescheduledFrom) notes.push(`Moved from ${new Date(event.rescheduledFrom).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: zoneOf(event) })}`);
  if (event.spanUnverified) notes.push('Runs over several weeks; the page lists no session dates, so check it before planning');
  for (const c of event.conflicts ?? []) notes.push(`Check the page: ${c}`);
  if (event.stale && event.verifiedAt) notes.push(`Calendar unreachable; last verified ${new Date(event.verifiedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
  if (notes.length) body.append(el('p', 'event-notes', notes.join(' · ')));

  const actions = el('div', 'event-actions');
  const exportable = canExport(event);
  const add = el('button', 'secondary sm', event.sessions?.length ? 'Add all sessions' : 'Add to calendar');
  add.type = 'button';
  add.title = 'Download an .ics file for Apple Calendar, Outlook or Google';
  add.addEventListener('click', () => download(event));
  const google = el('a', 'link sm', event.sessions?.length ? 'Google Calendar (next session)' : 'Google Calendar');
  google.href = googleCalendarUrl(event);
  google.target = '_blank';
  google.rel = 'noopener noreferrer';
  if (event.registrationUrl && event.status !== 'cancelled' && (!event.enrollment || event.enrollment === 'open')) {
    const reg = el('a', 'link sm', 'Register');
    reg.href = event.registrationUrl;
    reg.target = '_blank';
    reg.rel = 'noopener noreferrer';
    actions.append(reg);
  }
  if (exportable) actions.append(add, google);
  if (event.id && event.status !== 'cancelled') actions.prepend(goButton(event));
  // The card's day lights up on the calendar while the pointer is on it.
  card.addEventListener('pointerenter', () => lightDay(parts?.ymd ?? null));
  card.addEventListener('pointerleave', () => lightDay(null));

  card.append(block, body, actions);
  return card;
}

function download(event) {
  const blob = new Blob([eventIcs(event)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = `${String(event.title || 'event').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'event'}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The mini month calendar beside the list: days with an event are marked and jump to it. */
function drawCalendar(events) {
  const side = $('e-side');
  const day = (e) => dateParts(occurrenceStart(e), zoneOf(e))?.ymd;
  const months = [...new Set(events.map((e) => day(e)?.slice(0, 7)).filter(Boolean))];
  side.hidden = !months.length;
  if (!months.length) return;
  if (!months.includes(calMonth)) calMonth = months[0];
  const at = months.indexOf(calMonth);
  const inMonth = events.filter((e) => day(e)?.startsWith(calMonth));
  const today = dateParts(new Date().toISOString())?.ymd;

  const head = el('div', 'cal-head');
  const name = new Date(`${calMonth}-01T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const prev = navButton('‹', 'Previous month with events', at > 0 ? months[at - 1] : null);
  const next = navButton('›', 'Next month with events', at < months.length - 1 ? months[at + 1] : null);
  const title = el('b', '', name);
  title.setAttribute('aria-live', 'polite');
  head.append(prev, title, next);

  const grid = el('div', 'cal-grid');
  for (const d of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) grid.append(el('span', 'dow', d));
  for (const cell of monthGrid(calMonth, inMonth)) {
    if (!cell) {
      grid.append(el('span', 'off'));
      continue;
    }
    const picked = days && cell.ymd >= days[0] && cell.ymd <= days[1];
    const cls = `${cell.has ? 'has' : ''}${cell.ymd === today ? ' is-today' : ''}${picked ? ' in' : ''}`.trim();
    if (cell.has) {
      const button = el('button', cls, String(cell.day));
      button.type = 'button';
      button.dataset.ymd = cell.ymd;
      const count = inMonth.filter((e) => day(e) === cell.ymd).length;
      button.setAttribute('aria-label', `${cell.ymd}: ${count} ${count === 1 ? 'event' : 'events'}`);
      button.setAttribute('aria-pressed', String(Boolean(picked)));
      const dots = el('span', 'cal-dots');
      dots.setAttribute('aria-hidden', 'true');
      for (let k = 0; k < Math.min(count, 3); k++) dots.append(el('i'));
      button.append(dots);
      button.addEventListener('pointerenter', () => dimTo(cell.ymd));
      button.addEventListener('pointerleave', () => dimTo(null));
      button.addEventListener('focus', () => dimTo(cell.ymd));
      button.addEventListener('blur', () => dimTo(null));
      // Keyboard: Enter or Space picks the day; again shows every date.
      button.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        pickDays(cell.ymd, cell.ymd);
        $('e-cal').querySelector(`[data-ymd="${cell.ymd}"]`)?.focus();
      });
      grid.append(button);
    } else {
      const span = el('span', cls, String(cell.day));
      span.dataset.ymd = cell.ymd;
      grid.append(span);
    }
  }
  dragDays(grid);
  $('e-cal').replaceChildren(
    head,
    grid,
    el('p', 'cal-count', `${inMonth.length} ${inMonth.length === 1 ? 'event' : 'events'} this month${days ? '' : ' · drag across days to narrow'}`)
  );

  function navButton(text, label, month) {
    const button = el('button', 'icon-button cal-nav', text);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.disabled = !month;
    button.addEventListener('click', () => {
      const back = month < calMonth;
      calMonth = month;
      drawCalendar(events);
      const g = $('e-cal').querySelector('.cal-grid');
      if (g && !still()) g.animate([{ opacity: 0, transform: `translateX(${back ? -24 : 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
    return button;
  }
}

// ---------------------------------------------------------------- fluid parts

/** True when an event's shown day (a course's next session) falls in the picked days, or it runs across them. */
function onDays(event, [lo, hi]) {
  const tz = zoneOf(event);
  const a = dateParts(occurrenceStart(event), tz)?.ymd;
  if (!a) return false;
  const b = event.end && !event.sessions?.length ? (dateParts(event.end, tz)?.ymd ?? a) : a;
  return b >= lo && a <= hi;
}

function dayLabel(ymd) {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function pickDays(lo, hi) {
  days = days && days[0] === lo && days[1] === hi ? null : [lo, hi];
  render();
}

/** Drag across calendar days to pick a run of them; a click on a day picks that day (again clears it). */
function dragDays(grid) {
  let from = null;
  const at = (event) => document.elementFromPoint(event.clientX, event.clientY)?.closest?.('[data-ymd]')?.dataset.ymd ?? null;
  const paint = (a, b) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    for (const c of grid.querySelectorAll('[data-ymd]')) c.classList.toggle('in', c.dataset.ymd >= lo && c.dataset.ymd <= hi);
  };
  grid.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    const d = at(event);
    if (!d) return;
    event.preventDefault();
    from = d;
    paint(d, d);
    try {
      grid.setPointerCapture(event.pointerId);
    } catch {
      // Carries on without capture.
    }
  });
  grid.addEventListener('pointermove', (event) => {
    if (from == null) return;
    const d = at(event);
    if (d) paint(from, d);
  });
  const end = (event) => {
    if (from == null) return;
    const d = at(event) ?? from;
    const [lo, hi] = from <= d ? [from, d] : [d, from];
    from = null;
    if (event.clientX || event.clientY) pagePulse(event.clientX, event.clientY, 0.6);
    pickDays(lo, hi);
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', () => {
    from = null;
    render();
  });
}

/** While a calendar day is hovered, the list keeps that day's cards bright and dims the rest. */
function dimTo(ymd) {
  const list = $('e-list');
  list.classList.toggle('dimming', Boolean(ymd));
  for (const card of list.querySelectorAll('.event-card')) card.classList.toggle('lit', Boolean(ymd) && card.dataset.day === ymd);
}

/** While a card is hovered, its day is ringed on the calendar and its city on the map. */
function lightDay(ymd) {
  for (const c of $('e-cal').querySelectorAll('.hov')) c.classList.remove('hov');
  if (ymd) $('e-cal').querySelector(`[data-ymd="${ymd}"]`)?.classList.add('hov');
}

/** The next four weeks as a row of days with how many events start on each; a day filters the list to it. */
function drawStrip(events) {
  const box = $('e-strip');
  const per = new Map();
  for (const e of events) {
    const d = dateParts(occurrenceStart(e), zoneOf(e))?.ymd;
    if (d) per.set(d, (per.get(d) ?? 0) + 1);
  }
  const first = new Date();
  const out = [];
  for (let i = 0; i < 28; i++) {
    const d = new Date(first.getTime() + i * 86400000);
    const p = dateParts(d.toISOString());
    if (!p) continue;
    const n = per.get(p.ymd) ?? 0;
    const b = el('button', `strip-day${n ? '' : ' zero'}${days && days[0] === p.ymd && days[1] === p.ymd ? ' on' : ''}`);
    b.type = 'button';
    b.dataset.ymd = p.ymd;
    b.setAttribute('aria-pressed', String(Boolean(days && days[0] === p.ymd && days[1] === p.ymd)));
    b.setAttribute('aria-label', `${p.weekday} ${p.month} ${p.day}: ${n} ${n === 1 ? 'event' : 'events'}`);
    b.disabled = !n;
    b.append(el('span', 'sd-w', i === 0 ? 'Today' : p.weekday), el('b', 'sd-d', p.day), el('span', 'sd-n', n ? String(n) : '·'));
    b.addEventListener('click', (event) => {
      if (event.clientX || event.clientY) pagePulse(event.clientX, event.clientY, 0.6);
      pickDays(p.ymd, p.ymd);
    });
    if (n) {
      b.addEventListener('pointerenter', () => dimTo(p.ymd));
      b.addEventListener('pointerleave', () => dimTo(null));
    }
    out.push(b);
  }
  const keep = box.scrollLeft;
  box.replaceChildren(...out);
  box.scrollLeft = keep;
  box.hidden = !events.length;
}

/** Events per city on a Texas map (Online has no dot); a dot picks its city, the ring glides between picks. */
function drawMap(now) {
  const box = $('e-map');
  const counts = file.cities.map((c) => ({ city: c.city, n: filterEvents(file, { city: c.city }, now).length }));
  const most = Math.max(1, ...counts.map((c) => c.n));
  const labeled = [];
  for (const c of [...counts].sort((a, b) => b.n - a.n)) {
    const at = placeOf(c.city)?.at;
    if (!at || !c.n || labeled.length >= 4) continue;
    if (labeled.some((t) => Math.abs(placeOf(t).at[0] - at[0]) < 1.4 && Math.abs(placeOf(t).at[1] - at[1]) < 0.8)) continue;
    labeled.push(c.city);
  }
  const places = [];
  for (const { city, n } of counts) {
    const place = placeOf(city);
    if (!place) continue;
    const label = labeled.includes(city) || city === state.city;
    places.push({
      name: city,
      at: place.at,
      r: n ? 2.5 + Math.sqrt(n / most) * 8 : 2,
      label: label ? city : '',
      count: label ? n : null,
      side: place.at[0] < -98.2 ? -1 : 1,
      tone: n ? '' : 'blank',
      onPick: () => update({ city: state.city === city ? '' : city })
    });
  }
  if (!places.length) {
    box.hidden = true;
    return;
  }
  places.sort((a, b) => b.r - a.r);
  const head = el('h3', 'eyebrow e-side-title', 'Where');
  head.append(el('b', '', state.city || 'All of Texas'));
  const svg = texasMap(places, { label: `Events by city: ${counts.map((c) => `${c.city} ${c.n}`).join(', ')}`, picked: state.city || null, from: mapCity, animate: !box.firstChild });
  mapCity = state.city || null;
  box.replaceChildren(head, svg);
  box.hidden = false;
}

/** The next seven days, soonest first; one jumps to its card. */
function drawWeek(events) {
  const box = $('e-week');
  const today = dateParts(new Date().toISOString())?.ymd ?? '';
  const end = dateParts(new Date(Date.now() + 6 * 86400000).toISOString())?.ymd ?? '';
  const soon = events.filter((e) => {
    const d = dateParts(occurrenceStart(e), zoneOf(e))?.ymd;
    return d && d >= today && d <= end;
  });
  if (!soon.length) {
    box.hidden = true;
    return;
  }
  const head = el('h3', 'eyebrow e-side-title', 'This week');
  head.append(el('b', '', String(soon.length)));
  const ul = el('ul', 'e-week-list');
  for (const e of soon.slice(0, 6)) {
    const p = dateParts(occurrenceStart(e), zoneOf(e));
    const li = el('li');
    const b = el('button', 'e-week-item');
    b.type = 'button';
    b.append(el('span', 'ew-d', `${p.weekday} ${p.day}`), el('span', 'ew-t', e.title));
    b.addEventListener('click', () => jumpTo(e.id));
    b.addEventListener('pointerenter', () => lightDay(p.ymd));
    b.addEventListener('pointerleave', () => lightDay(null));
    li.append(b);
    ul.append(li);
  }
  box.replaceChildren(head, ul);
  box.hidden = false;
}

function jumpTo(id) {
  const card = [...$('e-list').querySelectorAll('.event-card[data-id]')].find((c) => c.dataset.id === id);
  if (!card) return false;
  card.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'center' });
  card.classList.add('flash');
  setTimeout(() => card.classList.remove('flash'), 1400);
  return true;
}

/** "I'm going": kept on this device only. A dot flies from the button to the Going counter. */
function goButton(event) {
  const on = going.has(event.id);
  const b = el('button', `secondary sm go-btn${on ? ' on' : ''}`, on ? 'Going ✓' : "I'm going");
  b.type = 'button';
  b.setAttribute('aria-pressed', String(on));
  b.addEventListener('click', (e) => {
    const now = !going.has(event.id);
    if (now) going.add(event.id);
    else going.delete(event.id);
    writeGoing();
    const from = b.getBoundingClientRect();
    if (e.clientX || e.clientY) pagePulse(e.clientX, e.clientY, now ? 1 : 0.5);
    if (now) fly(from);
    if (goingOnly && !now) render();
    else {
      b.classList.toggle('on', now);
      b.textContent = now ? 'Going ✓' : "I'm going";
      b.setAttribute('aria-pressed', String(now));
      b.closest('.event-card')?.classList.toggle('is-going', now);
      drawGoing(true);
    }
  });
  return b;
}

let shownGoing = going.size;
function drawGoing(bump = false) {
  const n = going.size;
  const out = $('e-going-n');
  if (bump && n !== shownGoing) countText(out, shownGoing, n, 360);
  else out.textContent = String(n);
  shownGoing = n;
  $('e-going').setAttribute('aria-pressed', String(goingOnly));
  $('e-going').title = goingOnly ? 'Show every event' : "Show only the events you're going to";
  if (bump && !still()) $('e-going').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}

function fly(from) {
  const to = $('e-going').getBoundingClientRect();
  if (still() || !to.width) return;
  const dot = el('span', 'go-ghost');
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  const x0 = from.left + 18, y0 = from.top + from.height / 2;
  const x1 = to.right - 18, y1 = to.top + to.height / 2;
  dot.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 80}px) scale(1.3)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.6)`, opacity: 0.2 }
    ],
    { duration: 760, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }
  ).onfinish = () => dot.remove();
}

/** The next timed event anywhere in Texas, with a live countdown; ticks once a second only while Events shows. */
function nextEvent() {
  const now = Date.now();
  return filterEvents(file, {}).find((e) => !e.dateOnly && !e.timeUnconfirmed && e.status !== 'cancelled' && new Date(occurrenceStart(e)).getTime() > now) ?? null;
}

function tick() {
  clearTimeout(ticker);
  const box = $('e-next');
  if (!file || $('events-view').hidden || document.hidden) return;
  const next = nextEvent();
  box.hidden = !next;
  if (!next) return;
  let left = Math.max(0, Math.floor((new Date(occurrenceStart(next)).getTime() - Date.now()) / 1000));
  const d = Math.floor(left / 86400);
  left -= d * 86400;
  const h = Math.floor(left / 3600);
  left -= h * 3600;
  const m = Math.floor(left / 60);
  const sec = left - m * 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (box.dataset.id !== next.id) {
    box.dataset.id = next.id;
    const text = el('span', 'nu-text');
    text.append(el('span', 'nu-l', `Next up · ${next.format === 'virtual' ? 'Online' : next.city}`), el('b', 'nu-t', next.title));
    box.replaceChildren(text, el('span', 'nu-cd'));
    box.setAttribute('aria-label', `Next up: ${next.title}. Show it in the list.`);
  }
  const cd = box.querySelector('.nu-cd');
  cd.replaceChildren();
  const unit = (n, u) => cd.append(String(n), el('i', '', u));
  if (d) unit(d, 'd');
  unit(d ? h : pad(h), 'h');
  unit(pad(m), 'm');
  if (!d) unit(pad(sec), 's');
  ticker = setTimeout(tick, d ? 30000 : 1000 - (Date.now() % 1000));
}

function goNext() {
  const next = nextEvent();
  if (!next) return;
  if (jumpTo(next.id)) return;
  days = null;
  goingOnly = false;
  if (state.city) update({ city: '' });
  else render();
  requestAnimationFrame(() => jumpTo(next.id));
}

function snap(list) {
  const at = new Map();
  if (still()) return at;
  for (const card of list.querySelectorAll('.event-card[data-id]')) {
    const r = card.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue;
    at.set(card.dataset.id, r.top);
  }
  return at;
}

function glideFrom(list, was) {
  if (!was.size) return;
  for (const card of list.querySelectorAll('.event-card[data-id]')) {
    const from = was.get(card.dataset.id);
    if (from == null) continue;
    card.dataset.kept = '1';
    const d = from - card.getBoundingClientRect().top;
    if (Math.abs(d) > 1) card.animate([{ transform: `translateY(${Math.max(-600, Math.min(600, d))}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.04)' });
  }
}

function message(text, kind = 'empty') {
  $('e-list').replaceChildren(stateBox(text, kind, { retry: kind === true }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
