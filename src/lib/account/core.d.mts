/* eslint-disable @typescript-eslint/no-explicit-any */
export const FACEIT_QUERY_KEYS: string[];
export function faceitParamMessage(q: URLSearchParams): { message: string; tone: string } | null;
export function otpErrorMessage(e: any): string;
export function profileErrorMessage(e: any): string;
export function safeSteamAvatar(v: any): string;
export function safeFaceitAvatar(v: any): string;
export function needsSteamLookup(url: string, old: any): boolean;
export function buildProfileMetadata(old: any, f: { username: string; steamUsername: string; steamUrl: string }, steam: any): any;
export function parseAuthCallback(hash: string, search: string): any;
export function describeMarketing(row: any): string;
