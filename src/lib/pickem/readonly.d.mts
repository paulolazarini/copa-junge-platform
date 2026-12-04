/* eslint-disable @typescript-eslint/no-explicit-any */
export const ROUNDS: number[];
export const CJ7_PICKEM_DEADLINE: string;
export function isAllGroupLocked(fantasyRounds?: any, now?: number): boolean;
export function nextOpenRound(fantasyRounds?: any, now?: number): number | null;
export function playoffSeedsFrom(settings: any): string[] | null;
export function roundViews(opts: any): any[];
export function maskPublicPicks(picks: any, opts?: any): any;
export function isPickMasked(matchId: string, opts?: any): boolean;
export function publicRankingRows(entries: any[], opts: any): any[];
export function entryDetails(value: any, opts: any): any;
export function projection(picks: any, opts?: any): any;
