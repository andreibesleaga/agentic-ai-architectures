import Anthropic from "@anthropic-ai/sdk";
import { loadCheckpoint, saveCheckpoint } from "./checkpoint.js";
import { WEB_SEARCH_TOOL, WebSearchInput, webSearch } from "./tools.js";

// Namespace-style access — SDK 0.51.0 exposes message types via `Anthropic.Messages.*`
// rather than the deep subpath `@anthropic-ai/sdk/resources/messages.js`, whose
// re-export at `./messages/index.js` is missing from the installed tarball.
type ToolUseBlock = Anthropic.Messages.ToolUseBlock;
type ContentBlock = Anthropic.Messages.ContentBlock;
type TextBlock = Anthropic.Messages.TextBlock;

export const MAX_ITER = 6;
const MODEL = process.env.MODEL ?? "claude-sonnet-4-6";

// Exported for testing — tests pass a mock client instead of hitting the real API.
export let client = new Anthropic();
export function _setClient(c: Anthropic) {
  client = c;
}

function log(tag: string, body: string) {
  const ts = new Date().toISOString().substring(11, 19);
  console.log(`[${ts}] ${tag.padEnd(12)} ${body}`);
}

/**
 * Runs the autonomous ReAct research loop.
 */
export async function runLoop(
  threadId: string,
  userGoal: string
): Promise<string> {
  const state = loadCheckpoint(threadId);

  if (state.messages.length === 0) {
    state.messages.push({ role: "user", content: userGoal });
    log("USER", userGoal);
  } else {
    log("RESUME", `thread=${threadId} iter=${state.iter}`);
    const last = state.messages.at(-1);
    if (last?.role === "assistant") {
      const content = Array.isArray(last.content) ? last.content : [];
      const hasPendingToolUse = content.some((b: { type: string }) => b.type === "tool_use");
      if (!hasPendingToolUse) {
        const text = content
          .filter((b: { type: string }) => b.type === "text")
          .map((b: any) => (b as { type: "text"; text: string }).text)
          .join("\n");
        log("CACHED", `returning completed answer from checkpoint`);
        return text;
      }
    }
  }

  while (state.iter < MAX_ITER) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      tools: [WEB_SEARCH_TOOL],
      messages: state.messages,
    });

    state.messages.push({ role: "assistant", content: response.content });

    const toolUses = response.content.filter(
      (b: ContentBlock) => b.type === "tool_use",
    ) as ToolUseBlock[];

    if (toolUses.length === 0) {
      const text = response.content
        .filter((b: ContentBlock) => b.type === "text")
        .map((b: ContentBlock) => (b as TextBlock).text)
        .join("\n");
      log("ANSWER", text.slice(0, 120) + (text.length > 120 ? "..." : ""));
      saveCheckpoint(state);
      return text;
    }

    const toolResults = await Promise.all(
      toolUses.map(async (toolUse: ToolUseBlock) => {
        log("THOUGHT", `tool: ${toolUse.name}  args: ${JSON.stringify(toolUse.input)}`);
        const args = WebSearchInput.parse(toolUse.input);
        const observation = await webSearch(args);
        log("OBSERVE", observation.slice(0, 100) + (observation.length > 100 ? "..." : ""));
        return {
          type: "tool_result" as const,
          tool_use_id: toolUse.id,
          content: observation,
        };
      })
    );

    state.messages.push({ role: "user", content: toolResults });

    state.iter += 1;
    saveCheckpoint(state);
  }

  log("CEILING", `max iterations (${MAX_ITER}) reached; requesting best-effort answer`);
  const final = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    messages: [
      ...state.messages,
      {
        role: "user",
        content:
          "You have reached the iteration limit. Please give the best answer you can with the information gathered so far.",
      },
    ],
  });

  const text = final.content
    .filter((b: ContentBlock) => b.type === "text")
    .map((b: ContentBlock) => (b as TextBlock).text)
    .join("\n");

  state.messages.push({ role: "assistant", content: final.content });
  saveCheckpoint(state);
  log("ANSWER", text.slice(0, 120) + (text.length > 120 ? "..." : ""));
  return text;
}
