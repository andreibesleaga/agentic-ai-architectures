// Minimal OTel-shaped span emitter. Writes one JSON line per span to stderr
// (stdout is reserved for MCP / CLI traffic). Ch14 swaps this in for the real
// @opentelemetry/sdk-node — the call sites don't change.

import type { Span } from "./types.ts";

export interface Telemetry {
  span<T>(
    name: string,
    attrs: Record<string, unknown>,
    fn: () => Promise<T> | T,
  ): Promise<T>;
  trace(): Span[];
}

export function createTelemetry(): Telemetry {
  const trace: Span[] = [];

  return {
    async span<T>(
      name: string,
      attrs: Record<string, unknown>,
      fn: () => Promise<T> | T,
    ): Promise<T> {
      const start = Date.now();
      try {
        const result = await fn();
        const ms = Date.now() - start;
        const span: Span = { name, attrs, ms };
        trace.push(span);
        emit(span);
        return result;
      } catch (err) {
        const ms = Date.now() - start;
        const error = err instanceof Error ? err.message : String(err);
        const span: Span = { name, attrs: { ...attrs, error }, ms };
        trace.push(span);
        emit(span);
        throw err;
      }
    },
    trace: () => trace.slice(),
  };
}

function emit(span: Span): void {
  // Stderr — stdout carries protocol bytes for MCP and reply text for the CLI.
  process.stderr.write(
    JSON.stringify({ span: span.name, attrs: span.attrs, ms: span.ms }) + "\n",
  );
}
