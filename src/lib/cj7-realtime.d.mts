/* eslint-disable @typescript-eslint/no-explicit-any */
export function realtimeSocketUrl(url: string, publishableKey: string): string;
export function joinMessage(o: any): any;
export function isChangeMessage(msg: any, table: string): boolean;
export function subscribeTableChanges(o: any): () => void;
