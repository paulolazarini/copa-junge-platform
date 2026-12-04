/* eslint-disable @typescript-eslint/no-explicit-any */
export const ELIMINATED_TEAMS: Set<string>;
export function isTeamEliminated(team: any): boolean;
export const AREAS: string[];
export const PUBLIC_AREAS: Set<string>;
export const STATUS_LABEL: Record<string, string>;
export function marketOpen(state: any, now: number): boolean;
export function rosterValid(roster: any[]): boolean;
export function filterMarket(players: any[], f?: any): any[];
export function marketTeams(players: any[]): string[];
export function ratingMinForGain(price: number | string | null, maintenance: number | string | null): number | null;
export const PITCH: [number, string][];
export const LINEUP: { idx: number; pos: string; short: string }[];
export function slotBudget(balance: number | string | null, filledCount: number): { filled: number; openSlots: number; perSlot: number | null };
export const rpcArgs: { create(u: string): [string, any]; trade(p: string, a: string): [string, any]; captain(p: string): [string, any]; admin(o: any): [string, any] };
