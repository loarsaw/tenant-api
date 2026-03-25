import { Queue } from 'bullmq';
import { env } from '../config/env';           

export type EmailJobType = 'userInvited' | 'apiKeyRotated' | 'rateLimitWarning';

export interface EmailJobPayload {
  type:      EmailJobType;
  tenantId:  string;
  recipient: string;
  payload:   Record<string, unknown>;
}


function getRedisBullMQConnection() {
  const url = new URL(env.REDIS_URL);
  return {
    host:     url.hostname,
    port:     parseInt(url.port || '6379', 10),
    password: url.password || undefined,
    db:       url.pathname ? parseInt(url.pathname.slice(1) || '0', 10) : 0,
  };
}

export const emailQueue = new Queue<EmailJobPayload>('email', {
  connection: getRedisBullMQConnection(),      
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type:  'exponential',
      delay: 5_000,
    },
    removeOnComplete: { count: 100 },
    removeOnFail:     { count: 500 },
  },
});

export async function enqueueEmail(params: EmailJobPayload) {
  const jobId = `${params.type}-${params.tenantId}-${Date.now()}`;
  return emailQueue.add(params.type, params, { jobId });
}

export async function enqueueUserInvited(params: {
  tenantId:      string;
  inviteeEmail:  string;
  inviteeName:   string;
  tenantName:    string;
  inviterName:   string;
  role:          string;
}) {
  return enqueueEmail({
    type:      'userInvited',
    tenantId:  params.tenantId,
    recipient: params.inviteeEmail,
    payload: {
      inviteeName:  params.inviteeName,
      inviteeEmail: params.inviteeEmail,
      tenantName:   params.tenantName,
      inviterName:  params.inviterName,
      role:         params.role,
    },
  });
}

export async function enqueueApiKeyRotated(params: {
  tenantId:      string;
  ownerEmail:    string;
  ownerName:     string;
  tenantName:    string;
  keyPrefix:     string;
  oldKeyId:      string;
  expiresAt:     string;
  rotatedByName: string;
  rotatedAt:     string;
}) {
  return enqueueEmail({
    type:      'apiKeyRotated',
    tenantId:  params.tenantId,
    recipient: params.ownerEmail,
    payload: {
      ownerName:     params.ownerName,
      ownerEmail:    params.ownerEmail,
      tenantName:    params.tenantName,
      keyPrefix:     params.keyPrefix,
      oldKeyId:      params.oldKeyId,
      expiresAt:     params.expiresAt,
      rotatedByName: params.rotatedByName,
      rotatedAt:     params.rotatedAt,
    },
  });
}

export async function enqueueRateLimitWarning(params: {
  tenantId:     string;
  ownerEmail:   string;
  ownerName:    string;
  tenantName:   string;
  currentCount: number;
  limit:        number;
  percentage:   number;
  resetAt:      string;
}) {
  return enqueueEmail({
    type:      'rateLimitWarning',
    tenantId:  params.tenantId,
    recipient: params.ownerEmail,
    payload: {
      ownerName:    params.ownerName,
      tenantName:   params.tenantName,
      currentCount: params.currentCount,
      limit:        params.limit,
      percentage:   params.percentage,
      resetAt:      params.resetAt,
    },
  });
}