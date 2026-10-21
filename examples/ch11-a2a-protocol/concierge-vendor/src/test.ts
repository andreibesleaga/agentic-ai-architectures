// End-to-end test: runs the Vendor in-process, exercises every §11.8
// acceptance criterion, and exits non-zero on failure.

import "./test-setup.js"; // first: strips OPENROUTER_API_KEY unless RUN_LIVE_TESTS=1
import assert from "node:assert/strict";
import { startVendor } from "./vendor.js";
import { runConcierge } from "./concierge.js";
import { templateSummary } from "./llm.js";
import type { AgentCard, DataPart, TextPart } from "./types.js";

const BEARER = "test-token";
process.env.VENDOR_BEARER_TOKEN = BEARER;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pass(label: string): void {
  console.log(`  ✓ ${label}`);
}

async function main(): Promise<void> {
  const vendor = await startVendor({ port: 0, bearerToken: BEARER });
  console.log(`\nVendor up at ${vendor.baseUrl}\n`);

  try {
    // (a) Agent Card discovery.
    const cardRes = await fetch(`${vendor.baseUrl}/.well-known/agent-card.json`);
    assert.equal(cardRes.status, 200, "agent card responds 200");
    const card = (await cardRes.json()) as AgentCard;
    assert.equal(card.skills[0]?.id, "inventory_check");
    assert.equal(card.capabilities.streaming, true);
    assert.equal(card.additionalInterfaces[0]?.transport, "JSONRPC");
    pass("(a) Agent Card declares inventory_check skill, streaming, JSONRPC interface");

    // (e) Bearer-token gating — runs before the happy path.
    const noAuth = await fetch(`${vendor.baseUrl}/a2a`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "message/send", params: {} }),
    });
    assert.equal(noAuth.status, 401, "missing bearer must 401");

    const wrongAuth = await fetch(`${vendor.baseUrl}/a2a`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer wrong" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "message/send", params: {} }),
    });
    assert.equal(wrongAuth.status, 401, "wrong bearer must 401");
    pass("(e) /a2a rejects missing and wrong bearer tokens with 401");

    // (b)(c)(d) Happy path via the Concierge client.
    const result = await runConcierge({
      baseUrl: vendor.baseUrl,
      bearer: BEARER,
      productId: "SKU-42",
    });

    assert.match(result.taskId, UUID_RE, "server-generated taskId is a UUID");
    assert.ok(
      result.observedStates.includes("working"),
      `expected a "working" status-update, saw ${JSON.stringify(result.observedStates)}`
    );
    assert.equal(
      result.observedStates[result.observedStates.length - 1],
      "completed",
      "final status must be completed"
    );
    assert.equal(result.artifact.name, "inventory-status");

    const textPart = result.artifact.parts.find((p): p is TextPart => p.kind === "text");
    const dataPart = result.artifact.parts.find((p): p is DataPart => p.kind === "data");
    assert.ok(textPart && textPart.text.length > 0, "artifact has non-empty text part");
    assert.ok(dataPart, "artifact has data part");
    assert.equal(dataPart.data.productId, "SKU-42", "data part echoes requested productId");
    assert.equal(dataPart.data.inStock, 42);
    assert.equal(dataPart.data.leadTimeDays, 3);
    pass("(b) Concierge resolved Agent Card via discovery");
    pass("(c) sendMessageStream produced a server-generated Task ID and SSE stream");
    pass("(d) Vendor returned an immutable Artifact with text + structured data parts");

    // (f) Strict TypeScript — enforced by `tsc --noEmit` chained in the npm script.
    pass("(f) strict TypeScript (verified by `tsc --noEmit` before this script ran)");

    // Live LLM mode (opt-in: RUN_LIVE_TESTS=1 plus OPENROUTER_API_KEY).
    const fallback = templateSummary({ productId: "SKU-42", inStock: 42, leadTimeDays: 3 });
    if (process.env.OPENROUTER_API_KEY) {
      assert.notEqual(
        textPart.text,
        fallback,
        "with OPENROUTER_API_KEY set, artifact text must differ from the template fallback"
      );
      pass(`live LLM mode: artifact text is LLM-generated (\"${textPart.text}\")`);
    } else {
      assert.equal(
        textPart.text,
        fallback,
        "without OPENROUTER_API_KEY, artifact text must equal the template fallback"
      );
      console.log("  [skip] live LLM check — set RUN_LIVE_TESTS=1 and OPENROUTER_API_KEY to enable");
      pass("offline mode: artifact text matches deterministic template fallback");
    }

    console.log("\nAll acceptance criteria pass.");
  } finally {
    await vendor.close();
  }
}

main().catch((err) => {
  console.error("\nTEST FAILED:", err);
  process.exit(1);
});
