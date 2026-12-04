/* eslint-disable @typescript-eslint/no-explicit-any */
export type RankingSource = 'canonical' | 'cj7-partial' | 'auxiliary' | 'sample' | 'unverified';
export function classifyRankingSource(input?: { scoutOk?: boolean; scout?: any; consolidatedOk?: boolean; consolidated?: any; hub?: any }): RankingSource;
export function getTier(pr: number): { name: string; class: string };
export function playersFromScout(s: any, c?: any): any[];
export function playersFromHub(h: any): any[];
export function sortPlayers(p: any[], k: string, d: string): any[];
export function filterPlayers(p: any[], f?: any): any[];
export function sparkBars(h: any[]): { height: number; best: boolean; rating: number }[] | null;
