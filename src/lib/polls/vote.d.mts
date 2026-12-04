/* eslint-disable @typescript-eslint/no-explicit-any */
export const SUPABASE_URL: string;
export const SUPABASE_ANON_KEY: string;
export function fetchPoll(id: string, token?: string | null, f?: any): Promise<{ status: number; body: any }>;
export function submitVote(id: string, optionId: string, token: string, f?: any): Promise<{ status: number; body: any }>;
export function formatRemainingTime(d: string, now?: number): string;
export function submitState(o: any): { hidden: boolean; disabled?: boolean; label?: string };
