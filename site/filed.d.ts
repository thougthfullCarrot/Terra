// Types for filed.js, the landing hero's public filed-cost totals, for the backend's tests.

export interface FiledProject {
  city?: string;
  cost?: number | null;
  registered?: string | null;
  [key: string]: unknown;
}

export interface FiledCity {
  city: string;
  n: number;
  cost: number;
  /** Filed cost by category key. */
  mix: Record<string, number>;
}

export interface FiledTotals {
  asOf: string;
  since: string;
  months: number;
  n: number;
  cost: number;
  categories: Array<{ key: string; label: string; color: string }>;
  byCity: FiledCity[];
}

export const FILED_MONTHS: number;
export function windowStart(asOf: string, months?: number): string;
export function filedTotals(projects: FiledProject[], asOf: string, months?: number): FiledTotals;
