// retired.js — where links to retired tools go now.
//
// Terra was simplified to four core features (Jobs, the Development Map, News
// and Events). Old links to the tools that were retired still arrive from
// bookmarks, alert emails and shared messages, so each one is sent somewhere
// useful with a short note instead of a blank page:
//
//   #property&tool=deal&city=X   Deal of the week, now under News (#news&view=deal&city=X)
//   #property (any other tool)   the Development Map, the closest live tool
//   #career (any tool)           the Development Map
//   (no hash), #jobs, #tracker   the Development Map: since the 2026-12 refocus
//                                Terra is a development map, not a job board
//   #markets&tool=compare|calc|uw|sites|pay   the market's City data
//
// Plain functions with no DOM, so the backend's tests cover them.

const RETIRED_MARKET_TOOLS = {
  compare: 'Compare cities',
  calc: 'The deal calculator',
  uw: 'The underwriting model',
  sites: 'Site finder',
  pay: 'Salary check',
  growth: 'Hiring vs. building'
};

const RETIRED_PROPERTY_TOOLS = {
  owner: 'Who owns this',
  leases: 'Lease radar',
  distress: 'Distress',
  drive: 'Drive time'
};

const MAP = '#markets&tool=map';

/**
 * The hash an old link should open instead, and the note to show (empty for a
 * silent redirect), or null when the hash names nothing retired.
 */
export function retiredRoute(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const city = params.get('city') ?? '';
  const withCity = (base) => `${base}${city ? `&city=${encodeURIComponent(city)}` : ''}`;
  if (params.has('property')) {
    const tool = params.get('tool') ?? 'owner';
    if (tool === 'deal') return { hash: withCity('#news&view=deal'), note: 'Deal of the week has moved to News.' };
    const name = RETIRED_PROPERTY_TOOLS[tool] ?? 'The Property tab';
    return { hash: withCity('#markets&tool=map'), note: `${name} has been retired. Here's the Development Map instead.` };
  }
  const raw = String(hash ?? '').replace(/^#/, '');
  if (raw === '') return { hash: MAP, note: '' };
  if (params.has('career')) {
    return { hash: MAP, note: "The Career tools have been retired. Here's the Development Map instead." };
  }
  if (params.has('jobs') || params.has('tracker')) {
    return { hash: MAP, note: "Terra is now all about the Development Map. Jobs and the tracker have been retired." };
  }
  if (params.has('markets')) {
    if (params.get('tool') === 'map' && params.get('view') === 'classic') {
      params.set('view', 'copper');
      return { hash: '#' + params.toString().replace(/^markets=/, 'markets'), note: '' };
    }
    const name = RETIRED_MARKET_TOOLS[params.get('tool')];
    if (name) return { hash: withCity('#markets'), note: `${name} has been retired. Here's the market's city data instead.` };
  }
  return null;
}
