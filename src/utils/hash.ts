import argon2 from 'argon2';
import { env } from '../config/env';

const ARGON2_OPTIONS: argon2.Options = {
  type:         argon2.argon2id,
  memoryCost:   env.ARGON2_MEMORY_COST,
  timeCost:     env.ARGON2_TIME_COST,
  parallelism:  env.ARGON2_PARALLELISM,
};

export async function hashApiKey(rawKey: string): Promise<string> {
  return argon2.hash(rawKey, ARGON2_OPTIONS);
}

export async function verifyApiKey(rawKey: string, hash: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, rawKey);
  } catch {
    return false;
  }
}
