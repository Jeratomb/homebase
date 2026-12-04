export type Runner = (target: "--local" | "--remote", sql: string) => string;
export type Io = { out: (s: string) => void; err: (s: string) => void };
export function safeEmail(raw: string): string;
export function parseArgs(argv: string[]): { positional: string[]; target: "--local" | "--remote" };
export function wranglerRunner(target: "--local" | "--remote", sql: string): string;
export function parseResults(stdout: string): Array<{ results?: Array<Record<string, unknown>>; meta?: { changes?: number } }>;
export const defaultIo: Io;
