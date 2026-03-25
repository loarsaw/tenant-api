import dotenv from 'dotenv';

export default async function globalSetup(): Promise<void> {
  dotenv.config();
  console.log('\n[test:setup] Environment loaded');
  console.log(`[test:setup] DATABASE_URL: ${process.env['DATABASE_URL']}`);
  console.log(`[test:setup] REDIS_URL:    ${process.env['REDIS_URL']}`);
  console.log('[test:setup] Global setup complete\n');
}
