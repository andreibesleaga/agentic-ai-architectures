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
  serverExternalPackages: ["better-sqlite3", "@langchain/langgraph"],
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Suppress "Critical dependency" warning for better-sqlite3 (native module)
      config.ignoreWarnings = [
        ...(config.ignoreWarnings ?? []),
        { module: /better-sqlite3/ },
      ];
    }
    return config;
  },
};

export default nextConfig;
