// Concierge client — discovers the Vendor's Agent Card, sends an A2A task,
// streams the response over SSE, and ingests the returned Artifact.

import { randomUUID } from "node:crypto";
import type {
  AgentCard,
  Artifact,
  DataPart,
  JsonRpcRequest,
  StreamEvent,
  TextPart,
} from "./types.js";

export interface ConciergeOptions {
  baseUrl: string;
  bearer: string;
  productId: string;
}

export interface ConciergeResult {
  taskId: string;
  artifact: Artifact;
  observedStates: string[];
}

async function fetchAgentCard(baseUrl: string): Promise<AgentCard> {
  const res = await fetch(`${baseUrl}/.well-known/agent-card.json`);
  if (!res.ok) throw new Error(`Agent Card fetch failed: ${res.status}`);
  return (await res.json()) as AgentCard;
}

// Frame an SSE byte stream into successive `data:` payloads.
async function* readSseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const lines = raw.split("\n").filter((l) => l.startsWith("data:"));
      if (lines.length === 0) continue;
      const payload = lines.map((l) => l.slice(5).trimStart()).join("\n");
      yield JSON.parse(payload) as StreamEvent;
    }
  }
}

export async function runConcierge(opts: ConciergeOptions): Promise<ConciergeResult> {
  // 1. Discovery: fetch the Agent Card and pick the JSON-RPC interface.
  const card = await fetchAgentCard(opts.baseUrl);
  const skill = card.skills.find((s) => s.id === "inventory_check");
  if (!skill) throw new Error("Vendor does not expose inventory_check skill");
  const jsonRpcInterface = card.additionalInterfaces.find((i) => i.transport === "JSONRPC");
  if (!jsonRpcInterface) throw new Error("Vendor does not advertise a JSON-RPC interface");

  console.log(`Discovered Agent Card → ${card.name} | Skill: ${skill.id}`);

  // 2. Build the JSON-RPC message/stream request.
  const rpc: JsonRpcRequest = {
    jsonrpc: "2.0",
    id: 1,
    method: "message/stream",
    params: {
      message: {
        messageId: randomUUID(),
        role: "user",
        parts: [
          { kind: "text", text: "Check inventory and lead time for the requested SKU." },
          { kind: "data", data: { productId: opts.productId } },
        ],
      },
    },
  };

  const res = await fetch(jsonRpcInterface.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${opts.bearer}`,
    },
    body: JSON.stringify(rpc),
  });
  if (!res.ok || !res.body) throw new Error(`message/stream failed: ${res.status}`);

  // 3. Consume the SSE stream.
  const observedStates: string[] = [];
  let taskId: string | undefined;
  let artifact: Artifact | undefined;

  for await (const event of readSseEvents(res.body)) {
    if (event.kind === "status-update") {
      taskId ??= event.taskId;
      observedStates.push(event.status.state);
      console.log(`Task ${event.taskId} status: ${event.status.state}`);
    } else if (event.kind === "artifact-update") {
      taskId ??= event.taskId;
      artifact = event.artifact;
      const text = (event.artifact.parts.find((p) => p.kind === "text") as TextPart | undefined)?.text;
      const data = (event.artifact.parts.find((p) => p.kind === "data") as DataPart | undefined)?.data;
      if (text) console.log(`Artifact text: ${text}`);
      if (data) console.log(`Artifact data: ${JSON.stringify(data)}`);
    }
  }

  if (!taskId || !artifact) throw new Error("Stream ended without taskId or artifact");
  return { taskId, artifact, observedStates };
}

// CLI bootstrap.
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const productId = process.argv[2] ?? "SKU-42";
  const baseUrl = process.env.VENDOR_BASE_URL ?? `http://127.0.0.1:${process.env.VENDOR_PORT ?? 8080}`;
  const bearer = process.env.VENDOR_BEARER_TOKEN ?? "dev-token";
  runConcierge({ baseUrl, bearer, productId })
    .then((result) => {
      console.log(`\nDone. Task ${result.taskId} reached terminal state.`);
    })
    .catch((err) => {
      console.error("Concierge failed:", err);
      process.exit(1);
    });
}
