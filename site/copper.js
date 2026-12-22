import { followButton } from './watch-view.js';
import { projectItem } from './watch.js';
import { categoryList, cityProjects, projectCategory } from './market.js';
import { CENTERS, locationNote } from './map-data.js';
import { neighborhoods } from './neighborhoods.js';
import { modelNames, projectModel, verifiedProject } from './copper/project-model.js';
import { projectDescription } from './copper/project-description.js';

function cost(n) {
  if (!Number.isFinite(n)) return '—';
  const [divisor, unit] = n >= 1e9 ? [1e9, 'B'] : n >= 1e6 ? [1e6, 'M'] : n >= 1000 ? [1000, 'K'] : [1, ''];
  return '$' + Number((n/divisor).toFixed(2)) + unit;
}

// Some snapshots include Galveston only within the Houston county feed.
// Keep the original rows and IDs intact. Never infer a city from a project name.
export function mapSource(data, city) {
  if (city === 'Galveston' && !data.files?.Galveston && !data.projects.some(p => p.city === city)) return 'Houston';
  return city;
}

export function metroFilingRows(data, city) {
  const source = mapSource(data, city);
  const projects = cityProjects(data.projects, source);
  return source === city ? projects : projects.filter(p => {
    const place = p.place?.trim();
    return place ? /^Galveston$/i.test(place) : /,\s*Galveston,?\s+(?:TX|Texas)\b/i.test(p.address ?? '');
  });
}

export function marketData(data, city) {
  const source = mapSource(data, city);
  const local = metroFilingRows(data, city);
  const categories = new Map(categoryList().map(c => [c.key,c.label]));
  const asOf = new Date(data.asOf || Date.now());
  const year = Number.isFinite(asOf.getTime()) ? asOf.getUTCFullYear() : new Date().getUTCFullYear();
  const start = (Number.isFinite(asOf.getTime()) ? asOf.getUTCMonth() : new Date().getUTCMonth()) - 23;
  const rows = local.map((p,i) => {
    const verified = verifiedProject(p);
    const description = projectDescription(p,verified);
    const date = new Date(p.registered || NaN);
    const month = (date.getUTCFullYear()-year)*12 + date.getUTCMonth()-start;
    const valid = !p.approximate && p.location?.method !== 'none' && Number.isFinite(p.lng) && Number.isFinite(p.lat)
      && p.lng >= -107 && p.lng <= -93 && p.lat >= 25 && p.lat <= 37;
    return {
      i, type:projectModel(p,verified), description:description.text, descriptionBasis:description.basis,
      cityPermit:p.source === "city", n:p.name || p.id || "Untitled filing", id:String(p.id), addr:p.address || '', s:p.status || '',
      k:categories.get(projectCategory(p)), m:[p.place || city,p.facility,p.work].filter(Boolean).join(' · '),
      month:month >= 0 && month < 24 ? month : -1, c:cost(p.cost), amount:Number.isFinite(p.cost)?p.cost:0,
      ll:valid ? [p.lng,p.lat] : null, a:valid ? 0 : p.approximate ? 1 : 2,
      note:locationNote(p), source:/^https:\/\//i.test(p.url) ? p.url : ''
    };
  });
  return {city, subset: source !== city, year, start, rows, home:[...CENTERS[city]].reverse(), total:cost(rows.reduce((sum,r)=>sum+r.amount,0)),
    locations:neighborhoods[city].map(([name,lat,lng])=>[name,[lng,lat],city])};
}

export function copperMap({data,cities,city,onCity,onReady}) {
  const root = document.createElement('section');
  root.className = 'copper-workspace';
  const select = document.createElement('select');
  select.setAttribute('aria-label','Choose a metro');
  cities.forEach(c=>select.add(new Option(c,c,false,c===city)));
  select.add(new Option('All Texas', ''));
  select.onchange = () => {
    if (select.value) onCity(select.value);
    else location.hash = '#markets&tool=map&view=overview';
  };
  const frame = document.createElement('iframe');
  frame.title = city + ' development map';
  frame.market = {...marketData(data,city), modelNames};
  frame.market.filing = new URLSearchParams(location.hash.slice(1)).get('filing');
  frame.market.follow = row => row.cityPermit ? null : followButton(projectItem(mapSource(data,city), row.id, row.n));
  frame.src = './copper/index.html';
  frame.onload = () => {
    if (!frame.isConnected) return;
    if (!frame.contentWindow?.copperStarted) {
      const panel = document.createElement('div');
      panel.className = 'tx-retry';
      const title = document.createElement('h2');
      title.textContent = city + ' map unavailable';
      const retry = document.createElement('button');
      retry.textContent = 'Try again';
      retry.onclick = () => root.replaceChildren(frame);
      const link = document.createElement('a');
      link.href = '#markets&tool=map&view=overview';
      link.textContent = 'All Texas';
      panel.append(title, retry, link);
      root.replaceChildren(panel);
      onReady?.();
      return;
    }
    const slot = frame.contentDocument.querySelector('aside section .mono');
    if (slot) slot.replaceWith(select);
    // Let the new canvas paint before retiring the visible map.
    const win = frame.contentWindow;
    let timer;
    const show = () => {
      clearTimeout(timer);
      if (frame.isConnected) onReady?.();
    };
    if (win.copperPainted) show();
    else {
      win.addEventListener('copper-painted', show, {once:true});
      timer = setTimeout(show, 3500);
    }
  };
  root.append(frame);
  return root;
}
