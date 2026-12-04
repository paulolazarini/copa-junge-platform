/* eslint-disable @typescript-eslint/no-explicit-any */
export function makeCapability(cryptoImpl?: any): string;
export function submitSupport(opts: { payload: any; capability: string; files: any[]; deps: any; onStatus?: (m: string) => void }): Promise<any>;
