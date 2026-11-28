export type RateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export function createFixedWindowLimiter(limit: number, windowMs: number) {
  const windows = new Map<string, { startedAt: number; count: number }>();

  return {
    consume(key: string, now = Date.now()): RateLimitDecision {
      const current = windows.get(key);
      if (!current || now - current.startedAt >= windowMs || now < current.startedAt) {
        windows.set(key, { startedAt: now, count: 1 });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      if (current.count >= limit) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - current.startedAt)) / 1_000)),
        };
      }

      current.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}
