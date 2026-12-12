export function heightAt(zoom: number): number;
export const CRANE_MIN_HEIGHT: number;
export interface LineFeature {
  geometry: { coordinates: number[][][] };
  properties: { h: number; built?: number; color: string; i: number; stage?: number };
}
export interface Crane { x: number; y: number; top: number; hook: number; jib: number; seed: number }
export function stageLines(features: LineFeature[], stage: number | null, toMerc: (p: number[]) => number[], upm: number, origin: number[]): { lines: Float32Array; cranes: Crane[] };
export function craneLines(cranes: Crane[], t: number): Float32Array;
export function stageLinesLayer(ml: unknown, options?: { id?: string; heightScale?: () => number; reduced?: boolean }): unknown;
