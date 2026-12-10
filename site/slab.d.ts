// Types for slab.js, the landing hero's Texas slab math, for the backend's tests.

export const SLAB_MAX_HEIGHT: number;
export const SLAB_SIDE: number;
export const SLAB_MIN_HEIGHT: number;

export interface SlabColumn {
  city: string;
  /** Open roles. */
  n: number;
  x: number;
  y: number;
  /** Map units. */
  height: number;
}

export function slabColumns(totals: Map<string, number>, spot: (city: string) => [number, number] | null): SlabColumn[];
export function apart<C extends { x: number; y: number }>(cols: C[], gap?: number): C[];
