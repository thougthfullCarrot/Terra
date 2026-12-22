// Indices match the Copper GLB filenames and the map's illustration renderer.
export const modelNames = [
  'Golf', 'Data center', 'Warehouse', 'Apartments', 'Hotel', 'Office',
  'Medical', 'Retail', 'School', 'Airport terminal', 'Café',
  'Convention center', 'Sports complex', 'Parking garage', 'Port',
  null, null, 'Campus facility'
];

// The TDLR scope identifies the use of these filings even when a snapshot
// carries only their project code and facility name.
const verifiedFilings = new Map([
  ['TABS2027008322', 1], // Project Falcon: information technology equipment facility
  ['TABS2026006348', 1], // Equinix DA12-1: construction of a data center
  ['TABS2025019126', 3], // VERVE College Station: apartment building
  ['TABS2026017750', 1], // Project Seafox: hyperscale data center campus
  ['TABS2026014396', 2], // Project Ranger: temperature-controlled distribution
  ['TABS2025016173', 8], // ECISD CTE: career and technical education center
  ['TABS2026003338', 17], // Aplin Center: teaching labs, lecture halls and assembly space
  ['TABS2026012186', 17], // Texas A&M Semiconductor Institute: RELLIS campus research facility
  ['TABS2025016968', 17] // NBU headquarters: operations campus with fleet, training, warehouse and office uses
]);

// Austin Issued Construction Permits (3syk-w9eu). The group can choose
// another lead permit on refresh, so match any verified permit in the group.
const verifiedAustinPermits = new Map([
  ['2025-154146 BP', 3], // Lake View East, master permit 13107658: multifamily building with parking
  ['2026-137243 BP', 11], // Convention Center areas 1–4, master permit 13680625
  ['2026-137244 BP', 11],
  ['2026-137245 BP', 11],
  ['2026-137246 BP', 11]
]);

const matches = [
  [9, /\b(?:sat|dfw|iah|aus)\s+terminal\b|\b(?:airport|airline|aviation|passenger)\s+terminal\b|\bterminal\s+[a-z]\s+concourse\b|\bairport\b.*\b(?:terminal|concourse)\b/i],
  [1, /\bdata[\s-]*cent(?:er|re)s?\b|\bcompute hall\b|^sat14a\b/i],
  [0, /\b(?:golf course|park golf|golf club|driving range)\b/i],
  [10, /\b(?:coffee shop|7\s*brew|dutch bros|starbucks|coffee house)\b/i],
  [2, /\b(?:warehouse|distribution cent(?:er|re)|fulfillment cent(?:er|re))\b/i],
  [3, /\b(?:apartments?|multi[\s-]?family|townhomes?|residences|flats|student housing|student dormitor(?:y|ies))\b/i],
  [4, /\b(?:hotel|motel|hampton inn|residence inn|courtyard by marriott)\b/i],
  [11, /\b(?:convention|exhibition)\s+cent(?:er|re)\b/i],
  [12, /\b(?:sports\s*complex|sportsplex|athletic complex)\b/i],
  [13, /\b(?:parking garage|parking structure)\b/i],
  [14, /\b(?:dock improvements?|(?:marine|cargo) terminal)\b/i],
  [6, /\b(?:hospital|medical|clinic|health cent(?:er|re)|urgent care|cancer cent(?:er|re)|psychiatric cent(?:er|re))\b/i],
  [8, /\b(?:school|academy|elementary|new hs)\b/i],
  [5, /\b(?:office building|office bldg|office park|offices?)\b/i],
  [7, /\b(?:retail|shopping center|grocery|strip center|new store)\b/i]
];

export function projectModel(project) {
  const verified = verifiedFilings.get(project.id);
  if (verified !== undefined) return verified;
  if (project.source === 'city' && project.city === 'Austin') {
    for (const permit of [project.id, ...(project.permits ?? []), ...(project.aliases ?? [])]) {
      const model = verifiedAustinPermits.get(permit?.replace(/^CITY-Austin-/i, '').trim().toUpperCase());
      if (model !== undefined) return model;
    }
  }
  // A veterinary or wildlife facility has no matching human hospital model.
  if (/\b(?:veterinary|veterinarian|animal hospital|sea turtle hospital)\b/i.test(
    [project.name, project.facility].join(' ')
  )) return -1;
  // Trust the title first, then the facility for filings named by address or phase.
  for (const text of [project.name, project.facility]) {
    if (!text) continue;
    const match = matches.find(([, pattern]) => pattern.test(text));
    if (match) return match[0];
  }
  // Use only the leading construction description, since parking, offices
  // and other accessory uses often occur later in the same scope.
  const primaryScope = project.scope?.split(/[,;\n]|\bincluding\b/i)[0]?.trim();
  if (/^(?:the scope of this project includes |this project consists of )?(?:construction of|construct(?:ion)?\b|new\b)/i.test(primaryScope ?? '')) {
    const match = matches.find(([, pattern]) => pattern.test(primaryScope));
    if (match) return match[0];
  }
  // A broad sector like Industrial can describe very different buildings.
  return -1;
}
