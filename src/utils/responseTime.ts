interface TimingEntry {
  durationMs: number;
  timestamp:  number;  
}

const WINDOW_MS   = 60_000;  
const MAX_ENTRIES = 10_000;  

const entries: TimingEntry[] = [];
export function recordResponseTime(durationMs: number): void {
  const now = Date.now();

  
  pruneOldEntries(now);

  entries.push({ durationMs, timestamp: now });

  
  if (entries.length > MAX_ENTRIES) {
    entries.shift();
  }
}

export function getAverageResponseTime(): number | null {
  const now = Date.now();
  pruneOldEntries(now);

  if (entries.length === 0) return null;

  const total = entries.reduce((sum, e) => sum + e.durationMs, 0);
  return Math.round(total / entries.length);
}

export function getRequestCount(): number {
  pruneOldEntries(Date.now());
  return entries.length;
}

function pruneOldEntries(now: number): void {
  const cutoff = now - WINDOW_MS;
  
  let i = 0;
  while (i < entries.length && entries[i]!.timestamp < cutoff) {
    i++;
  }
  if (i > 0) entries.splice(0, i);
}
