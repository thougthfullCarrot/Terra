export function compactCount(n: number): string;
export function compactCost(n: number): string;
export function metroCounts(data: unknown, cities: string[]): { city: string; filings: number; listed: unknown[] }[];
export function overviewRows(
  data: { projects?: unknown[]; asOf?: string } | null | undefined,
  cities: string[]
): { rows: { city: string; n: number; cost: number }[]; n: number; cost: number; since: string; asOf: string };
export function towerHeight(value: number, peak: number): number;
export function devOverview(opts: { data: unknown; cities: string[]; onCity: (city: string) => void; compareHref?: string }): HTMLElement;
