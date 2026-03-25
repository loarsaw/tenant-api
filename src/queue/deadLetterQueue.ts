
import { Queue } from 'bullmq';
import { env } from '../config/env';
import type { EmailJobPayload } from './emailQueue';


function getRedisBullMQConnection() {
  const url = new URL(env.REDIS_URL);
  return {
    host:     url.hostname,
    port:     parseInt(url.port || '6379', 10),
    password: url.password || undefined,
    db:       url.pathname ? parseInt(url.pathname.slice(1) || '0', 10) : 0,
  };
}

export const deadLetterQueue = new Queue<EmailJobPayload & { originalError: string }>(
  'email-dead-letter',   
  
  {
    connection: getRedisBullMQConnection(),
    defaultJobOptions: {
      removeOnComplete: false,
      removeOnFail:     false,
    },
  }
);

export async function moveToDeadLetter(params: {
  originalJobId: string;
  payload:       EmailJobPayload;
  error:         string;
}): Promise<void> {
  await deadLetterQueue.add(
    `dlq-${params.payload.type}`,   
    {
      ...params.payload,
      originalError: params.error,
    },
    {
      jobId: `dlq-${params.originalJobId}`,
    }
  );

  console.error(
    `[deadLetter] Job ${params.originalJobId} (${params.payload.type}) ` +
    `moved to dead letter queue. Error: ${params.error}`
  );
}