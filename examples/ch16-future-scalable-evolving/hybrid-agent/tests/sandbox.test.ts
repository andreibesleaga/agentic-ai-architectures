/**
 * Ch16 §16.7 — KubernetesSandbox host-shell-escape regression test.
 *
 * GHSA-style host escape: a command containing `$(...)`, backticks or $VAR
 * must NEVER be interpreted by a shell on the orchestrator host. The fix runs
 * `kubectl exec` via child_process.execFile with an argv array (no host shell),
 * so the payload reaches kubectl as ONE literal argument and only the pod's own
 * /bin/sh ever sees it. This test locks that in by mocking node:child_process
 * (re-attaching promisify.custom so `promisify(execFile)` returns our stub) and
 * asserting: the payload arrives as a single literal argv element, and the
 * shell-string `exec` is never called.
 */
import { describe, it, expect, beforeEach, mock } from "bun:test";
import { promisify } from "node:util";

interface RecordedCall {
  file: string;
  args: string[];
  options?: unknown;
}

const execFileCalls: RecordedCall[] = [];
let execCalled = false;

// The stub `promisify(execFileCb)` will resolve to, via the promisify.custom hook.
const execFileCustom = async (
  file: string,
  args: string[],
  options?: unknown,
): Promise<{ stdout: string; stderr: string }> => {
  execFileCalls.push({ file, args, options });
  // pickPod() issues `kubectl get pods ...` first; hand it a pod name.
  if (args[0] === "get") {
    return { stdout: "sandbox-pod-1", stderr: "" };
  }
  return { stdout: "ok", stderr: "" };
};

// Callback-form execFile: node's promisify prefers the [promisify.custom] impl,
// so attach our async stub there. The bare function should never be invoked.
const execFileCb = () => {
  throw new Error("execFile callback form must not be used");
};
(execFileCb as unknown as Record<symbol, unknown>)[promisify.custom] =
  execFileCustom;

// Shell-string exec: must never be called by KubernetesSandbox.
const execCb = () => {
  throw new Error("exec callback form must not be used");
};
(execCb as unknown as Record<symbol, unknown>)[promisify.custom] = async () => {
  execCalled = true;
  return { stdout: "", stderr: "" };
};

mock.module("node:child_process", () => ({
  exec: execCb,
  execFile: execFileCb,
}));

// Import AFTER the module mock is registered.
const { KubernetesSandbox } = await import("../src/sandbox.ts");

beforeEach(() => {
  execFileCalls.length = 0;
  execCalled = false;
});

describe("KubernetesSandbox — host-shell escape is closed", () => {
  it("passes a $(...) payload to execFile as one literal argv element", async () => {
    const sandbox = new KubernetesSandbox("default", "app=sandbox");
    const payload = "echo hi; $(touch /tmp/pwned) `id` $HOME";

    const result = await sandbox.shell.exec({ command: payload });

    expect(result.exitCode).toBe(0);
    // Two execFile calls: pickPod (get pods) then the exec.
    const execCall = execFileCalls.find((c) => c.args[0] === "exec");
    expect(execCall).toBeDefined();
    expect(execCall!.file).toBe("kubectl");
    // The command is the last argv element, byte-for-byte the payload — not
    // spliced into a shell string, not split on spaces or `;`.
    expect(execCall!.args).toEqual([
      "exec",
      "-n",
      "default",
      "sandbox-pod-1",
      "--",
      "/bin/sh",
      "-c",
      payload,
    ]);
    expect(execCall!.args[execCall!.args.length - 1]).toBe(payload);
  });

  it("never invokes the shell-string exec()", async () => {
    const sandbox = new KubernetesSandbox();
    await sandbox.shell.exec({ command: "`rm -rf /`" });
    expect(execCalled).toBe(false);
  });

  it("hardens pickPod's `kubectl get pods` with an argv array too", async () => {
    const sandbox = new KubernetesSandbox("ns-x", "app=sbx");
    await sandbox.shell.exec({ command: "ls" });
    const getCall = execFileCalls.find((c) => c.args[0] === "get");
    expect(getCall).toBeDefined();
    expect(getCall!.file).toBe("kubectl");
    // namespace/selector are discrete argv elements, never shell-interpolated.
    expect(getCall!.args).toContain("ns-x");
    expect(getCall!.args).toContain("app=sbx");
  });
});
