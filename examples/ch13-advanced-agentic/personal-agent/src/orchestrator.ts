// Ch13 §13.10 orchestrator — the load-bearing component.
//
// One function: `run(msg, deps)`. It implements the §13.10.4 state machine:
//
//   pairing.check
//      ├─ not approved → pairing_required (no LLM call, no FS read)
//      └─ approved → llm.call
//                       ├─ end_turn → result (ok)
//                       └─ tool_use → tool.read_text_file → llm.call (loop)
//                           └─ budget.exceeded at any tick → budget_exceeded
//
// Every transition is wrapped in a telemetry span so Ch14's real OTel swap is
// a 1-line change in `telemetry.ts`.

import { Budget, type BudgetOptions, type BudgetReason } from "./budget.ts";
import type { FsClient } from "./fs-mcp.ts";
import type {
  LlmClient,
  LlmContentBlock,
  LlmMessage,
  LlmTool,
} from "./llm.ts";
import { DEFAULT_MODEL } from "./llm.ts";
import type { PairingManager } from "./pairing.ts";
import { createTelemetry, type Telemetry } from "./telemetry.ts";
import type { AgentResult, ChannelMessage } from "./types.ts";

export interface OrchestratorDeps {
  llm: LlmClient;
  fs: FsClient;
  pairing: PairingManager;
  telemetry?: Telemetry;
  budgetOptions?: BudgetOptions;
  model?: string;
}

const SYSTEM_PROMPT =
  "You are a helpful local personal assistant. The user grants you read-only " +
  "access to a single sandboxed directory through the `read_text_file` tool. " +
  "Refuse to discuss anything outside that directory. Quote file contents " +
  "verbatim when the user asks for them, and cite the file path you read.";

const READ_TEXT_FILE_TOOL: LlmTool = {
  name: "read_text_file",
  description:
    "Read a UTF-8 text file inside the agent's allowed directory. Paths " +
    "outside the allowed directory will be rejected by the sandbox.",
  input_schema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description:
          "Path relative to the allowed directory (e.g. 'notes.md' or 'subdir/file.txt').",
      },
    },
    required: ["path"],
  },
};

function buildInitialMessages(msg: ChannelMessage): LlmMessage[] {
  const userContent: LlmContentBlock[] = [{ type: "text", text: msg.text }];
  if (msg.imageBase64 && msg.imageMime) {
    userContent.push({
      type: "image",
      source: {
        type: "base64",
        media_type: msg.imageMime,
        data: msg.imageBase64,
      },
    });
  }
  return [{ role: "user", content: userContent }];
}

function extractText(content: LlmContentBlock[]): string {
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function budgetReasonDetail(reason: BudgetReason): string {
  switch (reason) {
    case "tokens":
      return "token budget exhausted";
    case "iterations":
      return "iteration budget exhausted";
    case "wallclock":
      return "wall-clock budget exhausted";
  }
}

export async function run(
  msg: ChannelMessage,
  deps: OrchestratorDeps,
): Promise<AgentResult> {
  const telemetry = deps.telemetry ?? createTelemetry();
  const model = deps.model ?? DEFAULT_MODEL;
  const budget = new Budget(deps.budgetOptions);

  // ── §13.10.1 (a): pairing gate. No LLM/FS calls until the sender is approved.
  const approved = await telemetry.span(
    "pairing.check",
    { channel: msg.channel, fromId: msg.fromId },
    () => deps.pairing.isApproved(msg.channel, msg.fromId),
  );
  if (!approved) {
    const code = await telemetry.span(
      "pairing.request",
      { channel: msg.channel, fromId: msg.fromId },
      () => deps.pairing.requestPairing(msg.channel, msg.fromId),
    );
    return {
      ok: false,
      reason: "pairing_required",
      detail: `Pairing required. Run: bun run pair approve ${msg.channel} ${msg.fromId}  (or:  bun run pair approve-code ${code})`,
      trace: telemetry.trace(),
    };
  }

  // ── Build the conversation and run the tool-use loop bounded by `budget`.
  const messages = buildInitialMessages(msg);

  while (true) {
    budget.tick();
    const exceeded = budget.exceeded();
    if (exceeded) {
      return {
        ok: false,
        reason: "budget_exceeded",
        detail: budgetReasonDetail(exceeded),
        trace: telemetry.trace(),
      };
    }

    // ── §13.10.1 (c) (e): LLM call with vision-capable model and budget tracking.
    let response;
    try {
      response = await telemetry.span(
        "llm.call",
        { model, iteration: budget.snapshot().iterationsUsed },
        () =>
          deps.llm.call({
            model,
            system: SYSTEM_PROMPT,
            messages,
            tools: [READ_TEXT_FILE_TOOL],
            maxTokens: 1024,
          }),
      );
    } catch (err) {
      // The provider's message can carry internal detail: keep it in the local log, not the reply.
      console.error("llm.call failed:", err);
      return {
        ok: false,
        reason: "llm_error",
        detail: "The model call failed. Please try again later.",
        trace: telemetry.trace(),
      };
    }

    budget.charge(response.usage);
    messages.push({ role: "assistant", content: response.content });

    const toolUses = response.content.filter(
      (b): b is { type: "tool_use"; id: string; name: string; input: Record<string, unknown> } =>
        b.type === "tool_use",
    );

    // No tool calls → final answer.
    if (toolUses.length === 0) {
      const text = extractText(response.content);
      await telemetry.span("result", { ok: true, length: text.length }, () => undefined);
      return { ok: true, output: text, trace: telemetry.trace() };
    }

    // ── §13.10.1 (b): every tool_use must produce a tool_result; FS reads route
    //    through the MCP server bound to AGENT_HOME (the sandbox boundary).
    const toolResults: LlmContentBlock[] = await Promise.all(
      toolUses.map(async (tu) => {
        if (tu.name !== "read_text_file") {
          return {
            type: "tool_result" as const,
            tool_use_id: tu.id,
            content: `Unknown tool: ${tu.name}`,
            is_error: true,
          };
        }
        const pathArg = typeof tu.input?.path === "string" ? tu.input.path : "";
        try {
          const text = await telemetry.span(
            "tool.read_text_file",
            { path: pathArg },
            () => deps.fs.readTextFile(pathArg),
          );
          return {
            type: "tool_result" as const,
            tool_use_id: tu.id,
            content: text,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return {
            type: "tool_result" as const,
            tool_use_id: tu.id,
            content: `Sandbox rejected read: ${message}`,
            is_error: true,
          };
        }
      }),
    );

    messages.push({ role: "user", content: toolResults });
  }
}
