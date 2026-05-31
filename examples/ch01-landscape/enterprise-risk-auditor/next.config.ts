import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Prevents the Next.js bundler from trying to bundle LangGraph's
  // Node.js built-in dependencies — required for server-side execution.
  serverExternalPackages: ['@langchain/langgraph', '@langchain/core'],
};

export default nextConfig;
