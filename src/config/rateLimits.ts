export interface EndpointLimitConfig {
  limit:       number;
  windowMs:    number;
  description: string;
}

export const ENDPOINT_LIMITS: Record<string, EndpointLimitConfig> = {
  // User management
  'POST /users/invite':        { limit: 20,  windowMs: 60_000, description: 'User invite' },
  'PATCH /users/:userId/role': { limit: 30,  windowMs: 60_000, description: 'Role change' },
  'DELETE /users/:userId':     { limit: 20,  windowMs: 60_000, description: 'User deactivation' },

  // API key operations — intentionally restrictive
  'POST /api-keys':            { limit: 10,  windowMs: 60_000, description: 'Key creation' },
  'POST /api-keys/rotate':     { limit: 10,  windowMs: 60_000, description: 'Key rotation' },
  'DELETE /api-keys/:keyId':   { limit: 10,  windowMs: 60_000, description: 'Key revocation' },

  // Read endpoints — more generous
  'GET /users':                { limit: 200, windowMs: 60_000, description: 'List users' },
  'GET /users/:userId':        { limit: 200, windowMs: 60_000, description: 'Get user' },
  'GET /api-keys':             { limit: 100, windowMs: 60_000, description: 'List keys' },

  // Audit — expensive queries  - UD
  'GET /audit':                { limit: 60,  windowMs: 60_000, description: 'Audit log query' },
  'GET /audit/verify':         { limit: 10,  windowMs: 60_000, description: 'Audit verification' },
};

// Global tier
export const GLOBAL_LIMIT  = 1000;
export const GLOBAL_WINDOW = 60_000;

// Burst tier
export const BURST_LIMIT  = 50;
export const BURST_WINDOW = 5_000;
