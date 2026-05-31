/**
 * LangSmith tracing configuration.
 * Automatically traces LangGraph executions when env vars are set.
 */

export function initTracing(): void {
  if (!process.env.LANGSMITH_API_KEY) {
    console.log("[tracing] LANGSMITH_API_KEY not set — tracing disabled");
    return;
  }

  // LangSmith traces are auto-captured by @langchain/* packages
  // when these env vars are set:
  process.env.LANGCHAIN_TRACING_V2 = "true";
  process.env.LANGCHAIN_API_KEY = process.env.LANGSMITH_API_KEY;
  process.env.LANGCHAIN_PROJECT =
    process.env.LANGSMITH_PROJECT ?? "customer-support";

  console.log(
    `[tracing] LangSmith enabled — project: ${process.env.LANGCHAIN_PROJECT}`
  );
}
