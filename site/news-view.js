import { panorama, illustration } from './copper/press.js';
// news-view.js — draws the news section. The rules live in news.js.
//
// Commercial real estate headlines by city, from news.json (Google News
// search RSS, refreshed with the site). Each headline links out to the
// publisher; the page shows only the headline, source and date.
//
// The fluid layer: on wide screens a rail holds the filters, a Texas map of
// stories per city and a 30-day histogram you can drag across to narrow the
// list. Resting the pointer on a headline previews it in the lead spot (a
// click keeps it there); the lead offers the publisher link, Save, related
// stories and the city's market pages. Headlines that arrived since the last
// visit carry a dot, ones already opened are dimmed, and j/k, Enter and s
// work from the keyboard. Saved and opened headlines live on this device.
import { filterHeadlines, newsDate, readNewsHash, topicCounts, writeNewsHash } from './news.js';
import { stateBox } from './labels.js';
import { DEAL_MARKETS, dealView, writeDealHash } from './deal-view.js';
import { glidePill } from './glide.js';
import { placeOf, texasMap } from './live.js';

const $ = (id) => document.getElementById(id);
const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const DAY_MS = 86_400_000;
const HIST_DAYS = 30;
const READ_KEY = 'terra-news-read';
const SAVED_KEY = 'terra-news-saved';
const VISIT_KEY = 'terra-news-visit';

let file = null;
let loading = null;
let state = null;
let bound = false;
/** A day range picked on the histogram: [from, to] as day numbers, or null. Not in the link: it's a glance, not a place. */
let window_ = null;
let savedOnly = false;
/** The headline kept in the lead spot (a click or j/k), by URL; null means the newest. */
let kept = null;
/** Headlines on screen, in order, for j/k. */
let shownList = [];

const readSet = (key) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]'));
  } catch {
    return new Set();
  }
};
const writeSet = (key, set) => {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-400)));
  } catch {
    // Private windows can refuse storage; it holds for this visit.
  }
};
let opened = readSet(READ_KEY);
let saved = readSet(SAVED_KEY);
/** Headlines newer than the visit before this one get a dot. */
const lastVisit = (() => {
  try {
    return Number(localStorage.getItem(VISIT_KEY)) || 0;
  } catch {
    return 0;
  }
})();
const markVisit = () => {
  try {
    if (file) localStorage.setItem(VISIT_KEY, String(Date.now()));
  } catch {
    // Nothing to keep without storage.
  }
};

export function startNews() {
  if (bound) return;
  bound = true;
  window.addEventListener('hashchange', show);
  $('n-city').addEventListener('change', (e) => update({ city: e.target.value }));
  const dealCity = $('n-deal-city');
  dealCity.append(new Option('All markets', ''), ...DEAL_MARKETS.map((m) => new Option(m, m)));
  dealCity.addEventListener('change', () => {
    history.replaceState(null, '', `${location.pathname}${location.search}${writeDealHash(dealCity.value)}`);
    show();
  });
  $('n-window').addEventListener('click', () => {
    window_ = null;
    render();
  });
  $('n-saved').addEventListener('click', () => {
    savedOnly = !savedOnly;
    render();
  });
  document.addEventListener('visibilitychange', () => document.hidden && markVisit());
  addEventListener('pagehide', markVisit);
  bindList();
  bindKeys();
  show();
}

async function load() {
  const response = await fetch('news.json', { cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`news.json returned ${response.status}`);
  return response.json();
}

function update(change) {
  state = { ...state, ...change };
  kept = null;
  history.replaceState(null, '', `${location.pathname}${location.search}${writeNewsHash(state)}`);
  render();
}

async function show() {
  const open = readNewsHash(location.hash, null).open;
  $('news-view').hidden = !open;
  if (!open) return;
  const deal = readNewsHash(location.hash, null).view === 'deal';
  drawViews(deal);
  if (deal) {
    showDeal();
    return;
  }
  if (!file) {
    message('Loading headlines…', 'loading');
    loading ??= load();
    try {
      const data = await loading;
      if (!data?.cities?.some((c) => c.headlines?.length)) {
        loading = null;
        message('Headlines are being gathered. Check back in a few minutes.');
        return;
      }
      file = data;
    } catch (error) {
      loading = null;
      message(`Couldn't load headlines. ${error instanceof Error ? error.message : ''}`.trim(), true);
      return;
    }
  }
  state = readNewsHash(location.hash, file);
  const city = $('n-city');
  city.replaceChildren(new Option('All cities', ''), ...file.cities.map((c) => new Option(c.city, c.city)));
  render();
}

/** Headlines and Deal of the week: two sections of News, each with its own controls. */
function drawViews(deal) {
  $('n-tab-headlines').href = writeNewsHash({ city: state?.city ?? '' });
  $('n-tab-deal').href = writeDealHash(DEAL_MARKETS.includes(state?.city) ? state.city : '');
  if (deal) $('n-tab-deal').setAttribute('aria-current', 'page');
  else $('n-tab-deal').removeAttribute('aria-current');
  if (deal) $('n-tab-headlines').removeAttribute('aria-current');
  else $('n-tab-headlines').setAttribute('aria-current', 'page');
  for (const id of ['n-headline-filters', 'n-topics-group', 'n-summary', 'n-list', 'n-sources']) $(id).hidden = deal;
  for (const id of ['n-deal-filters', 'n-deal-blurb', 'n-deal', 'n-deal-sources']) $(id).hidden = !deal;
  if (deal) $('n-map').hidden = $('n-hist').hidden = true;
  glidePill($('n-tab-headlines').parentElement, '[aria-current="page"]', 'news-sections');
}

let dealRenders = 0;
function showDeal() {
  const raw = readNewsHash(location.hash, null).dealCity;
  const city = DEAL_MARKETS.includes(raw) ? raw : '';
  $('n-deal-city').value = city;
  panorama('news',city);
  const body = $('n-deal');
  body.replaceChildren(stateBox('Loading…', 'loading'));
  $('n-deal-sources').replaceChildren();
  const gen = ++dealRenders;
  const live = () => gen === dealRenders && readNewsHash(location.hash, null).view === 'deal';
  dealView(body, $('n-deal-sources'), city, live).catch(
    (error) => live() && body.replaceChildren(stateBox(`Couldn't load the deal of the week. ${error instanceof Error ? error.message : ''}`.trim(), 'error', { retry: true }))
  );
}

const dayOf = (iso) => {
  const t = Date.parse(iso ?? '');
  return Number.isNaN(t) ? null : Math.floor(t / DAY_MS);
};
const SHORT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayText = (day) => SHORT.format(new Date(day * DAY_MS));

function render() {
  panorama('news',state.city);
  $('n-city').value = state.city;

  const counts = topicCounts(file, state.city);
  const all = filterHeadlines(file, { city: state.city });
  const most = Math.max(1, ...counts.values());
  const chips = $('n-topics');
  chips.replaceChildren(chip('All', '', all.length, 1), ...file.topics.map((topic) => chip(topic, topic, counts.get(topic) ?? 0, (counts.get(topic) ?? 0) / most)));
  glidePill(chips, '[aria-pressed="true"]', 'news-topics');

  const matching = filterHeadlines(file, state);
  drawMap();
  drawHist(matching);
  let headlines = matching;
  if (window_) headlines = headlines.filter((h) => {
    const d = dayOf(h.publishedAt);
    return d != null && d >= window_[0] && d <= window_[1];
  });
  if (savedOnly) headlines = headlines.filter((h) => saved.has(h.url));
  $('n-saved').setAttribute('aria-pressed', String(savedOnly));
  $('n-saved-count').textContent = String(saved.size);
  $('n-window').hidden = !window_;
  if (window_) $('n-window').textContent = `${dayText(window_[0])}${window_[1] > window_[0] ? `–${dayText(window_[1])}` : ''} · Show all days`;
  $('n-count').textContent = `${headlines.length} ${headlines.length === 1 ? 'headline' : 'headlines'}${
    state.city ? ` in ${state.city}` : ' across Texas'
  }${state.topic ? ` · ${state.topic}` : ''}`;

  const list = $('n-list');
  shownList = headlines;
  if (!headlines.length) {
    message(
      savedOnly && !saved.size
        ? 'Nothing saved yet. Save a headline from the lead story to keep it here.'
        : state.topic
          ? `No ${state.topic.toLowerCase()} headlines${state.city ? ` for ${state.city}` : ''} ${window_ ? 'on those days' : 'this month'}.`
          : `No headlines ${window_ ? 'on those days' : 'this month'}.`
    );
    return;
  }
  if (kept && !headlines.some((h) => h.url === kept)) kept = null;
  const now = new Date();
  const was = snap(list);
  // The newest headline leads (or the one kept there); the rest stack in their own column beside it (one top-aligned column each).
  const [first, ...rest] = headlines.map((h, i) => item(h, i, now));
  first.classList.add('news-lead');
  const more = el('div', 'news-more');
  more.append(...rest);
  list.replaceChildren(first, ...(rest.length ? [more] : []));
  if (kept && kept !== headlines[0].url) fillLead(headlines.find((h) => h.url === kept), false);
  else addLeadExtras(first, headlines[0]);
  markCurrent();
  glideFrom(list, was);

  const updated = new Date(file.generatedAt);
  $('n-sources').replaceChildren(
    el(
      'p',
      '',
      `Headlines from ${file.source ?? 'Google News'} searches for each city, ${
        Number.isNaN(updated.getTime()) ? '' : `updated ${updated.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      }. Each one opens on the publisher's site; Terra doesn't copy articles.`
    )
  );
}

function chip(label, topic, count, share) {
  const button = el('button', `chip${count ? '' : ' empty'}`, label);
  button.type = 'button';
  button.setAttribute('aria-pressed', String(state.topic === topic));
  button.style.setProperty('--share', String(share));
  if (topic) button.dataset.topic = topic;
  button.append(el('span', 'chip-count', String(count)));
  button.addEventListener('click', () => update({ topic }));
  return button;
}

function item(headline, index, now) {
  const card = el('article', 'card news-item');
  card.style.setProperty('--i', String(Math.min(index, 20)));
  card.dataset.url = headline.url;
  if (opened.has(headline.url)) card.classList.add('read');
  card.append(...itemParts(headline, now));
  return card;
}

/** The source line, headline and tags of one story: the same pieces whether it sits in the list or the lead spot. */
function itemParts(headline, now) {
  const meta = el('p', 'news-meta');
  const fresh = lastVisit && Date.parse(headline.publishedAt ?? '') > lastVisit && !opened.has(headline.url);
  if (fresh) {
    const dot = el('span', 'news-dot');
    dot.title = 'New since your last visit';
    meta.append(dot);
  }
  meta.append(el('span', 'news-source', headline.source || 'News'));
  const when = newsDate(headline.publishedAt, now);
  if (when) {
    const time = el('time', '', when);
    time.dateTime = headline.publishedAt;
    meta.append(time);
  }
  const title = el('h3', 'news-title');
  const link = el('a', '', headline.title);
  link.href = headline.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  title.append(link);
  const tags = el('ul', 'chips');
  if (!state.city) for (const city of headline.cities) tags.append(el('li', 'kind', city));
  for (const topic of headline.topics ?? []) tags.append(el('li', '', topic));
  return tags.childElementCount ? [meta, title, tags] : [meta, title];
}

/** Put a headline in the lead spot: its own parts, then the lead's actions and related stories. */
function fillLead(headline, preview) {
  const lead = $('n-list').querySelector('.news-lead');
  if (!lead || !headline) return;
  if (lead.dataset.url === headline.url) return;
  lead.dataset.url = headline.url;
  lead.classList.toggle('read', opened.has(headline.url));
  lead.classList.toggle('previewing', preview);
  lead.replaceChildren(...itemParts(headline, new Date()));
  addLeadExtras(lead, headline);
  if (!still()) lead.animate([{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}

/** Under the lead: read at the publisher, save, the city's market pages and up to three related stories. */
function addLeadExtras(lead, headline) {
  illustration(lead, headline);
  const box = el('div', 'news-extra');
  const actions = el('div', 'news-actions');
  const read = el('a', 'news-read', `Read at ${headline.source || 'the publisher'} ↗`);
  read.href = headline.url;
  read.target = '_blank';
  read.rel = 'noopener noreferrer';
  const save = el('button', 'news-save');
  save.type = 'button';
  const paint = () => {
    const on = saved.has(headline.url);
    save.setAttribute('aria-pressed', String(on));
    save.textContent = on ? 'Saved' : 'Save';
  };
  paint();
  save.addEventListener('click', () => {
    toggleSave(headline.url);
    paint();
  });
  actions.append(read, save);
  box.append(actions);

  const city = headline.cities.length === 1 ? headline.cities[0] : state.city;
  if (city) {
    const links = el('p', 'news-cross');
    const data = el('a', '', `${city} market data`);
    data.href = `#markets&city=${encodeURIComponent(city)}`;
    const map = el('a', '', `${city} on the Development map`);
    map.href = `#markets&tool=map&city=${encodeURIComponent(city)}`;
    links.append(data, map);
    box.append(links);
  }

  const topics = new Set(headline.topics ?? []);
  const related = filterHeadlines(file, { city })
    .filter((h) => h.url !== headline.url && (h.topics ?? []).some((t) => topics.has(t)))
    .slice(0, 3);
  if (related.length) {
    const wrap = el('div', 'news-related');
    wrap.append(el('h4', '', 'Related'));
    const ul = el('ul');
    for (const h of related) {
      const li = el('li');
      const a = el('a', '', h.title);
      a.href = h.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a, el('span', '', ` · ${h.source || 'News'}`));
      ul.append(li);
    }
    wrap.append(ul);
    box.append(wrap);
  }
  lead.append(box);
}

function toggleSave(url) {
  saved = new Set(saved);
  if (saved.has(url)) saved.delete(url);
  else saved.add(url);
  writeSet(SAVED_KEY, saved);
  $('n-saved-count').textContent = String(saved.size);
  if (savedOnly) render();
}

/** The story in the lead spot, outlined in the list so j/k can be followed. */
function markCurrent() {
  const url = $('n-list').querySelector('.news-lead')?.dataset.url;
  for (const card of $('n-list').querySelectorAll('.news-more .news-item')) card.classList.toggle('current', card.dataset.url === url && url !== shownList[0]?.url);
}

/** Pointer rests on a headline: it previews in the lead spot; a click on the card (not its link) keeps it there. */
function bindList() {
  const list = $('n-list');
  let timer = 0;
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const wide = matchMedia('(min-width: 960px)');
  list.addEventListener('pointerover', (event) => {
    if (!hover.matches || !wide.matches) return;
    const card = event.target instanceof Element ? event.target.closest('.news-more .news-item') : null;
    if (!card) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const h = shownList.find((x) => x.url === card.dataset.url);
      if (h) fillLead(h, true);
      markCurrent();
    }, 260);
  });
  list.addEventListener('pointerleave', () => {
    clearTimeout(timer);
    if (!wide.matches) return;
    const back = shownList.find((x) => x.url === (kept ?? shownList[0]?.url));
    if (back) fillLead(back, false);
    $('n-list').querySelector('.news-lead')?.classList.remove('previewing');
    markCurrent();
  });
  list.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest('a[href]');
    if (link && /^https?:/.test(link.getAttribute('href') ?? '')) {
      const card = link.closest('.news-item');
      const url = card?.querySelector('.news-title a') === link || link.classList.contains('news-read') ? card?.dataset.url : link.href;
      if (url) {
        opened = new Set(opened).add(url);
        writeSet(READ_KEY, opened);
        card?.classList.add('read');
        card?.querySelector('.news-dot')?.remove();
      }
      return;
    }
    if (!wide.matches || target?.closest('a, button')) return;
    const card = target?.closest('.news-more .news-item');
    if (!card) return;
    clearTimeout(timer);
    kept = card.dataset.url;
    fillLead(shownList.find((x) => x.url === kept), false);
    $('n-list').querySelector('.news-lead')?.classList.remove('previewing');
    markCurrent();
  });
}

/** j and k step the lead spot through the list, Enter opens it, s saves it. */
function bindKeys() {
  document.addEventListener('keydown', (event) => {
    if ($('news-view').hidden || $('n-list').hidden || event.metaKey || event.ctrlKey || event.altKey) return;
    const t = event.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!shownList.length) return;
    const at = Math.max(0, shownList.findIndex((h) => h.url === (kept ?? shownList[0].url)));
    if (event.key === 'j' || event.key === 'k') {
      event.preventDefault();
      const next = shownList[Math.max(0, Math.min(shownList.length - 1, at + (event.key === 'j' ? 1 : -1)))];
      kept = next.url;
      fillLead(next, false);
      markCurrent();
      $('n-list').querySelector('.news-item.current')?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' });
    } else if (event.key === 'Enter' && !(t instanceof HTMLElement && t.closest('a, button'))) {
      const h = shownList[at];
      window.open(h.url, '_blank', 'noopener');
      opened = new Set(opened).add(h.url);
      writeSet(READ_KEY, opened);
    } else if (event.key === 's') {
      toggleSave(shownList[at].url);
      const lead = $('n-list').querySelector('.news-lead .news-save');
      if (lead) {
        const on = saved.has(shownList[at].url);
        lead.setAttribute('aria-pressed', String(on));
        lead.textContent = on ? 'Saved' : 'Save';
      }
    }
  });
}

/** Where each story sat before a redraw, so the ones still listed glide to their new place. */
function snap(list) {
  const at = new Map();
  if (still()) return at;
  for (const card of list.querySelectorAll('.news-item[data-url]')) {
    const r = card.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue;
    at.set(card.dataset.url, r.top);
  }
  return at;
}

function glideFrom(list, was) {
  if (!was.size) return;
  for (const card of list.querySelectorAll('.news-more .news-item[data-url]')) {
    const from = was.get(card.dataset.url);
    if (from == null) continue;
    card.dataset.kept = '1';
    const d = from - card.getBoundingClientRect().top;
    if (Math.abs(d) > 1) card.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.04)' });
  }
}

/** Stories per city under the current topic; a dot filters to its city, the ring glides between picks. */
let mapCity = null;
function drawMap() {
  const box = $('n-map');
  const places = [];
  let most = 1;
  const counts = file.cities.map((c) => ({ city: c.city, n: filterHeadlines(file, { city: c.city, topic: state.topic }).length }));
  for (const c of counts) most = Math.max(most, c.n);
  // Up to four labels, busiest first, skipping a city right next to one already labeled (Fort Worth beside Dallas).
  const top = [];
  for (const c of [...counts].sort((a, b) => b.n - a.n)) {
    const at = placeOf(c.city)?.at;
    if (!at || !c.n || top.length >= 4) continue;
    if (top.some((t) => Math.abs(placeOf(t).at[0] - at[0]) < 1.4 && Math.abs(placeOf(t).at[1] - at[1]) < 0.8)) continue;
    top.push(c.city);
  }
  for (const { city, n } of counts) {
    const place = placeOf(city);
    if (!place) continue;
    const labeled = top.includes(city) || city === state.city;
    places.push({
      name: city,
      at: place.at,
      r: n ? 2.5 + Math.sqrt(n / most) * 8 : 2,
      label: labeled ? city : '',
      count: labeled ? n : null,
      side: place.at[0] < -98.2 ? -1 : 1,
      tone: n ? '' : 'blank',
      onPick: () => update({ city: state.city === city ? '' : city })
    });
  }
  places.sort((a, b) => b.r - a.r);
  const svg = texasMap(places, { label: `Headlines by city: ${counts.map((c) => `${c.city} ${c.n}`).join(', ')}`, picked: state.city || null, from: mapCity, animate: !box.firstChild });
  mapCity = state.city || null;
  box.replaceChildren(svg);
  box.hidden = false;
}

/**
 * Stories per day for the last 30 days. Drag across days to show only those
 * (a click on one day picks that day); a click outside the picked days or on
 * "Show all days" clears it.
 */
function drawHist(headlines) {
  const box = $('n-hist');
  const today = Math.floor(Date.now() / DAY_MS);
  const first = today - HIST_DAYS + 1;
  const per = new Array(HIST_DAYS).fill(0);
  for (const h of headlines) {
    const d = dayOf(h.publishedAt);
    if (d != null && d >= first && d <= today) per[d - first]++;
  }
  const most = Math.max(1, ...per);
  const bars = el('div', 'hist-bars');
  bars.setAttribute('role', 'group');
  bars.setAttribute('aria-label', 'Headlines per day, last 30 days');
  per.forEach((n, i) => {
    const b = el('button', 'hist-bar');
    b.type = 'button';
    b.dataset.day = String(first + i);
    b.style.setProperty('--h', String(n / most));
    b.title = `${dayText(first + i)}: ${n} ${n === 1 ? 'headline' : 'headlines'}`;
    b.setAttribute('aria-label', b.title);
    if (window_ && first + i >= window_[0] && first + i <= window_[1]) b.classList.add('in');
    bars.append(b);
  });
  const head = el('div', 'hist-head');
  head.append(el('span', 'eyebrow', 'Last 30 days'), el('span', 'hist-hint', window_ ? 'Click outside the days to clear' : 'Drag across days to narrow'));
  const axis = el('div', 'hist-axis');
  axis.append(el('span', '', dayText(first)), el('span', '', 'Today'));
  box.replaceChildren(head, bars, axis);
  box.hidden = false;

  let from = null;
  const dayAt = (event) => {
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.hist-bar');
    return hit && bars.contains(hit) ? Number(hit.dataset.day) : null;
  };
  const paint = (a, b) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    for (const bar of bars.children) bar.classList.toggle('in', Number(bar.dataset.day) >= lo && Number(bar.dataset.day) <= hi);
  };
  bars.addEventListener('pointerdown', (event) => {
    const d = dayAt(event);
    if (d == null) return;
    event.preventDefault();
    from = d;
    paint(d, d);
    try {
      bars.setPointerCapture(event.pointerId);
    } catch {
      // Carries on without capture.
    }
  });
  bars.addEventListener('pointermove', (event) => {
    if (from == null) return;
    const d = dayAt(event);
    if (d != null) paint(from, d);
  });
  bars.addEventListener('pointerup', (event) => {
    if (from == null) return;
    const d = dayAt(event) ?? from;
    const lo = Math.min(from, d);
    const hi = Math.max(from, d);
    from = null;
    window_ = window_ && lo === hi && window_[0] === lo && window_[1] === hi ? null : [lo, hi];
    render();
  });
  // Keyboard: a day's button picks that day; again clears it.
  bars.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const d = Number(event.target?.dataset?.day);
    if (!d) return;
    event.preventDefault();
    window_ = window_ && window_[0] === d && window_[1] === d ? null : [d, d];
    render();
    $('n-hist').querySelector(`[data-day="${d}"]`)?.focus();
  });
  box.onclick = (event) => {
    if (window_ && event.target === box) {
      window_ = null;
      render();
    }
  };
}

function message(text, kind = 'empty') {
  $('n-list').replaceChildren(stateBox(text, kind, { retry: kind === true }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
