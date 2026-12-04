/* eslint-disable @typescript-eslint/no-explicit-any */
export const FILTERS: [string, string][];
export function statusLabel(s: string): string;
export function cellState(item: any, raffle: any, selected: Set<number>, userId?: string): string;
export function visibleNumbers(n: any[], onlyFree: boolean, selected: Set<number>): any[];
export function parseManualNumbers(s: string): number[];
export function createPayload(f: any, imageUrl?: string | null): any;
export const EDIT_FIELDS: string[];
export function editPayload(f: any): any;
