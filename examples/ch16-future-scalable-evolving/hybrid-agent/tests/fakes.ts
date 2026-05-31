/**
 * Test doubles for `runHybridAgent`'s three injected collaborators.
 *
 * The orchestrator takes everything via `ctx`, so tests instantiate these
 * fakes and inject them directly — no module mocking required.
 */
import type { AgentSandbox, SandboxExecResult } from "../src/sandbox.ts";
import type { IMcpClient } from "../src/mcp-client.ts";
import type { LlmClient, PlanProposal } from "../src/llm.ts";

export interface FakeSandboxCall {
  command: string;
}
export class FakeSandbox implements AgentSandbox {
  readonly calls: FakeSandboxCall[] = [];
  constructor(
    private readonly result: SandboxExecResult = {
      stdout: "ok",
      stderr: "",
      exitCode: 0,
      tokensUsed: 0,
    },
  ) {}
  shell = {
    exec: async (input: { command: string }): Promise<SandboxExecResult> => {
      this.calls.push({ command: input.command });
      return this.result;
    },
  };
}

export interface FakeMcpCall {
  name: string;
  args: Record<string, unknown>;
}
export class FakeMcpClient implements IMcpClient {
  readonly calls: FakeMcpCall[] = [];
  constructor(private readonly result: unknown = { rows: [] }) {}
  async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    this.calls.push({ name, args });
    return this.result;
  }
  async close(): Promise<void> {
    // no-op
  }
}

export class FakeLlm implements LlmClient {
  readonly calls: Array<{ goal: string; prior?: unknown }> = [];
  private idx = 0;
  constructor(private readonly proposals: PlanProposal[]) {}
  async propose(goal: string, prior?: unknown): Promise<PlanProposal> {
    this.calls.push({ goal, prior });
    const p =
      this.proposals[this.idx] ?? this.proposals[this.proposals.length - 1];
    this.idx++;
    return p ?? { tokensUsed: 0, candidate: {} };
  }
}
