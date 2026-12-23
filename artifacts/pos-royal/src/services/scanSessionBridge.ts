export interface ScanSessionStats {
  count: number;
  total: number;
}

let currentStats: ScanSessionStats = { count: 0, total: 0 };
const listeners = new Set<(stats: ScanSessionStats) => void>();
let commitHandler: (() => void) | null = null;

export function publishScanStats(stats: ScanSessionStats) {
  currentStats = stats;
  listeners.forEach((listener) => listener(stats));
}

export function subscribeScanStats(listener: (stats: ScanSessionStats) => void) {
  listeners.add(listener);
  listener(currentStats);
  return () => {
    listeners.delete(listener);
  };
}

export function getScanStats(): ScanSessionStats {
  return currentStats;
}

export function registerScanCommit(handler: () => void) {
  commitHandler = handler;
}

export function invokeScanCommit() {
  commitHandler?.();
}
