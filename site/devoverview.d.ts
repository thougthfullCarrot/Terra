export function metroCounts<T extends { city: string }>(
  data: { metros?: { city: string; filings?: number; complete?: boolean }[]; projects?: T[] },
  cities: string[]
): { city: string; filings: number; listed: T[]; useListed: boolean }[];
