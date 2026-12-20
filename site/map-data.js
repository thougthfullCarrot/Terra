export const CENTERS = {
  Dallas: [32.7767, -96.797],
  'Fort Worth': [32.7555, -97.3308],
  Houston: [29.7604, -95.3698],
  Austin: [30.2672, -97.7431],
  'San Antonio': [29.4241, -98.4936],
  'El Paso': [31.7619, -106.485],
  'New Braunfels': [29.703, -98.1245],
  'College Station': [30.628, -96.3344],
  Galveston: [29.3013, -94.7977],
  Lubbock: [33.5779, -101.8552],
  Midland: [31.9973, -102.0779]
};

export function locationNote(project) {
  if (project.awaiting) return 'Details pending from the state: listed by name, number and cost until its TABS page is read.';
  if ((project.lat == null || project.lng == null) && project.location?.method === 'none')
    return `Location unavailable: ${project.location.source.replace(/^Location unavailable: /, '')}. Not shown on the map, not even as a ZIP area, because the filed address itself may be wrong.`;
  if (project.lat == null || project.lng == null) return 'Not on the map: no reliable location for this filing yet.';
  const checked = project.location?.verified && project.location.verified !== 'not recorded' ? ` Checked ${project.location.verified}.` : '';
  if (project.approximate) return `Location not verified: only the ZIP code is known. This filing is listed without a site pin.${checked}`;
  if (project.locatedFrom) return `Site point: the pin is the site's location from a city permit at the same address (${project.locatedFrom}), not the building's own point. Address or parcel level, not building level.${checked}`;
  return project.source === 'city'
    ? `Pin at the city permit's own point (address or parcel level, not the building).${checked}`
    : `Pin at the filing's address, matched by the Census geocoder along the street (address level, not the building).${checked}`;
}
