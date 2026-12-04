/* eslint-disable @typescript-eslint/no-explicit-any */
export const ACTIVE_MAPS: { id: string; name: string; short: string }[];
export const TF_SHORT: Record<string, string>;
export const TF_LONG: Record<string, string>;
export function minMatches(tf: string): number;
export function statsOf(p: any, tf: string): any;
export function provOf(p: any, tf: string): any;
export function totalDisputed(p: any, tf: string): number;
export function filterPlayers(list: any[], o: { query?: string; pote?: string; arch?: string; map?: string; sort?: string; tf?: string }): any[];
export function kpis(list: any[], tf: string): { avgRating: string; avgAdr: string; bargain: string };
export function mapStatus(m: any, tf: string): "strong" | "weak" | "balanced" | "neutral";
export function teamAnalysis(selected: any[], tf: string): any;
export function skills(s: any): { name: string; score: number; desc: string; color: string }[];
export function radarPoints(scores: number[], cx?: number, cy?: number, r?: number): [string, string][];
