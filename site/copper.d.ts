export function marketData(data: {asOf:string; projects:Record<string, unknown>[]}, city:string): {
  locations:[string,number[],string][];
  rows:{ll:number[]|null; month:number; id:string; source:string; a:number}[];
};
