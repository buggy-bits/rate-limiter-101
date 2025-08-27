export interface RateLimiterOptions {
  maxTokens: number;
  refillRate: number;
  refillInterval: number;
  store: "memory" | "redis";
  redisUrl?: string;
  keyExpiry?: number; // in seconds, default to 3600 (1 hour)
}

export interface TokenBucketState {
  tokens: number;
  lastRefill: number;
  expiresAt: number;
}

export interface RateLimitResult {
  canConsume: boolean;
  currentTokens: number;
  lastRefill: number;
  retryAfter?: number;
}