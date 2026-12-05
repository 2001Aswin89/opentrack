/**
 * Rate limits (LLD-backend 5.4): token buckets kept in memory. State is per instance, so N
 * replicas allow up to N times the limit; the `RateLimiter` interface lets a shared store replace
 * this later. The map is bounded and idle keys are forgotten, so scanning traffic cannot grow it.
 */

export type RateRule = { limit: number; perMs: number };
export type RateResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface RateLimiter {
  take(key: string, rule: RateRule): RateResult;
}

type Bucket = { tokens: number; at: number; limit: number; perMs: number };

export function createTokenBucketLimiter(options: {
  now: () => number;
  maxKeys: number;
  idleMs: number;
}): RateLimiter {
  const buckets = new Map<string, Bucket>();

  function forget(at: number) {
    for (const [key, bucket] of buckets) {
      if (at - bucket.at < options.idleMs) break; // oldest first: the rest are newer
      buckets.delete(key);
    }
    while (buckets.size >= options.maxKeys) {
      const oldest = buckets.keys().next();
      if (oldest.done) break;
      buckets.delete(oldest.value);
    }
  }

  return {
    take(key, rule) {
      const at = options.now();
      const found = buckets.get(key);
      const rate = rule.limit / rule.perMs;
      let tokens = rule.limit;
      if (found) {
        tokens = Math.min(rule.limit, found.tokens + (at - found.at) * rate);
        buckets.delete(key); // re-insert last, so the map stays in order of use
      } else {
        forget(at);
      }
      if (tokens < 1) {
        buckets.set(key, { tokens, at, ...rule });
        return { allowed: false, retryAfterSeconds: Math.ceil((1 - tokens) / rate / 1000) };
      }
      buckets.set(key, { tokens: tokens - 1, at, ...rule });
      return { allowed: true };
    },
  };
}
