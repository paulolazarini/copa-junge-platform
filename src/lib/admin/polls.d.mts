/* eslint-disable @typescript-eslint/no-explicit-any */
export function fetchPollsList(apiKey: string, edition: string, fetchImpl?: typeof fetch): Promise<any[]>;
export function fetchParticipation(apiKey: string, pollId: string, edition: string, fetchImpl?: typeof fetch): Promise<any>;
export function closePoll(apiKey: string, pollId: string, fetchImpl?: typeof fetch): Promise<any>;
export function filterVoters(list: any[], query: string): any[];
export function potCounts(players: any[]): Record<string | number, number>;
