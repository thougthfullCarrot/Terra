// Types for home.js, so the backend's tests can import it under strict mode.
export function countLabel(n: number | null | undefined, noun: string, suffix?: string): string;
export function homeDate(now?: Date): string;
export function pickMetro(homeCity: string | null | undefined, byCity: { city: string }[] | null | undefined): string;
export const BIG_METROS: string[];
export function metroChoices(byCity: { city: string }[] | null | undefined, picked: string, count?: number): string[];
export function timeAgo(iso: string | null | undefined, now?: Date): string;
export function daysSince(iso: string | null | undefined, now?: Date): number | null;
export function shortMoney(v: number | null | undefined): string;
export interface HomeItem {
  kind: 'filing' | 'role' | 'news';
  at: string;
  title: string;
  meta: string;
  value: string;
  ref: unknown;
  here?: boolean;
}
export function homeFeed(
  input: { projects?: any[]; jobs?: any[]; headlines?: any[]; metro?: string; labelOf?: (p: any) => string },
  limit?: number
): HomeItem[];
export function rolesFor<J extends { city?: string; postedAt?: string; matchScore?: number }>(jobs: J[] | null | undefined, metro: string, count?: number): J[];
export function perDay(dates: (string | null | undefined)[], days?: number, now?: Date): number[];
export function skylineBlocks(
  projects: any[] | null | undefined,
  metro: string,
  colorOf: (p: any) => string,
  count?: number
): { x: number; y: number; h: number; s: number; color: string; project: any }[];
export const VISIT_GAP: number;
export function nextVisit(stored: { last?: unknown; at?: unknown } | null | undefined, now?: number): { last: number | null; at: number };
export function sinceLabel(last: number | null | undefined, now?: number): string;
export function newSince(input: {
  projects?: any[];
  jobs?: { postedAt?: string }[];
  headlines?: { publishedAt?: string }[];
  metro?: string;
  last?: number | null;
  now?: number;
}): { filings: number; filedCost: number; roles: number; headlines: number; from: number };
export function slotDay(k: number, days?: number, now?: Date): string;
