import { Response } from 'express';
import { ThreeTierResult } from './tierChecker';

export function setRateLimitHeaders(
  res:   Response,
  tiers: ThreeTierResult
): void {
  const g = tiers.global;

  
  res.setHeader('X-RateLimit-Limit',     g.limit);
  res.setHeader('X-RateLimit-Remaining', g.remaining);
  res.setHeader('X-RateLimit-Reset',     g.resetAt);  

  
  res.setHeader('X-RateLimit-Burst-Limit',     tiers.burst.limit);
  res.setHeader('X-RateLimit-Burst-Remaining', tiers.burst.remaining);
  res.setHeader('X-RateLimit-Burst-Reset',     tiers.burst.resetAt);

  if (tiers.endpoint) {
    res.setHeader('X-RateLimit-Endpoint-Limit',     tiers.endpoint.limit);
    res.setHeader('X-RateLimit-Endpoint-Remaining', tiers.endpoint.remaining);
    res.setHeader('X-RateLimit-Endpoint-Reset',     tiers.endpoint.resetAt);
  }
}