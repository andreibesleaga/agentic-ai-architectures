import { z } from "zod";

// ACI boundary: Zod schema enforces shape before any execution
export const WebSearchInput = z.object({ query: z.string().min(3) });
export type WebSearchInput = z.infer<typeof WebSearchInput>;

// Anthropic tool definition consumed by the messages.create call
export const WEB_SEARCH_TOOL = {
  name: "web_search",
  description:
    "Search the web for a short factual answer. Use a specific, focused query.",
  input_schema: {
    type: "object" as const,
    properties: {
      query: {
        type: "string",
        description: "The search query (3+ characters).",
      },
    },
    required: ["query"],
  },
};

// Stand-in for a real search API (Tavily, Brave, Exa, etc.).
// Replace this function body to wire in a real provider.
export async function webSearch(input: WebSearchInput): Promise<string> {
  // Simulate network latency so the example feels realistic
  await new Promise((r) => setTimeout(r, 120));
  return (
    `[web_search result for "${input.query}"]\n` +
    `Source: https://example.com/search?q=${encodeURIComponent(input.query)}\n` +
    `Summary: This is a synthetic result. In a real deployment, replace ` +
    `webSearch() with a call to Tavily, Brave Search, or Exa and return ` +
    `the snippet + URL here. The agent will cite whatever you return.`
  );
}
