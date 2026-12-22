// Signed-in Home owns a single Copper surface throughout loading and navigation.
import { filterEvents } from './events.js';
import { filterHeadlines } from './news.js';
import { pickMetro } from './home.js';
import { metroProjects, showSection } from './markets-view.js';

const $ = id => document.getElementById(id);
let account, loading, stopDashboard, cancelPending;
let homeCity = '', metro = '', revision = 0;

export function homeOpen(hash = location.hash) {
  return new URLSearchParams(hash.replace(/^#/, '')).has('home');
}

export function setHomeAccount(next) {
  account = next;
  $('tab-home').hidden = !next;
  if (!next) {
    loading = null;
    homeCity = metro = '';
  }
  showSection();
  draw();
}

export function setHomeProfile(profile) {
  homeCity = profile?.homeCity ?? '';
  if (!metro) draw();
}

export function startHome() {
  window.addEventListener('hashchange', draw);
  draw();
}

async function readJson(path) {
  try {
    const response = await fetch(path, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function feed(filter, file, city) {
  try {
    return file ? filter(file, { city }) : [];
  } catch {
    return [];
  }
}

function status(root, failed = false) {
  const panel = document.createElement('div');
  panel.className = 'homeStatus';
  panel.innerHTML = '<small>MARKET OVERVIEW</small><h1 role="status"></h1>' +
    (failed ? '<button>Try again</button>' : '') +
    '<a href="#markets&tool=map&view=copper">Open map</a><a href="#news">News</a>';
  panel.querySelector('h1').textContent = failed ? 'Market overview unavailable' : 'Loading your market...';
  if (failed) panel.querySelector('button').onclick = draw;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = './copper/home.css';
  root.replaceChildren(css, panel);
}

async function draw() {
  const id = ++revision;
  cancelPending?.();
  cancelPending = null;
  const host = $('copper-home');
  if (!homeOpen() || !account) {
    stopDashboard?.();
    stopDashboard = null;
    host.removeAttribute('aria-busy');
    host.shadowRoot?.replaceChildren();
    return;
  }
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const previous = root.querySelector('.homeDash');
  if (!previous) status(root);
  host.setAttribute('aria-busy', 'true');
  try {
    loading ??= Promise.all(['filed.json', 'news.json', 'events.json'].map(readJson));
    const [[filed, news, events], { dashboard }] = await Promise.all([loading, import('./copper/dashboard.js')]);
    if (id !== revision) return;
    const requested = new URLSearchParams(location.hash.slice(1)).get('city');
    const byCity = filed?.byCity ?? [];
    const hasGalveston = byCity.some(row => row.city === 'Galveston');
    const pickerRows = !hasGalveston && byCity.some(row => row.city === 'Houston')
      ? [...byCity, {city:'Galveston'}]
      : byCity;
    const city = pickMetro(requested || metro || homeCity, pickerRows);
    if (!city) throw new Error('Missing market totals');
    const projects = await metroProjects(city).catch(() => []);
    if (id !== revision || !homeOpen()) return;
    metro = city;
    const local = feed(filterEvents, events, city);
    const upcoming = [...local, ...feed(filterEvents, events, '').filter(e => !local.includes(e))];
    const cleanup = dashboard(host, city, { filed: {...filed, byCity:pickerRows} }, projects, feed(filterHeadlines, news, city), upcoming,
      next => { location.hash = 'home&city=' + encodeURIComponent(next); });
    const actions = document.createElement('div');
    actions.className = 'innerH homeActions';
    for (const [label, handler] of [['Profile', account.openProfile], ['Replay intro', account.openTour]]) {
      if (!handler) continue;
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = handler;
      actions.append(button);
    }
    const next = root.lastElementChild;
    next.append(actions);
    const art = next.querySelector('.artH');
    const observer = new MutationObserver(() => {
      if (art.classList.contains('is-built')) reveal();
    });
    const timer = setTimeout(reveal, 4000);
    function finish() {
      clearTimeout(timer);
      observer.disconnect();
      cancelPending = null;
    }
    function reveal() {
      if (id !== revision) return;
      finish();
      stopDashboard?.();
      previous?.remove();
      stopDashboard = cleanup;
      next.inert = false;
      next.removeAttribute('style');
      host.removeAttribute('aria-busy');
    }
    cancelPending = () => { finish(); cleanup?.(); next.remove(); };
    if (!previous || art.classList.contains('is-built')) reveal();
    else observer.observe(art, {attributes:true, attributeFilter:['class']});
    if (!projects.length || !events || !news) loading = null;
  } catch (error) {
    if (id !== revision) return;
    console.warn('Could not open Copper Home', error);
    loading = null;
    stopDashboard?.();
    stopDashboard = null;
    host.removeAttribute('aria-busy');
    status(root, true);
  }
}
