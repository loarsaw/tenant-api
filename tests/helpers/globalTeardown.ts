export default async function globalTeardown(): Promise<void> {
  console.log('\n[test:teardown] Global teardown complete');
}
