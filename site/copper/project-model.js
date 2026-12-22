// Indices match the Copper GLB filenames and the map's illustration renderer.
export const modelNames = [
  'Golf', 'Data center', 'Warehouse', 'Apartments', 'Hotel', 'Office',
  'Medical', 'Retail', 'School', 'Airport terminal', 'Café'
];

const matches = [
  [9, /\b(?:sat|dfw|iah|aus)\s+terminal\b|\b(?:airport|airline|aviation|passenger)\s+terminal\b|\bterminal\s+[a-z]\s+concourse\b|\bairport\b.*\b(?:terminal|concourse)\b/i],
  [1, /\bdata[\s-]*cent(?:er|re)s?\b|\bcompute hall\b|^sat14a\b/i],
  [0, /\b(?:golf course|park golf|golf club|driving range)\b/i],
  [10, /\b(?:coffee shop|7\s*brew|dutch bros|starbucks|coffee house)\b/i],
  [2, /\b(?:warehouse|distribution cent(?:er|re)|fulfillment cent(?:er|re))\b/i],
  [3, /\b(?:apartments?|multi[\s-]?family|townhomes?|residences|flats)\b/i],
  [4, /\b(?:hotel|motel|hampton inn|residence inn|courtyard by marriott)\b/i],
  [6, /\b(?:hospital|medical|clinic|health cent(?:er|re)|urgent care)\b/i],
  [8, /\b(?:school|academy|elementary|new hs)\b/i],
  [5, /\b(?:office building|office bldg|office park|offices?)\b/i],
  [7, /\b(?:retail|shopping center|grocery|strip center|new store)\b/i]
];

export function projectModel(project) {
  // Trust the title first, then the facility for filings named by address or phase.
  for (const text of [project.name, project.facility]) {
    if (!text) continue;
    const match = matches.find(([, pattern]) => pattern.test(text));
    if (match) return match[0];
  }
  // A broad sector like Industrial can describe very different buildings.
  return -1;
}
