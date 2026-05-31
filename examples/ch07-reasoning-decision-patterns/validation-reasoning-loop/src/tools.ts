// Mock toolset for the demo. Each tool has a simple deterministic implementation
// so the loop can show a complete execute → reflect cycle without external services.

import type { Step } from "./loop.ts";

export async function dispatch(step: Step): Promise<unknown> {
  switch (step.tool) {
    case "search": {
      const q = String((step.args as { query?: unknown }).query ?? "");
      return { tool: "search", query: q, hits: ["doc-A", "doc-B"] };
    }
    case "validate-evidence": {
      return { tool: "validate-evidence", ok: true, citations: step.evidence };
    }
    case "draft": {
      const topic = String((step.args as { topic?: unknown }).topic ?? "untitled");
      return { tool: "draft", topic, words: 120 };
    }
    case "execute": {
      const target = String((step.args as { target?: unknown }).target ?? "");
      return { tool: "execute", target, status: "applied" };
    }
    case "boom": {
      // For testing the error-capture path.
      throw new Error("intentional failure");
    }
    default:
      throw new Error(`unknown tool: ${step.tool}`);
  }
}

export const REQUIRED_TOOLS = ["search", "validate-evidence"] as const;
