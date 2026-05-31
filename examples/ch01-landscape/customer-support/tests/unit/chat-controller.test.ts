/**
 * Tests for chat controller fixes:
 * - Fix #11: RUN_FINISHED always emitted (even on error)
 * - writer.close() guarded with .catch()
 */
import { describe, it, expect, vi } from "vitest";
import { createChatController } from "@customer-support/adapters";

function createMockWriter() {
  const chunks: string[] = [];
  const encoder = new TextDecoder();
  return {
    chunks,
    writer: {
      write: vi.fn(async (data: Uint8Array) => {
        chunks.push(encoder.decode(data));
      }),
      close: vi.fn(async () => {}),
    } as unknown as WritableStreamDefaultWriter<Uint8Array>,
    getEvents() {
      return chunks
        .flatMap((c) => c.split("\n\n"))
        .filter((l) => l.startsWith("data: "))
        .map((l) => JSON.parse(l.replace("data: ", "")));
    },
  };
}

describe("Chat Controller", () => {
  it("emits RUN_STARTED and RUN_FINISHED on success", async () => {
    const { writer, getEvents } = createMockWriter();
    const controller = createChatController({
      runSupervisor: vi.fn(async () => ({} as any)),
    });

    await controller.handleChat({ message: "hello", clientId: "CLT-001" }, writer);
    const events = getEvents();

    expect(events[0].type).toBe("RUN_STARTED");
    expect(events[events.length - 1].type).toBe("RUN_FINISHED");
  });

  it("emits RUN_FINISHED even when supervisor throws", async () => {
    const { writer, getEvents } = createMockWriter();
    const controller = createChatController({
      runSupervisor: vi.fn(async () => {
        throw new Error("Supervisor exploded");
      }),
    });

    await controller.handleChat({ message: "hello", clientId: "CLT-001" }, writer);
    const events = getEvents();

    // Should have: RUN_STARTED, TEXT_MESSAGE_START, CONTENT (error), END, RUN_FINISHED
    const types = events.map((e: any) => e.type);
    expect(types).toContain("RUN_STARTED");
    expect(types).toContain("RUN_FINISHED");
    expect(types).toContain("TEXT_MESSAGE_CONTENT");

    const errorEvent = events.find(
      (e: any) => e.type === "TEXT_MESSAGE_CONTENT" && e.data.content.includes("Supervisor exploded")
    );
    expect(errorEvent).toBeDefined();

    // RUN_FINISHED must be the last event
    expect(events[events.length - 1].type).toBe("RUN_FINISHED");
  });

  it("calls writer.close() after completion", async () => {
    const { writer } = createMockWriter();
    const controller = createChatController({
      runSupervisor: vi.fn(async () => ({} as any)),
    });

    await controller.handleChat({ message: "hello", clientId: "CLT-001" }, writer);
    expect(writer.close).toHaveBeenCalledOnce();
  });

  it("handles writer.close() failure gracefully", async () => {
    const { writer, getEvents } = createMockWriter();
    (writer.close as any).mockRejectedValueOnce(new Error("already closed"));

    const controller = createChatController({
      runSupervisor: vi.fn(async () => ({} as any)),
    });

    // Should not throw
    await expect(
      controller.handleChat({ message: "hello", clientId: "CLT-001" }, writer)
    ).resolves.toBeUndefined();
  });
});
