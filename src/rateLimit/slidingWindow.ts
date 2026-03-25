import { v4 as uuidv4 } from 'uuid';
import redis from '../config/redis';

export interface SlidingWindowResult {
  allowed:        boolean;
  limit:          number;
  current:        number;
  remaining:      number;
  resetAt:        number;
  resetInSeconds: number;
}

const SLIDING_WINDOW_SCRIPT = `
local key        = KEYS[1]
local now        = tonumber(ARGV[1])
local windowMs   = tonumber(ARGV[2])
local limit      = tonumber(ARGV[3])
local requestId  = ARGV[4]
local windowStart = now - windowMs

redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)

local current = redis.call('ZCARD', key)

if current >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldestScore = 0
  if oldest and #oldest > 0 then
    oldestScore = tonumber(oldest[2])
  end
  return { current, oldestScore, 0 }
end

redis.call('ZADD', key, now, requestId)
redis.call('PEXPIRE', key, windowMs)

local newCount = current + 1
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local oldestScore = now
if oldest and #oldest > 0 then
  oldestScore = tonumber(oldest[2])
end

return { newCount, oldestScore, 1 }
`;

export async function slidingWindow(
  key:      string,
  limit:    number,
  windowMs: number
): Promise<SlidingWindowResult> {
  const now       = Date.now();
  const requestId = uuidv4();

  const raw = await redis.eval(
    SLIDING_WINDOW_SCRIPT,
    1,
    key,
    String(now),
    String(windowMs),
    String(limit),
    requestId
  ) as [number, number, number];

  const [current, oldestScore, wasAdded] = raw;

  const allowed        = wasAdded === 1;
  const remaining      = Math.max(0, limit - current);
  const oldestMs       = oldestScore > 0 ? oldestScore : now;
  const resetMs        = oldestMs + windowMs;
  const resetAt        = Math.ceil(resetMs / 1000);
  const resetInSeconds = Math.max(0, Math.ceil((resetMs - now) / 1000));

  return { allowed, limit, current, remaining, resetAt, resetInSeconds };
}