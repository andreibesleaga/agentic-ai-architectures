import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.integration.test.ts"],
    environment: "node",
    globals: false,
    // Integration tests are slow (real API calls); give each 60 s
    testTimeout: 60_000,
  },
});
