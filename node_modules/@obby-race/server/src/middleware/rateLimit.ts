import type { Request, Response, NextFunction } from 'express';

/**
 * Simple sliding-window in-memory rate limiter for authentication endpoints.
 */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many authentication attempts. Please try again shortly.',
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
