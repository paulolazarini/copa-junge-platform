/* eslint-disable @typescript-eslint/no-explicit-any */
export const PLAYOFF_RELEASE_NOT_BEFORE: number;
export function seedsOf(settings: any): string[] | null;
export function allGroupLocked(fr: any, now: number): boolean;
export function playoffsReleased(ctx: any): boolean;
export function playoffLockTime(settings: any): number;
export function playoffsLocked(ctx: any): boolean;
export function stageLocked(stage: string, ctx: any): boolean;
export function initialEditState(): any;
export function restoreWithPending(userId: string, savedPicks: any, ctx: any): any;
export function applyPick(state: any, p: any, ctx: any): any;
export function moveTie(state: any, m: any, ctx: any, stage?: string): any;
export function stageErrors(stage: string, picks: any, ctx: any): any[];
export function savePayload(stage: string, picks: any): any;
export function savePickemStage(state: any, stage: string, ctx: any, client: any, username: string): Promise<any>;
export function pendingTieOrderMessage(state: any, ctx: any): string;
export function validateSeedPublish(seeds: string[], settings: any, now: number): string;
export function publishSeeds(seeds: string[], settings: any, client: any): Promise<any>;
