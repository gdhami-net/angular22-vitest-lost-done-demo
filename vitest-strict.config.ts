import { defineConfig } from 'vitest/config';

// Linked from angular.json (test, configuration "strict") through runnerConfig.
export default defineConfig({
  test: {
    expect: { requireAssertions: true },
  },
});
