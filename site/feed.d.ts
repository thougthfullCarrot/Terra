// Types for feed.js, so the backend's tests can import it under strict mode.

export interface Job {
  id: string;
  role: string;
  firm: string;
  city: string;
  sector: string;
  kind: string;
  pay: string | null;
  postedAt: string;
  deadline: string | null;
  desc: string;
  reqs: string[];
  applyUrl: string;
  /** Resume match score, 0-100, set by the page for a signed-in user with a resume. */
  matchScore?: number;
  via?: 'Adzuna' | 'USAJOBS' | null;
}

export interface FilterState {
  q?: string;
  city?: string;
  firm?: string;
  kind?: string;
  sector?: string;
  /** A Title Decoder family key (career.js TITLE_GUIDE). */
  role?: string;
  saved?: boolean;
  savedIds?: ReadonlySet<string>;
  /** Only the jobs in bestIds: best matches for the visitor's resume. */
  best?: boolean;
  bestIds?: ReadonlySet<string>;
}

export interface QueryState {
  q: string;
  city: string;
  firm: string;
  kind: string;
  sector: string;
  sort: 'newest' | 'deadline' | 'match';
  saved: boolean;
  best: boolean;
  /** The job whose detail panel is open, so a link can share one posting. */
  job: string;
  /** A Title Decoder family key; '' when absent or unknown. */
  role: string;
}

export const CLEAR_FILTERS: Readonly<{ q: ''; city: ''; firm: ''; kind: ''; sector: ''; role: ''; saved: false; best: false }>;
export const FILTERS: readonly ['city', 'firm', 'kind', 'sector'];
export const SORTS: readonly ['newest', 'deadline', 'match'];

export function daysBetween(from: Date, to: Date): number;
export function facet<T extends Job>(jobs: T[], field: keyof Job, always?: string[]): { value: string; count: number }[];
export function filterJobs<T extends Job>(jobs: T[], state?: FilterState): T[];
export function sortJobs<T extends Job>(jobs: T[], sort?: string): T[];
export function isNew(postedAt: string, now?: Date): boolean;
export function initials(name: string): string;
export function parseSaved(text: string | null): Set<string>;
export function toggleSaved(saved: ReadonlySet<string>, id: string): Set<string>;
export function postedLabel(postedAt: string, now?: Date): string;
export function deadlineLabel(deadline: string | null, now?: Date): { text: string; urgent: boolean } | null;
export function updatedLabel(generatedAt: string, now?: Date): string;
export function safeUrl(url: string): string | null;
export function readQuery(search: string): QueryState;
export function writeQuery(state: Partial<QueryState>): string;
export const CHECK_HOURS: number;
export function checkedLabel(job: { via?: string | null; retained?: boolean; verifiedAt?: string } | null | undefined, now?: Date): string;
export function checkedNote(job: { firm?: string } | null | undefined): string;
