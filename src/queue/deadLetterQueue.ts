import { Queue } from 'bullmq';
import redis from '../config/redis';
import type { EmailJobPayload } from './emailQueue';

export const deadLetterQueue = new Queue<EmailJobPayload & { originalError: string }>(
  'email:dead-letter',
  {
    connection: redis,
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
    `dlq:${params.payload.type}`,
    {
      ...params.payload,
      originalError: params.error,
    },
    {
      jobId: `dlq:${params.originalJobId}`,
    }
  );

  console.error(
    `[deadLetter] Job ${params.originalJobId} (${params.payload.type}) ` +
    `moved to dead letter queue. Error: ${params.error}`
  );
}