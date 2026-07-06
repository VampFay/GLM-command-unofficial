/**
 * Vitest config for Postgres integration tests.
 *
 * These tests require a live Postgres + DATABASE_URL. They are kept
 * separate from the default vitest config so the regular `pnpm test`
 * stays hermetic.
 *
 * Run with: pnpm --filter @glm-command/api test:integration
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/postgres-integration.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
