import { defineConfig } from 'vitest/config';

// Opt-in tests against the real Quran Foundation API. Requires server/.env with QF credentials.
export default defineConfig({
  test: { include: ['test/live/**/*.test.ts'], testTimeout: 20_000 },
});
