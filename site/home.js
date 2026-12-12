// home.js — pure helpers for the welcome screen (home-view.js), kept apart so the backend's tests can import them.

/**
 * "128 open roles listed now", or '' when there is no real number to show:
 * a missing, zero or unreadable count leaves the card without one.
 */
export function countLabel(n, noun, suffix = '') {
  if (!Number.isFinite(n) || n <= 0) return '';
  const words = `${n.toLocaleString('en-US')} ${n === 1 ? noun : `${noun}s`}`;
  return suffix ? `${words} ${suffix}` : words;
}

const DAY = 86_400_000;

/** "Thursday, December 11", in Texas time. */
export function homeDate(now = new Date()) {
  return now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' });
}

/** The metro Home opens on: the member's home city when filed.json has it, else the metro with the most filed. */
export function pickMetro(homeCity, byCity) {
  const rows = byCity ?? [];
  return rows.find((r) => r.city === homeCity)?.city ?? rows[0]?.city ?? '';
}

/** Texas' five big metros: always offered on Home when filed.json has them. */
export const BIG_METROS = ['Houston', 'Dallas', 'Fort Worth', 'Austin', 'San Antonio'];

/**
 * The metro switches, in filed.json's order: the big metros it has, topped up
 * with the next biggest to at least `count`, plus the picked one when it is
 * not among them.
 */
export function metroChoices(byCity, picked, count = 4) {
  const rows = (byCity ?? []).map((r) => r.city);
  const top = rows.filter((c) => BIG_METROS.includes(c));
  for (const c of rows) if (top.length < count && !top.includes(c)) top.push(c);
  const ordered = rows.filter((c) => top.includes(c));
  return picked && !ordered.includes(picked) && rows.includes(picked) ? [...ordered, picked] : ordered;
}

/** "2h", "3d", or "Dec 3" past a week; '' for a missing or bad date. */
export function timeAgo(iso, now = new Date()) {
  const t = Date.parse(iso ?? '');
  if (!Number.isFinite(t)) return '';
  const ms = Math.max(0, now.getTime() - t);
  if (ms < 3_600_000) return `${Math.max(1, Math.round(ms / 60_000))}m`;
  if (ms < DAY) return `${Math.round(ms / 3_600_000)}h`;
  if (ms < 7 * DAY) return `${Math.floor(ms / DAY)}d`;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Whole days since an ISO date (0 today), or null. */
export function daysSince(iso, now = new Date()) {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / DAY)) : null;
}

/** $36.2B, $118M, $640K. */
export function shortMoney(v) {
  if (!(v > 0)) return '';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (v >= 1e6) return `$${Math.round(v / 1e6)}M`;
  return `$${Math.round(v / 1e3)}K`;
}

/**
 * The "New this week" list: the newest filings in the metro, the newest roles
 * (the metro's first) and the metro's newest headlines, newest first. Each item
 * is { kind: 'filing' | 'role' | 'news', at, title, meta, value, ref }.
 */
export function homeFeed({ projects = [], jobs = [], headlines = [], metro = '', labelOf = () => '' }, limit = 8) {
  const items = [];
  for (const p of projects) {
    if (p?.city !== metro || !p.registered) continue;
    items.push({ kind: 'filing', at: `${String(p.registered).slice(0, 10)}T12:00:00Z`, title: p.name || 'Unnamed project', meta: ['Filing', labelOf(p), p.place || p.city].filter(Boolean).join(' · '), value: shortMoney(p.cost), ref: p });
  }
  for (const j of jobs) {
    if (!j?.postedAt) continue;
    items.push({ kind: 'role', at: j.postedAt, title: j.role, meta: ['Role', j.firm, j.city].filter(Boolean).join(' · '), value: 'New', ref: j, here: j.city === metro });
  }
  for (const h of headlines) {
    if (!h?.title) continue;
    items.push({ kind: 'news', at: h.publishedAt ?? '', title: h.title, meta: ['News', h.source].filter(Boolean).join(' · '), value: '', ref: h });
  }
  const at = (i) => Date.parse(i.at) || 0;
  // Each kind keeps its newest few, so one busy source can't fill the list.
  const per = { filing: [], role: [], news: [] };
  for (const i of items.sort((a, b) => at(b) - at(a) || Number(Boolean(b.here)) - Number(Boolean(a.here)))) if (per[i.kind].length < limit) per[i.kind].push(i);
  return [...per.filing, ...per.role, ...per.news].sort((a, b) => at(b) - at(a));
}

/** Three roles for the member: best resume match first, then roles in their metro, then the newest. */
export function rolesFor(jobs, metro, count = 3) {
  const posted = (j) => Date.parse(j.postedAt ?? '') || 0;
  return [...(jobs ?? [])]
    .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1) || Number(b.city === metro) - Number(a.city === metro) || posted(b) - posted(a))
    .slice(0, count);
}

/** Counts per day for the last `days` days, oldest first, from ISO dates: a sparkline's points. */
export function perDay(dates, days = 14, now = new Date()) {
  const out = new Array(days).fill(0);
  const today = Math.floor(now.getTime() / DAY);
  for (const iso of dates) {
    const t = Date.parse(iso ?? '');
    if (!Number.isFinite(t)) continue;
    const back = today - Math.floor(t / DAY);
    if (back >= 0 && back < days) out[days - 1 - back] += 1;
  }
  return out;
}

/**
 * A metro's biggest located filings as blocks for Home's small skyline:
 * { x, y } in units around the cost-weighted center (the 85th-percentile block
 * 70 units out, none past 95), h up to 80 by the square root of cost, s the
 * footprint. Projects with an approximate spot are left out.
 */
export function skylineBlocks(projects, metro, colorOf, count = 120) {
  const located = (projects ?? []).filter((p) => p?.city === metro && p.lat != null && p.lng != null && !p.approximate && p.cost > 0);
  const top = located.sort((a, b) => b.cost - a.cost).slice(0, count);
  if (!top.length) return [];
  const w = top.reduce((s, p) => s + p.cost, 0);
  const lat0 = top.reduce((s, p) => s + p.lat * p.cost, 0) / w;
  const lng0 = top.reduce((s, p) => s + p.lng * p.cost, 0) / w;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const raw = top.map((p) => ({ p, x: (p.lng - lng0) * kx, y: (p.lat - lat0) * -1 }));
  const dist = raw.map((r) => Math.hypot(r.x, r.y)).sort((a, b) => a - b);
  const reach = dist[Math.floor((dist.length - 1) * 0.85)] || 1;
  const max = top[0].cost;
  return raw.map(({ p, x, y }) => {
    let X = (x / reach) * 70;
    let Y = (y / reach) * 70;
    const d = Math.hypot(X, Y);
    if (d > 95) {
      X *= 95 / d;
      Y *= 95 / d;
    }
    return { x: X, y: Y, h: 4 + Math.sqrt(p.cost / max) * 76, s: Math.max(3, Math.min(11, 3 + Math.sqrt(p.cost / 1e8) * 2.2)), color: colorOf(p), project: p };
  });
}

/** A gap this long between two looks at the site starts a new visit. */
export const VISIT_GAP = 30 * 60_000;

/**
 * The visit record to keep, from the stored one: { last, at } in ms, where
 * `at` is the latest look and `last` the end of the visit before. A look
 * within VISIT_GAP of the latest one is the same visit, so `last` holds.
 */
export function nextVisit(stored, now = Date.now()) {
  const at = Number(stored?.at);
  const last = Number(stored?.last);
  if (!Number.isFinite(at) || at <= 0) return { last: null, at: now };
  if (now - at > VISIT_GAP) return { last: at, at: now };
  return { last: Number.isFinite(last) && last > 0 ? last : null, at: now };
}

const texasDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });

/**
 * "since yesterday", "since Tuesday", "since Dec 3", in Texas time; "this week"
 * for a first visit (no `last`).
 */
export function sinceLabel(last, now = Date.now()) {
  if (!Number.isFinite(last) || last <= 0) return 'this week';
  const days = Math.round((Date.parse(texasDay(now)) - Date.parse(texasDay(last))) / DAY);
  if (days <= 0) return 'since earlier today';
  if (days === 1) return 'since yesterday';
  if (days < 7) return `since ${new Date(last).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/Chicago' })}`;
  return `since ${new Date(last).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' })}`;
}

/**
 * What's new since the last visit (`last` in ms, or the past week on a first
 * visit): filings registered in the metro after that day, roles posted after
 * it, and the metro's headlines published after it.
 * { filings, filedCost, roles, headlines, from }.
 */
export function newSince({ projects = [], jobs = [], headlines = [], metro = '', last = null, now = Date.now() }) {
  const from = Number.isFinite(last) && last > 0 ? last : now - 7 * DAY;
  // Filings carry a day, not a time: those after the visit's Texas day.
  const fromDay = texasDay(from);
  let filings = 0;
  let filedCost = 0;
  for (const p of projects) {
    if (p?.city !== metro || !p.registered) continue;
    if (String(p.registered).slice(0, 10) > fromDay) {
      filings++;
      filedCost += p.cost > 0 ? p.cost : 0;
    }
  }
  const after = (iso) => {
    const t = Date.parse(iso ?? '');
    return Number.isFinite(t) && t > from && t <= now + DAY;
  };
  return {
    filings,
    filedCost,
    roles: jobs.filter((j) => after(j?.postedAt)).length,
    headlines: headlines.filter((h) => after(h?.publishedAt)).length,
    from
  };
}

/** "Wed, Dec 3": the day a perDay() slot counts (k of `days`, the last being today), in UTC as perDay counts. */
export function slotDay(k, days = 14, now = new Date()) {
  const today = Math.floor(now.getTime() / DAY);
  return new Date((today - (days - 1 - k)) * DAY).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
