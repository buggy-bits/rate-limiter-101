import { Request, Response, NextFunction } from "express";
import { createClient, RedisClientType } from "redis";
import { RateLimiterOptions, RateLimitResult, TokenBucketState } from "../types";



export function RateLimiter(options: RateLimiterOptions) {
  const {
    maxTokens,
    refillRate,
    refillInterval,
    store,
    redisUrl,
    keyExpiry = 3600,
  } = options;

  // Validate required options
  if (maxTokens <= 0 || refillRate <= 0 || refillInterval <= 0) {
    throw new Error("maxTokens, refillRate, and refillInterval must be positive numbers");
  }

  if (store === "redis" && !redisUrl) {
    throw new Error("redisUrl is required when using Redis store");
  }

  // Inmemory fallback store
  const memoryStore = new Map<string, TokenBucketState>();
  
  let redisClient: RedisClientType | null = null;
  let redisAvailable = false;
  let redisInitialized = false;

  // Initialize Redis connection 
  const initializeRedis = async () => {
    if (store !== "redis" || redisInitialized || !redisUrl) return;
    
    try {

      redisClient = createClient({ url: redisUrl });
      
      redisClient.on("error", (err: Error) => {
        console.error("Redis connection error:", err.message);
        redisAvailable = false;
        throw err;
      });

      redisClient.on("disconnect", () => {
        console.warn("Redis disconnected, falling back to in-memory store");
        redisAvailable = false;
      });

      redisClient.on("reconnecting", () => {
        console.info("Redis reconnecting...");
      });

      redisClient.on("connect", () => {
        console.info("Redis connected successfully");
        redisAvailable = true;
      });

      await redisClient.connect();
      redisAvailable = true;
      redisInitialized = true;
    } catch (error) {
      console.error("Failed to initialize Redis:", error);
      redisAvailable = false;
      redisClient = null;
    }
  };

  // Initialize Redis if needed (non-blocking)
  if (store === "redis") {
    initializeRedis().catch(() => {
      console.warn("Redis initialization failed, will use in-memory store");
    });
  }

  // Clean up expired entries from memory store
  const cleanupMemoryStore = (now: number) => {
    const keysToDelete: string[] = [];
    
    for (const [key, state] of memoryStore.entries()) {
      if (state.expiresAt < now) {
        keysToDelete.push(key);
      }
    }
    
    keysToDelete.forEach(key => memoryStore.delete(key));
  };

  // Calculate token bucket state
  const calculateTokens = (
    existingTokens: number,
    lastRefill: number,
    now: number
  ): { tokens: number; lastRefill: number } => {
    const timePassed = now - lastRefill;
    const tokensToAdd = Math.floor(timePassed / refillInterval) * refillRate;
    const newTokens = Math.min(existingTokens + tokensToAdd, maxTokens);
    
    // Only update lastRefill if we actually added tokens
    const newLastRefill = tokensToAdd > 0 ? now : lastRefill;
    
    return { tokens: newTokens, lastRefill: newLastRefill };
  };

  // Memory store implementation
  const useMemoryStore = (key: string, now: number): RateLimitResult => {
    // Periodic cleanup (every ~100 requests)
    if (Math.random() < 0.01) {
      cleanupMemoryStore(now);
    }

    const existing = memoryStore.get(key);
    let currentTokens: number;
    let lastRefill: number;

    if (!existing || existing.expiresAt < now) {
      // Initialize new bucket
      currentTokens = maxTokens;
      lastRefill = now;
    } else {
      const calculated = calculateTokens(existing.tokens, existing.lastRefill, now);
      currentTokens = calculated.tokens;
      lastRefill = calculated.lastRefill;
    }

    // Try to consume a token
    const canConsume = currentTokens > 0;
    if (canConsume) {
      currentTokens -= 1;
    }

    // Update memory store
    memoryStore.set(key, {
      tokens: currentTokens,
      lastRefill,
      expiresAt: now + keyExpiry * 1000,
    });

    const retryAfter = canConsume ? undefined : Math.ceil(refillInterval / 1000);

    return { canConsume, currentTokens, lastRefill, retryAfter };
  };

  // Redis store implementation with atomic operations
  const useRedisStore = async (key: string, now: number): Promise<RateLimitResult> => {
    const redisKey = `rate_limit:${key}`;
    
    try {
      // Use a Lua script for atomic operations
      const luaScript = `
        local key = KEYS[1]
        local maxTokens = tonumber(ARGV[1])
        local refillRate = tonumber(ARGV[2])
        local refillInterval = tonumber(ARGV[3])
        local now = tonumber(ARGV[4])
        local keyExpiry = tonumber(ARGV[5])
        
        -- Get current state
        local state = redis.call('HMGET', key, 'tokens', 'lastRefill')
        local currentTokens = tonumber(state[1]) or maxTokens
        local lastRefill = tonumber(state[2]) or now
        
        -- Calculate tokens to add
        local timePassed = now - lastRefill
        local tokensToAdd = math.floor(timePassed / refillInterval) * refillRate
        local newTokens = math.min(currentTokens + tokensToAdd, maxTokens)
        local newLastRefill = tokensToAdd > 0 and now or lastRefill
        
        -- Try to consume a token
        local canConsume = newTokens > 0
        if canConsume then
          newTokens = newTokens - 1
        end
        
        -- Update state
        redis.call('HMSET', key, 'tokens', newTokens, 'lastRefill', newLastRefill)
        redis.call('EXPIRE', key, keyExpiry)
        
        return {canConsume and 1 or 0, newTokens, newLastRefill}
      `;

      const result = await redisClient!.eval(luaScript, {
        keys: [redisKey],
        arguments: [
          maxTokens.toString(),
          refillRate.toString(),
          refillInterval.toString(),
          now.toString(),
          keyExpiry.toString(),
        ],
      }) as [number, number, number];

      const [canConsumeNum, currentTokens, lastRefill] = result;
      const canConsume = canConsumeNum === 1;
      const retryAfter = canConsume ? undefined : Math.ceil(refillInterval / 1000);

      return { canConsume, currentTokens, lastRefill, retryAfter };
    } catch (error) {
      console.error("Redis operation failed:", error);
      // Fallback to memory store
      redisAvailable = false;
      throw error;
    }
  };

  // Set rate limit headers
  const setRateLimitHeaders = (
    res: Response,
    currentTokens: number,
    lastRefill: number,
    retryAfter?: number
  ) => {
    res.setHeader("X-RateLimit-Limit", maxTokens.toString());
    res.setHeader("X-RateLimit-Remaining", currentTokens.toString());
    res.setHeader(
      "X-RateLimit-Reset",
      Math.ceil((lastRefill + refillInterval) / 1000).toString()
    );
    
    if (retryAfter) {
      res.setHeader("Retry-After", retryAfter.toString());
    }
  };

  // Main middleware function
  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const clientKey = req.ip || "unknown";
      const now = Date.now();

      let result: RateLimitResult;

      // Determine which store to use
      const shouldUseRedis = store === "redis" && redisAvailable && redisClient;

      if (shouldUseRedis) {
        try {
          result = await useRedisStore(clientKey, now);
        } catch (error) {
          // Fallback to memory store on Redis error
          console.warn("Redis store failed, falling back to memory store");
          result = useMemoryStore(clientKey, now);
        }
      } else {
        result = useMemoryStore(clientKey, now);
      }

      // Set response headers
      setRateLimitHeaders(res, result.currentTokens, result.lastRefill, result.retryAfter);

      if (result.canConsume) {
        return next();
      } else {
        res.status(429).json({
          error: "Too many requests",
          message: "Rate limit exceeded. Please try again later.",
          retryAfter: result.retryAfter,
        });
      }
    } catch (error) {
      // Ultimate fallback - log error and allow request through
      console.error("Rate limiter encountered unexpected error:", error);
      
      // Set conservative headers
      res.setHeader("X-RateLimit-Limit", maxTokens.toString());
      res.setHeader("X-RateLimit-Remaining", "0");
      
      return next();
    }
  };
}
