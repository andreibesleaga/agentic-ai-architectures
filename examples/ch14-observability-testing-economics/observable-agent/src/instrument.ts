/**
 * Ch14 §14.9 — OTel + OpenLLMetry init.
 *
 * Loaded first by src/index.ts before any other import so that the OpenAI /
 * Anthropic SDKs get auto-instrumented by Traceloop on construction.
 *
 * Default exporter: ConsoleSpanExporter — zero-setup demo on stdout.
 * Override: set OTEL_EXPORTER_OTLP_ENDPOINT to any OTLP/HTTP receiver
 * (Langfuse, Phoenix, Jaeger, Datadog, ...) per §14.3.
 *
 * Privacy default per §14.2.3: prompt / response bodies are NOT captured.
 */
import { ConsoleSpanExporter } from "@opentelemetry/sdk-trace-base";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import * as traceloop from "@traceloop/node-server-sdk";

if (
  process.env.OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT === undefined
) {
  process.env.OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT = "false";
}

const exporter = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
  ? new OTLPTraceExporter({ url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT })
  : new ConsoleSpanExporter();

traceloop.initialize({
  appName: "ch14-observable-agent",
  exporter,
  // Without these two, Traceloop tries to ship spans to api.traceloop.com
  // and to fetch prompts from its registry. The chapter explicitly wants a
  // zero-cloud-dependency local default.
  disableBatch: true,
  traceloopSyncEnabled: false,
  silenceInitializationMessage: true,
});
