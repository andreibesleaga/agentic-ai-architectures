/**
 * Ch16 §16.7 — sandbox abstraction.
 *
 * The manuscript snippet calls `ctx.sandbox.shell.exec({ command })` against
 * the `@agent-infra/sandbox` SDK on top of `kubernetes-sigs/agent-sandbox`
 * CRDs (SandboxClaim / SandboxTemplate / SandboxWarmPool). We model that as
 * a typed `AgentSandbox` interface with two implementations:
 *
 *   - `LocalSandbox`   — child_process.exec inside a per-run tmpdir. No real
 *                        isolation; the default so the demo runs on any laptop.
 *
 *   - `KubernetesSandbox` — invokes `kubectl exec` against a Pod claimed from
 *                        the warm pool. Used when K8S_SANDBOX=1 is set. This
 *                        is intentionally a thin shim over `kubectl` so the
 *                        demo does not depend on @agent-infra/sandbox being
 *                        published; the production swap is one constructor.
 */
import { exec as execCb, execFile as execFileCb } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";

const exec = promisify(execCb);
const execFile = promisify(execFileCb);

export interface SandboxExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  /** Tokens consumed by this step — sandboxes themselves don't burn tokens, but the orchestrator's budget meter expects the field. */
  tokensUsed?: number;
}

export interface AgentSandbox {
  shell: {
    exec(input: { command: string }): Promise<SandboxExecResult>;
  };
  /** Optional teardown — only meaningful for the local impl. */
  close?: () => Promise<void>;
}

/**
 * Local impl: child_process.exec inside a per-run tmpdir. Each command runs
 * with its CWD set to the tmpdir; no isolation beyond what the OS gives you.
 * Production deployments must use `KubernetesSandbox` for real isolation
 * (this is what §16.7 is about).
 */
export class LocalSandbox implements AgentSandbox {
  private dir: string | null = null;

  shell = {
    exec: async (input: { command: string }): Promise<SandboxExecResult> => {
      if (!this.dir) {
        this.dir = await fs.mkdtemp(path.join(os.tmpdir(), "hybrid-agent-"));
      }
      try {
        const { stdout, stderr } = await exec(input.command, {
          cwd: this.dir,
          timeout: 15_000,
          maxBuffer: 1024 * 1024,
        });
        return { stdout, stderr, exitCode: 0, tokensUsed: 0 };
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; code?: number };
        return {
          stdout: e.stdout ?? "",
          stderr: e.stderr ?? String(err),
          exitCode: e.code ?? 1,
          tokensUsed: 0,
        };
      }
    },
  };

  async close(): Promise<void> {
    if (this.dir) {
      await fs.rm(this.dir, { recursive: true, force: true });
      this.dir = null;
    }
  }
}

/**
 * Kubernetes impl: shells out to `kubectl exec` against a pod selected from
 * `app=sandbox` in the current context. Intentionally minimal — production
 * builds swap in the `@agent-infra/sandbox` SDK which adds SandboxClaim
 * lifecycle and warm-pool selection. Both expose the same `shell.exec`
 * surface, so the orchestrator is unchanged.
 */
export class KubernetesSandbox implements AgentSandbox {
  constructor(
    private readonly namespace: string = "default",
    private readonly labelSelector: string = "app=sandbox",
  ) {}

  private async pickPod(): Promise<string> {
    // Argv array via execFile — no host shell, so a hostile namespace/selector
    // value can never be interpreted by /bin/sh on the orchestrator host.
    const { stdout } = await execFile("kubectl", [
      "get",
      "pods",
      "-n",
      this.namespace,
      "-l",
      this.labelSelector,
      "-o",
      "jsonpath={.items[0].metadata.name}",
    ]);
    const name = stdout.replace(/^'|'$/g, "").trim();
    if (!name) {
      throw new Error(
        `No sandbox pod available (namespace=${this.namespace} selector=${this.labelSelector}).`,
      );
    }
    return name;
  }

  shell = {
    exec: async (input: { command: string }): Promise<SandboxExecResult> => {
      const pod = await this.pickPod();
      try {
        // Constraint: execFile with an argv array runs NO host shell, so `$(...)`,
        // backticks and $VAR in input.command cannot expand on the orchestrator
        // host — this closes the host-shell escape. The command is still handed
        // as one literal argument to the pod's own /bin/sh, which is the
        // intended sandbox boundary (the payload executes inside the pod).
        const { stdout, stderr } = await execFile(
          "kubectl",
          ["exec", "-n", this.namespace, pod, "--", "/bin/sh", "-c", input.command],
          { timeout: 30_000, maxBuffer: 1024 * 1024 },
        );
        return { stdout, stderr, exitCode: 0, tokensUsed: 0 };
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; code?: number };
        return {
          stdout: e.stdout ?? "",
          stderr: e.stderr ?? String(err),
          exitCode: e.code ?? 1,
          tokensUsed: 0,
        };
      }
    },
  };
}
