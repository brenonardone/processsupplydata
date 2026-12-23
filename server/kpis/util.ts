export function round(n: number | null | undefined, digits = 4): number | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function sum(nums: (number | null | undefined)[]): number {
  return nums.reduce((acc: number, v) => acc + (v ?? 0), 0);
}

export function mean(nums: (number | null | undefined)[]): number | null {
  const valid = nums.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
  if (valid.length === 0) return null;
  return sum(valid) / valid.length;
}

export function median(nums: (number | null | undefined)[]): number | null {
  const valid = nums.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

/** Percentil por interpolação linear (mesmo método default do numpy/pandas). */
export function percentile(nums: (number | null | undefined)[], p: number): number | null {
  const valid = nums.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];
  const idx = p * (valid.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return valid[lo];
  return valid[lo] + (valid[hi] - valid[lo]) * (idx - lo);
}

export function countBy<T>(items: T[], keyFn: (item: T) => string | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const k = keyFn(item);
    if (k === null) continue;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

export function groupBy<T>(items: T[], keyFn: (item: T) => string | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = keyFn(item);
    if (k === null) continue;
    const arr = out.get(k);
    if (arr) arr.push(item);
    else out.set(k, [item]);
  }
  return out;
}

export function topN<T>(entries: [string, number][], n: number): { key: string; value: number }[] {
  return [...entries].sort((a, b) => b[1] - a[1]).slice(0, n).map(([key, value]) => ({ key, value }));
}

export function dailySeries(dates: (string | Date | null)[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of dates) {
    if (!d) continue;
    const key = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export interface DateRange {
  inicio?: string;
  fim?: string;
}

export function dateFilterSql(column: string, range: DateRange): { clause: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  if (range.inicio) { parts.push(`${column} >= ?`); params.push(range.inicio); }
  if (range.fim) { parts.push(`${column} <= ?`); params.push(range.fim); }
  return { clause: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}
