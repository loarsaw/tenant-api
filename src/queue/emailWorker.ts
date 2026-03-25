import 'dotenv/config';
import { Worker, Job } from 'bullmq';
import { env } from '../config/env';           
import { sendMail } from '../email/mailer';
import { resolveTemplate } from '../email/templates';
import {
  createDeliveryLog,
  markDelivered,
  markFailed,
  markDeadLettered,
} from '../email/deliveryLog';
import { moveToDeadLetter } from './deadLetterQueue';
import type { EmailJobPayload } from './emailQueue';

const MAX_ATTEMPTS = 3;


function getRedisBullMQConnection() {
  const url = new URL(env.REDIS_URL);
  return {
    host:     url.hostname,
    port:     parseInt(url.port || '6379', 10),
    password: url.password || undefined,
    db:       url.pathname ? parseInt(url.pathname.slice(1) || '0', 10) : 0,
  };
}

const worker = new Worker<EmailJobPayload>(
  'email',

  async (job: Job<EmailJobPayload>) => {
    const { type, tenantId, recipient, payload } = job.data;
    const jobId         = job.id ?? `unknown-${Date.now()}`;
    const attemptNumber = (job.attemptsMade ?? 0) + 1;

    console.log(
      `[emailWorker] Processing job ${jobId} | type=${type} | ` +
      `attempt=${attemptNumber}/${MAX_ATTEMPTS} | to=${recipient}`
    );

    const template = resolveTemplate(type, payload);

    await createDeliveryLog({
      jobId,
      tenantId,
      recipient,
      template: type,
      subject:  template.subject,
    });

    const result = await sendMail({
      to:      recipient,
      subject: template.subject,
      html:    template.html,
      text:    template.text,
    });

    await markDelivered({
      jobId,
      previewUrl:   result.previewUrl,
      attemptCount: attemptNumber,
    });

    console.log(
      `[emailWorker] Job ${jobId} delivered successfully.` +
      (result.previewUrl ? ` Preview: ${result.previewUrl}` : '')
    );
  },

  {
    connection:  getRedisBullMQConnection(), 
    concurrency: 5,
  }
);

worker.on('failed', async (job: Job<EmailJobPayload> | undefined, err: Error) => {
  if (!job) return;

  const jobId        = job.id ?? 'unknown';
  const attemptsMade = job.attemptsMade ?? 0;

  console.error(
    `[emailWorker] Job ${jobId} failed (attempt ${attemptsMade}/${MAX_ATTEMPTS}): ${err.message}`
  );

  await markFailed({
    jobId,
    error:        err.message,
    attemptCount: attemptsMade,
  }).catch((logErr: Error) =>
    console.error('[emailWorker] Failed to update delivery log:', logErr.message)
  );

  if (attemptsMade >= MAX_ATTEMPTS) {
    console.error(`[emailWorker] Job ${jobId} exhausted all retries → dead letter queue`);

    await moveToDeadLetter({
      originalJobId: jobId,
      payload:       job.data,
      error:         err.message,
    }).catch((dlqErr: Error) =>
      console.error('[emailWorker] Failed to move to DLQ:', dlqErr.message)
    );

    await markDeadLettered({
      jobId,
      error:        err.message,
      attemptCount: attemptsMade,
    }).catch((logErr: Error) =>
      console.error('[emailWorker] Failed to mark dead_lettered:', logErr.message)
    );
  }
});

worker.on('completed', (job: Job<EmailJobPayload>) => {
  console.log(`[emailWorker] Job ${job.id} completed`);
});

worker.on('error', (err: Error) => {
  console.error('[emailWorker] Worker error:', err.message);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`\n[emailWorker] ${signal} received — shutting down`);
  await worker.close();
  console.log('[emailWorker] Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

console.log('[emailWorker] Worker started — listening for email jobs');