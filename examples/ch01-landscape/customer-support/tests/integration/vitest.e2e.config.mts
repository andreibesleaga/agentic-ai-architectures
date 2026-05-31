import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    root: path.resolve(__dirname, "../.."),
    include: ["tests/integration/e2e-*.test.ts"],
    environment: "node",
    globals: true,
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      "@customer-support/contracts": path.resolve(
        __dirname,
        "../../packages/contracts/src"
      ),
      "@customer-support/entities": path.resolve(
        __dirname,
        "../../packages/entities/src"
      ),
      "@customer-support/use-cases": path.resolve(
        __dirname,
        "../../packages/use-cases/src"
      ),
      "@customer-support/adapters": path.resolve(
        __dirname,
        "../../packages/adapters/src"
      ),
      "@customer-support/infrastructure": path.resolve(
        __dirname,
        "../../packages/infrastructure/src"
      ),
    },
  },
});
