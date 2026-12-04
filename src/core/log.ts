// Whitelisted logger: the whitelist is the enforcement point that keeps personal data out of logs.
export type LogFields = {
  requestId?: string;
  route?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  errorName?: string;
  module?: string;
  event?: string;
  count?: number;
};

const ALLOWED = ["requestId", "route", "method", "status", "durationMs", "errorName", "module", "event", "count"] as const;
const MAX_LEN = 200;

function clip(value: string): string {
  return value.length > MAX_LEN ? value.slice(0, MAX_LEN) + "…" : value;
}

export function log(level: "info" | "warn" | "error", event: string, fields: LogFields = {}): void {
  const safe: Record<string, string | number> = {};
  for (const key of ALLOWED) {
    const v = fields[key];
    if (typeof v === "string") safe[key] = clip(v);
    else if (typeof v === "number" && Number.isFinite(v)) safe[key] = v;
  }
  const line = JSON.stringify({ ...safe, level, event: clip(event), ts: Date.now() });
  console[level](line);
}
