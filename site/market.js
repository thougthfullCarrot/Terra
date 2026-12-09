// market.js — the market data page's rules, as plain functions with no DOM.
//
// Like feed.js, kept apart from the drawing code so sorting, ranking and
// number formatting are covered by the backend's tests. The data file is
// written by backend/src/bin/export-market.ts.

export const ORDERS = ['desc', 'asc'];

/** The order that puts the better end first, for a metric's default sort. */
export function defaultOrder(metric) {
  return metric?.better === 'low' ? 'asc' : 'desc';
}

/**
 * Markets sorted by one metric. Markets without a value go last whatever the
 * order, so "lowest first" never opens on blanks; city name breaks ties.
 * key 'city' sorts by name.
 */
export function sortMarkets(markets, key, order = 'desc') {
  const dir = order === 'asc' ? 1 : -1;
  return [...markets].sort((a, b) => {
    if (key === 'city') return dir * a.city.localeCompare(b.city);
    const x = a.values?.[key];
    const y = b.values?.[key];
    if (x == null && y == null) return a.city.localeCompare(b.city);
    if (x == null) return 1;
    if (y == null) return -1;
    return dir * (x - y) || a.city.localeCompare(b.city);
  });
}

/**
 * The city whose figure this market repeats for a metric (New Braunfels
 * showing the San Antonio metro's jobs), or null. Files written before
 * version 2 carry no shared map, so nothing reads as shared.
 */
export function sharedWith(market, key) {
  return market?.shared?.[key] ?? null;
}

/**
 * Whether a figure was read on the latest build (fresh), kept from an earlier
 * one because its source did not answer (retained), dropped as too old
 * (expired) or never read (missing). Older files have no status: a value
 * there reads as fresh.
 */
export function valueStatus(market, key) {
  const status = market?.status?.[key];
  if (status) return status;
  return market?.values?.[key] != null ? 'fresh' : 'missing';
}

/** What kind of figure a metric is, as the page names it. */
export const CATEGORY_LABELS = {
  economic: 'Economy',
  residential: 'Residential',
  permits: 'Residential permits',
  appraisal: 'Appraised values',
  taxes: 'Taxes',
  infrastructure: 'Infrastructure',
  commercial: 'Commercial property'
};

/** The area a metric's figure describes, as the page names it. */
export const GEOGRAPHY_LABELS = {
  city: 'city limits',
  metro: 'metro area',
  msa: 'whole metro area',
  district: 'TxDOT district',
  fmrArea: 'HUD rent area'
};

/** "Oct 10, 2026" from an ISO time, in UTC; '' when it does not parse. */
export function formatDate(iso) {
  const time = Date.parse(iso ?? '');
  if (!Number.isFinite(time)) return '';
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The lines that explain one figure, for its tooltip and detail: the
 * reporting period, the source and area, and whether it was kept from an
 * earlier update, dropped as too old, or repeats another market's figure.
 */
export function valueNotes(market, metric) {
  const key = metric.key;
  const lines = [];
  const period = market?.periods?.[key];
  if (period) lines.push(period);
  const where = GEOGRAPHY_LABELS[metric.geography];
  if (metric.source) lines.push(`${metric.source}${where ? `, ${where}` : ''}`);
  const status = valueStatus(market, key);
  const read = formatDate(market?.fetchedAt?.[key]);
  if (status === 'retained') lines.push(`Not refreshed: kept from an earlier update${read ? ` (read ${read})` : ''}`);
  if (status === 'expired') lines.push(`Removed: the source has not answered since ${read || 'an earlier update'}`);
  const same = sharedWith(market, key);
  if (same) lines.push(`Same figure as ${same} (one ${where ?? 'area'}), counted once in rankings`);
  return lines;
}

/** How many markets are ranked on a metric: those with a figure of their own, not repeating another's. */
export function rankedCount(markets, key) {
  return markets.filter((m) => m.values?.[key] != null && Number.isFinite(m.values[key]) && !sharedWith(m, key)).length;
}

/** Figures across the file kept from an earlier update because their source did not refresh. */
export function retainedCount(snapshot) {
  return (snapshot?.markets ?? []).reduce(
    (sum, market) => sum + Object.keys(market.values ?? {}).filter((key) => valueStatus(market, key) === 'retained').length,
    0
  );
}

/**
 * Each city's place for one metric, 1 = best. Without a better end the
 * highest value is 1st. Cities without a value get no rank, and neither does
 * a city whose figure repeats another's (a shared metro is ranked once).
 */
export function ranks(markets, metric) {
  const ranked = sortMarkets(markets, metric.key, defaultOrder(metric)).filter(
    (m) => m.values?.[metric.key] != null && !sharedWith(m, metric.key)
  );
  const out = new Map();
  let place = 0;
  let last;
  ranked.forEach((market, index) => {
    const value = market.values[metric.key];
    if (value !== last) place = index + 1;
    last = value;
    out.set(market.city, place);
  });
  return out;
}

export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

/** A metric's value as the page shows it; an em dash when there is none. */
export function formatValue(value, unit) {
  if (value == null || !Number.isFinite(value)) return '—';
  switch (unit) {
    case 'usd': {
      // Whole roll values run to billions; $/sq ft figures can be under $10.
      const abs = Math.abs(value);
      if (abs >= 1e9) return `$${trim(value / 1e9, 1)}B`;
      if (abs >= 1e7) return `$${trim(value / 1e6, 1)}M`;
      if (value === 0) return '$0';
      if (abs < 10) return `$${value.toFixed(2)}`;
      return `$${Math.round(value).toLocaleString('en-US')}`;
    }
    case 'change': {
      const rounded = Math.round(value * 10) / 10;
      const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
      return `${sign}${Math.abs(rounded).toFixed(1)}%`;
    }
    case 'rate':
      return `${(Math.round(value * 10) / 10).toFixed(1)}%`;
    case 'taxRate':
      return `${value.toFixed(2)}%`;
    default:
      return compactCount(value);
  }
}

/**
 * A change in a rate in words, for sentences: "0.99 percentage points"
 * (never "0.99%", which would read as a relative change). Unsigned.
 */
export function pointsText(value) {
  if (value == null || !Number.isFinite(value)) return '';
  const n = Math.abs(Math.round(value * 100) / 100);
  return `${n.toFixed(2)} percentage point${n === 1 ? '' : 's'}`;
}

/**
 * How many columns a strip of n tiles takes at most per row, and how far its
 * last tile stretches to close the final row: { cols, span }.
 */
export function stripLayout(n, maxCols) {
  if (n <= 0) return { cols: 1, span: 1 };
  const rows = Math.ceil(n / maxCols);
  const cols = Math.ceil(n / rows);
  return { cols, span: cols * rows - n + 1 };
}

/** A change in a rate, in percentage points: +0.25 pts. */
export function formatPoints(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 100) / 100;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `${sign}${Math.abs(rounded).toFixed(2)} pts`;
}

function compactCount(value) {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${trim(value / 1e6, 2)}M`;
  if (abs >= 1e4) return `${trim(value / 1e3, 0)}K`;
  if (abs >= 1e3) return `${trim(value / 1e3, 1)}K`;
  return String(Math.round(value));
}

function trim(value, digits) {
  return value.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');
}

/**
 * Bar length, 0-100, for a value among the others in its column. Levels are
 * drawn from zero; changes from the column's lowest value, so small
 * differences in growth stay visible.
 */
export function barPercent(value, values, unit) {
  const present = values.filter((v) => v != null && Number.isFinite(v));
  if (value == null || !present.length) return 0;
  const max = Math.max(...present);
  const min = unit === 'change' ? Math.min(...present) : Math.min(0, ...present);
  if (max === min) return 100;
  return Math.max(4, Math.round(((value - min) / (max - min)) * 100));
}

// Compare cities, the deal calculator, the underwriting model, the site finder and the salary check were retired (retired.js).
export const TOOLS = ['map', 'leases', 'reports', 'zoning', 'growth'];

/** The most cities the comparison puts side by side; fewer than two is filled up from the list. */
export const MAX_COMPARE = 4;

/**
 * The view state lives in the URL hash (#markets&city=Houston&focus=office), leaving the query string to the job filters.
 * tool=map, leases, reports, zoning and growth open the development map, broker lease rates, the market reports
 * list, zoning alerts and who's hiring vs. who's building; city= narrows each.
 */
export function readMarketHash(hash, snapshot) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const groups = snapshot?.groups ?? [];
  const metrics = snapshot?.metrics ?? [];
  const cities = (snapshot?.markets ?? []).map((m) => m.city);

  const focus = groups.some((g) => g.key === params.get('focus')) ? params.get('focus') : (groups[0]?.key ?? '');
  const group = groups.find((g) => g.key === focus);
  const sortable = ['city', ...(group?.metrics ?? [])];
  const sort = sortable.includes(params.get('sort')) ? params.get('sort') : (group?.metrics[0] ?? 'city');
  const metric = metrics.find((m) => m.key === sort);
  const order = ORDERS.includes(params.get('order')) ? params.get('order') : sort === 'city' ? 'asc' : defaultOrder(metric);

  const city = cities.includes(params.get('city')) ? params.get('city') : '';
  const tool = TOOLS.includes(params.get('tool')) ? params.get('tool') : '';
  let compare = [];
  if (tool === 'compare') {
    const picked = (params.get('cities') ?? '').split(',').filter((c) => cities.includes(c));
    compare = [...new Set(picked)].slice(0, MAX_COMPARE);
    // A comparison needs two: the open city first, then the list's order.
    for (const c of [city, ...cities]) if (compare.length < 2 && c && !compare.includes(c)) compare.push(c);
  }

  return { open: params.has('markets'), city, focus, sort, order, tool, compare };
}

export function writeMarketHash(state) {
  const params = new URLSearchParams();
  if (state.city) params.set('city', state.city);
  if (state.focus) params.set('focus', state.focus);
  if (state.sort) params.set('sort', state.sort);
  if (state.order) params.set('order', state.order);
  if (state.tool) params.set('tool', state.tool);
  if (state.tool === 'compare' && state.compare?.length) params.set('cities', state.compare.join(','));
  const text = params.toString();
  return `#markets${text ? `&${text}` : ''}`;
}

/** The figures the comparison opens on: jobs, people, rents, building and taxes. */
export const KEY_METRICS = [
  'jobsGrowth',
  'unemployment',
  'populationGrowth',
  'medianIncome',
  'medianRent',
  'rentGrowth',
  'zoriGrowth',
  'permitUnits',
  'permitGrowth',
  'taxRate',
  'taxOnMillion'
];

/**
 * One row per metric for the cities compared, in their order, with the city
 * that comes out best. No best where the metric has no better end or fewer
 * than two of the cities have a figure; ties name every city tied.
 */
export function compareRows(markets, metrics, cities) {
  const picked = cities.map((city) => markets.find((m) => m.city === city)).filter(Boolean);
  return metrics.map((metric) => {
    const values = picked.map((m) => m.values?.[metric.key] ?? null);
    const present = values.filter((v) => v != null && Number.isFinite(v));
    let best = [];
    if (metric.better && present.length >= 2) {
      const top = metric.better === 'low' ? Math.min(...present) : Math.max(...present);
      if (present.some((v) => v !== top)) best = picked.filter((_, i) => values[i] === top).map((m) => m.city);
    }
    return { metric, values, best };
  });
}

/**
 * Drop metrics no market has a value for, and groups left empty, so a source
 * that has not answered yet (say the Census, before its key is set) hides its
 * columns instead of showing a row of dashes.
 */
export function pruneSnapshot(snapshot) {
  const has = (key) => snapshot.markets.some((m) => m.values?.[key] != null);
  const metrics = snapshot.metrics.filter((m) => has(m.key));
  const keys = new Set(metrics.map((m) => m.key));
  const groups = snapshot.groups
    .map((g) => ({ ...g, metrics: g.metrics.filter((key) => keys.has(key)) }))
    .filter((g) => g.metrics.length);
  return { ...snapshot, metrics, groups };
}

/**
 * One metro's development projects for the map (p.city is the market, p.place the town), biggest first; with
 * privateOnly, just the ones built with private money.
 */
export function cityProjects(projects, city, { privateOnly = false } = {}) {
  return (projects ?? [])
    .filter((p) => p.city === city && (!privateOnly || !p.isPublic))
    .sort((a, b) => b.cost - a.cost);
}

/**
 * Development map filters. Each one reads a field the build fills from the
 * source itself (backend/src/market/developments.ts, cityPermits.ts), so a
 * filter never stands in for data that isn't there: a project with no cost,
 * town or filing date simply doesn't match a filter on that field.
 */
export const COST_BANDS = [
  { key: 'under5', label: 'Under $5M', min: 0, max: 5e6 },
  { key: '5to25', label: '$5M – $25M', min: 5e6, max: 25e6 },
  { key: '25to100', label: '$25M – $100M', min: 25e6, max: 100e6 },
  { key: 'over100', label: '$100M and up', min: 100e6, max: Infinity }
];

/** Filing windows, in days back from the data's own date. */
export const FILED_WINDOWS = [
  { key: '30', label: 'Last 30 days', days: 30 },
  { key: '90', label: 'Last 90 days', days: 90 },
  { key: '180', label: 'Last 6 months', days: 182 },
  { key: '365', label: 'Last 12 months', days: 365 }
];

/**
 * Public involvement as the filing states it (public funds or public land):
 * a filing that doesn't say so isn't proof the project is private.
 */
export const PUBLIC_INVOLVEMENT = [
  { key: 'public', label: 'Public involvement indicated' },
  { key: 'private', label: 'Not indicated in filing' }
];

export const EMPTY_DEV_FILTERS = Object.freeze({ query: '', place: '', work: '', publicInvolvement: '', cost: '', status: '', filed: '', since: '', off: Object.freeze([]) });

/**
 * Map categories, read from the words in a filing's project and facility
 * names (TABS has no building-type field). A name that names no category, or
 * names two that disagree, is Other / unclassified rather than a guess; the
 * scope text is only used when the names say nothing and it points one way.
 */
export const DEV_CATEGORIES = [
  { key: 'residential', label: 'Residential', color: '#d27a52', words: /\b(apartments?|apts|multi-?family|residences?|residential|lofts?|townhomes?|townhouses?|condos?|condominiums?|senior living|independent living|assisted living|housing|homes|duplex(es)?|dwellings?|single family)\b/ },
  { key: 'office', label: 'Office', color: '#6874c8', words: /\b(office|offices|headquarters|hq|corporate campus)\b/ },
  { key: 'industrial', label: 'Industrial', color: '#c9a347', words: /\b(warehouse|warehouses|distribution|logistics|industrial|manufacturing|fulfillment|data center|self[- ]storage|mini[- ]storage|cold storage|business park|commerce center)\b/ },
  { key: 'healthcare', label: 'Healthcare', color: '#c46a92', words: /\b(hospital|medical|clinic|health|healthcare|surgery|surgical|rehab|rehabilitation|emergency|behavioral|dialysis|imaging|cancer|pediatric|physicians?)\b/ },
  { key: 'public', label: 'Public & education', color: '#4f9a7e', words: /\b(school|schools|isd|elementary|middle school|high school|university|college|library|fire station|police|city hall|courthouse|municipal|recreation center|natatorium|stadium|athletic|academy|education|classroom|dormitory|residence hall|church|chapel|worship|wastewater|water treatment)\b/ },
  { key: 'retail', label: 'Retail & hospitality', color: '#4c9cbf', words: /\b(retail|restaurant|hotel|inn|suites|shopping|shops|store|grocery|h-?e-?b|walmart|target|costco|kroger|bank|car wash|gas station|convenience|fuel|dining|cafe|entertainment|theater|cinema|club|clubhouse)\b/ }
];
export const OTHER_CATEGORY = { key: 'other', label: 'Other / unclassified', color: '#9b958d' };

const categoryOf = new WeakMap();

/** A project's map category key ('other' when the filing's words don't support one). */
export function projectCategory(p) {
  if (!p || typeof p !== 'object') return OTHER_CATEGORY.key;
  let key = categoryOf.get(p);
  if (key) return key;
  const hits = (text) => DEV_CATEGORIES.filter((c) => c.words.test(String(text ?? '').toLowerCase())).map((c) => c.key);
  let found = hits([p.name, p.facility].filter(Boolean).join(' '));
  // Public money or land plus a public word settles a mixed name (a school with a "clubhouse").
  if (found.length > 1 && p.isPublic && found.includes('public')) found = ['public'];
  if (!found.length) found = hits(p.scope);
  key = found.length === 1 ? found[0] : OTHER_CATEGORY.key;
  categoryOf.set(p, key);
  return key;
}

/** Every category the map can show, Other last. */
export function categoryList() {
  return [...DEV_CATEGORIES, OTHER_CATEGORY];
}

/** Lowercase, accents and punctuation folded, so "TABS2025-026208" finds "TABS2025026208". */
const fold = (text) =>
  String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The text a search reads: name, facility, project or permit number, every address, town, and other names the site is filed under. */
export function projectSearchText(p) {
  const text = fold([p.name, p.facility, p.id, p.address, ...(p.addresses ?? []), p.place, p.owner, ...(p.aliases ?? []), groupText.get(p)].filter(Boolean).join(' '));
  // Also the words run together, so a project number typed with or without dashes matches.
  return `${text} ${text.replace(/ /g, '')}`;
}

const searchText = new WeakMap();

/** A reviewed development group's name and id, searchable on each of its filings (devgroups.js). */
const groupText = new WeakMap();

/** Lets a search for a development's name or id find each of its filings. Null removes it. */
export function setGroupSearchText(p, text) {
  if (text) groupText.set(p, text);
  else groupText.delete(p);
  searchText.delete(p);
}

/** Whether a search matches a filing by its own name, id, address, owner or aliases, not only through its group. */
export function matchesOwnText(p, query) {
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return false;
  const own = fold([p.name, p.facility, p.id, p.address, ...(p.addresses ?? []), p.place, p.owner, ...(p.aliases ?? [])].filter(Boolean).join(' '));
  const text = `${own} ${own.replace(/ /g, '')}`;
  return words.every((w) => text.includes(w));
}

function matchesQuery(p, words) {
  if (!words.length) return true;
  let text = searchText.get(p);
  if (text == null) searchText.set(p, (text = projectSearchText(p)));
  return words.every((w) => text.includes(w));
}

/** How many filters are set (the search counts as one). */
export function activeFilterCount(filters) {
  return Object.keys(EMPTY_DEV_FILTERS).filter((k) => {
    const value = filters?.[k];
    return Array.isArray(value) ? value.length > 0 : String(value ?? '').trim() !== '';
  }).length;
}

/**
 * The projects that pass every filter that is set. `asOf` is the data's date,
 * so "last 30 days" means the 30 days before the filings were read.
 */
export function filterProjects(projects, filters = EMPTY_DEV_FILTERS, asOf = new Date().toISOString()) {
  const f = { ...EMPTY_DEV_FILTERS, ...filters };
  const words = fold(f.query).split(' ').filter(Boolean);
  const band = COST_BANDS.find((b) => b.key === f.cost);
  const window = FILED_WINDOWS.find((w) => w.key === f.filed);
  const since = window ? new Date(new Date(asOf).getTime() - window.days * 86_400_000).toISOString().slice(0, 10) : null;
  // "since" is a month picked on the filing chart (YYYY-MM): filed in that month or later.
  const fromMonth = /^\d{4}-\d{2}$/.test(f.since ?? '') ? f.since : null;
  const off = new Set(Array.isArray(f.off) ? f.off : []);
  return (projects ?? []).filter(
    (p) =>
      matchesQuery(p, words) &&
      (!f.place || p.place === f.place) &&
      (!f.work || p.work === f.work) &&
      (!f.publicInvolvement || (f.publicInvolvement === 'public') === Boolean(p.isPublic)) &&
      (!band || (p.cost > 0 && p.cost >= band.min && p.cost < band.max)) &&
      (!f.status || p.status === f.status) &&
      (!since || (/^\d{4}-\d{2}-\d{2}/.test(p.registered ?? '') && p.registered.slice(0, 10) >= since)) &&
      (!fromMonth || (/^\d{4}-\d{2}/.test(p.registered ?? '') && p.registered.slice(0, 7) >= fromMonth)) &&
      (!off.size || !off.has(projectCategory(p)))
  );
}

/** The values a metro's projects actually carry, most common first, for the filter menus. */
export function filterChoices(projects) {
  const count = (key) => {
    const tally = new Map();
    for (const p of projects ?? []) if (p[key]) tally.set(p[key], (tally.get(p[key]) ?? 0) + 1);
    return [...tally].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([value, n]) => ({ value, count: n }));
  };
  return { places: count('place'), works: count('work'), statuses: count('status') };
}

/** Projects in display order: biggest (cost), newest (filing date) or finishing (estimated end, soonest first; none last). */
export function sortProjects(projects, sort = 'biggest') {
  const rows = [...(projects ?? [])];
  if (sort === 'newest') return rows.sort((a, b) => String(b.registered ?? '').localeCompare(String(a.registered ?? '')) || b.cost - a.cost);
  if (sort === 'finishing') {
    const end = (p) => (/^\d{4}-\d{2}/.test(p.end ?? '') ? p.end : '9999');
    return rows.sort((a, b) => end(a).localeCompare(end(b)) || b.cost - a.cost);
  }
  return rows.sort((a, b) => b.cost - a.cost);
}

/** Filings per month for the last `months` months up to asOf: [{ month: 'YYYY-MM', count }], oldest first. */
export function filingsByMonth(projects, asOf, months = 24) {
  const end = new Date(asOf);
  const keys = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const p of projects ?? []) {
    const key = String(p.registered ?? '').slice(0, 7);
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
  }
  return keys.map((month) => ({ month, count: counts.get(month) }));
}

/** A map pin's radius in pixels: area grows with cost, from 6 for the smallest to 20 for the biggest. */
export function markerRadius(cost, maxCost) {
  if (!(cost > 0) || !(maxCost > 0)) return 6;
  return Math.round(6 + 14 * Math.sqrt(Math.min(cost, maxCost) / maxCost));
}

/** "Aug 2026 – Feb 2028", "Starts Aug 2026", or '' with no dates. */
export function projectDates(start, end) {
  const month = (iso) => {
    const match = /^(\d{4})-(\d{2})/.exec(iso ?? '');
    if (!match) return null;
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${names[Number(match[2]) - 1]} ${match[1]}`;
  };
  const from = month(start);
  const to = month(end);
  if (from && to && end >= start) return `${from} – ${to}`;
  if (from) return `Starts ${from}`;
  if (to) return `Finishes ${to}`;
  return '';
}

/**
 * Where one figure comes from, for the line under it: the source, the period
 * it reports and the area it describes ("BLS · Aug 2026 · metro area"). Blank
 * parts are left out, never guessed; a figure repeated from another city's
 * metro says so.
 */
export function figureSource(market, metric) {
  const parts = [];
  if (metric?.source) parts.push(metric.source);
  const period = market?.periods?.[metric?.key];
  if (period) parts.push(period);
  const shared = sharedWith(market, metric?.key);
  if (shared) parts.push(`${shared}'s ${GEOGRAPHY_LABELS[metric.geography] ?? 'area'}`);
  else if (GEOGRAPHY_LABELS[metric?.geography]) parts.push(GEOGRAPHY_LABELS[metric.geography]);
  return parts.join(' · ');
}

/** Whether a market's metro-wide figures cover a metropolitan division (Dallas, Fort Worth) rather than a whole metro area. */
export function isDivision(market) {
  return /\bdivision\b/i.test(market?.metro ?? '');
}

/**
 * Reasons the compared cities' figures for a metric are not like for like:
 * different reporting periods, a city repeating another's metro figure, a mix
 * of metro divisions and whole metros, or a figure kept from an earlier
 * update. One entry per metric and reason, in metric order; none when every
 * city with a figure matches. Cities without a figure are not compared.
 */
export function compareWarnings(markets, metrics, cities) {
  const picked = cities.map((city) => markets.find((m) => m.city === city)).filter(Boolean);
  const out = [];
  for (const metric of metrics) {
    const have = picked.filter((m) => m.values?.[metric.key] != null);
    if (have.length < 2) continue;
    const periods = new Map();
    for (const m of have) {
      const period = m.periods?.[metric.key];
      if (!period) continue;
      periods.set(period, [...(periods.get(period) ?? []), m.city]);
    }
    if (periods.size > 1) {
      const text = [...periods].map(([period, list]) => `${list.join(', ')}: ${period}`).join('; ');
      out.push({ key: metric.key, label: metric.label, kind: 'period', text: `Different reporting periods (${text}).` });
    }
    const unknown = have.filter((m) => !m.periods?.[metric.key]).map((m) => m.city);
    if (unknown.length && periods.size) out.push({ key: metric.key, label: metric.label, kind: 'period', text: `No reporting period on record for ${unknown.join(', ')}.` });
    for (const m of have) {
      const shared = sharedWith(m, metric.key);
      if (shared) out.push({ key: metric.key, label: metric.label, kind: 'geography', text: `${m.city} shows the ${shared} figure for the ${GEOGRAPHY_LABELS[metric.geography] ?? 'area'}, not its own.` });
    }
    if (metric.geography === 'metro') {
      const div = have.filter((m) => isDivision(m) && !sharedWith(m, metric.key)).map((m) => m.city);
      if (div.length && div.length < have.length)
        out.push({ key: metric.key, label: metric.label, kind: 'geography', text: `${div.join(' and ')} ${div.length === 1 ? 'uses a metro division' : 'use metro divisions'} (part of the Dallas-Fort Worth metro); the others are whole metro areas.` });
    }
    if (metric.geography === 'msa') {
      const div = have.filter((m) => isDivision(m)).map((m) => m.city);
      if (div.length > 1) out.push({ key: metric.key, label: metric.label, kind: 'geography', text: `${div.join(' and ')} share one whole-metro figure here.` });
    }
    const stale = have.filter((m) => valueStatus(m, metric.key) === 'retained').map((m) => m.city);
    if (stale.length) out.push({ key: metric.key, label: metric.label, kind: 'stale', text: `Not refreshed on the latest update for ${stale.join(', ')}; an earlier figure is shown.` });
  }
  return out;
}

/** The four headline figures on a city's page, in order. */
export const HEADLINE_METRICS = ['jobsGrowth', 'unemployment', 'pepGrowth', 'netMigration'];

/** Words in a source list entry's name that identify each metric source. */
const SOURCE_NAMES = {
  BLS: /Bureau of Labor Statistics/,
  'Census ACS': /American Community Survey/,
  'Census estimates': /Population Estimates/,
  Zillow: /^Zillow/,
  'Apartment List': /^Apartment List/,
  'Census BPS': /Building Permits/,
  'Appraisal districts': /appraisal districts/i,
  'Texas Comptroller': /Comptroller/,
  HUD: /HUD/,
  TxDOT: /TxDOT/,
  Redfin: /Redfin/,
  'Realtor.com': /Realtor\.com/,
  FHFA: /FHFA/
};

/**
 * The source list entry ({ name, url, detail }) behind a metric, or null.
 * HUD publishes two lists: Fair Market Rents for fmr* figures, Opportunity Zones otherwise.
 */
export function metricSource(snapshot, metric) {
  const pattern = SOURCE_NAMES[metric?.source];
  if (!pattern) return null;
  const found = (snapshot?.sources ?? []).filter((s) => pattern.test(s.name));
  if (metric.source === 'HUD') return found.find((s) => /Fair Market/.test(s.name) === metric.key.startsWith('fmr')) ?? found[0] ?? null;
  return found[0] ?? null;
}

/**
 * One topic's figures for one city, as the detail table lists them: each
 * metric once, the headline figures left out (they sit above the tabs), and
 * the ones with no figure set apart so they can be summed up in one note.
 * A zero is a figure, not a gap.
 */
export function cityRows(snapshot, market, group, skip = HEADLINE_METRICS) {
  const rows = [];
  const missing = [];
  const seen = new Set(skip);
  for (const key of group?.metrics ?? []) {
    if (seen.has(key)) continue;
    seen.add(key);
    const metric = snapshot.metrics.find((m) => m.key === key);
    if (!metric) continue;
    const value = market?.values?.[key];
    if (value == null || !Number.isFinite(value)) missing.push({ metric, status: valueStatus(market, key) });
    else rows.push({ metric, value, period: market.periods?.[key] ?? null, status: valueStatus(market, key), shared: sharedWith(market, key) });
  }
  return { rows, missing };
}

/** How many of the snapshot's metrics a city has a figure for. */
export function coverage(snapshot, market) {
  const total = snapshot.metrics.length;
  const have = snapshot.metrics.filter((m) => market?.values?.[m.key] != null && Number.isFinite(market.values[m.key])).length;
  return { have, total };
}
