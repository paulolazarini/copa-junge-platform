/* eslint-disable @typescript-eslint/no-explicit-any */
export const CJ7_STATS_URLS: { stats: string; demo: string; leo: string };
export const DEFAULT_RANKING_FILTERS: Record<string, any>;
export function cj7RankingRows(dataset: any, leoDataset?: any, filters?: Record<string, any>): any[];
export function loadCj7Ranking(getJson: (u: string) => Promise<any>): Promise<{ dataset: any; leo: any }>;
