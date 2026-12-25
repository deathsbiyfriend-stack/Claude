type Bucket = { count: number; resetAt: number };
const globalForLimits = globalThis as unknown as { rateBuckets?: Map<string, Bucket> };
const buckets = (globalForLimits.rateBuckets ??= new Map());

export const clearTokens = (key: string) => void buckets.delete(key);

/**
 * Fixed-window limiter held in memory. That is enough for the single server process this app
 * runs as. Move it to Redis if you ever run more than one instance.
 */
export function takeToken(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}
