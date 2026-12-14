// Types for skyline.js, the 3D development map's block math, for the backend's tests.

export interface SkylineProject {
  id?: string;
  cost?: number | null;
  squareFeet?: number | null;
  lat?: number | null;
  lng?: number | null;
  approximate?: boolean;
  status?: string;
  source?: string;
  start?: string | null;
  end?: string | null;
  [key: string]: unknown;
}

export interface Block<P extends SkylineProject = SkylineProject> {
  project: P;
  lat: number;
  lng: number;
  /** Meters on a side. */
  side: number;
  /** Meters. */
  height: number;
  /** Meters the block was set aside from its filed spot. */
  moved: number;
}

export const HEIGHT_PER_ROOT_MILLION: number;
export const MIN_SIDE: number;
export const MAX_SIDE: number;
export const GAP: number;
/** [dollars, label, meters] */
export const SCALE_STOPS: Array<[number, string, number]>;

export function blockHeight(cost: number | null | undefined): number;
export function blockSide(squareFeet: number | null | undefined, cost?: number | null): number;
export const STAGES: [string, string, string][];
export function stageOf(project: SkylineProject | null | undefined, now?: number): { stage: 0 | 1 | 2 | 3; built: number };
export function isReviewed(project: SkylineProject | null | undefined): boolean;
export function placeBlocks<P extends SkylineProject>(projects: P[]): Block<P>[];
export function footprint(block: Pick<Block, 'lat' | 'lng' | 'side'>): Array<[number, number]>;
export const WIDEN_MAX: number;
export function frameZoom(blocks: Block[], spot: { lat: number; lng: number }, shortSide: number): number;
export function widenAt(zoom: number): number;
export function blockFeatures<P extends SkylineProject>(
  blocks: Block<P>[],
  ids: Set<P> | null,
  colorOf: (project: P) => string,
  widen?: number,
  now?: number
): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id: number;
    properties: { i: number; h: number; color: string; solid: 0 | 1; stage: 0 | 1 | 2 | 3; built: number };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }>;
};
export function densestSpot(blocks: Block[], cell?: number): { lat: number; lng: number } | null;
export const RISE_MS: number;
export function riseAt(k: number): number;
export function newlyShown<P extends SkylineProject>(blocks: Block<P>[], prev: Set<P> | null, next: Set<P> | null): number[];

export function tagBlocks<B extends { project: { cost?: number }; lng: number; lat: number }>(blocks: B[], bounds: [number, number, number, number], n?: number, keep?: B | null): B[];
export function tourStops<B extends { project: { cost?: number } }>(blocks: B[], n?: number): B[];
