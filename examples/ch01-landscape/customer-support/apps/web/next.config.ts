import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: [
    "@customer-support/contracts",
    "@customer-support/entities",
    "@customer-support/use-cases",
    "@customer-support/adapters",
    "@customer-support/infrastructure",
  ],
  // Keep native/heavy server-only modules out of the bundle. This also avoids
  // the better-sqlite3 "Critical dependency" bundler warning without a
  // bundler-specific webpack override (Next 16 builds with Turbopack).
  serverExternalPackages: ["better-sqlite3", "@langchain/langgraph"],
};

export default nextConfig;
