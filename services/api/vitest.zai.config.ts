/**
 * Vitest config for real Z.ai integration tests.
 *
 * Run with: pnpm --filter @glm-command/api test:zai
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/zai-integration.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 30_000,
  },
});
