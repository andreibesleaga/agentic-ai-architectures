/**
 * Security regression test for `KubernetesSandbox.shell.exec`.
 *
 * HIGH-severity finding: the old implementation built one interpolated
 * string (`kubectl exec ... -- /bin/sh -c ${JSON.stringify(input.command)}`)
 * and ran it through `promisify(child_process.exec)`, which parses that
 * whole string with the HOST's `/bin/sh -c`. Even though `JSON.stringify`
 * correctly quoted `input.command` as a single argument for the pod's
 * *inner* shell, the HOST shell got to expand `$()`, backticks, `$VAR`, etc.
 * in `input.command` first — a crafted command could escape the pod and run
 * on the machine hosting the orchestrator.
 *
 * The fix routes every `kubectl` invocation through `execFile` with an argv
 * array (see src/sandbox.ts). `execFile` never spawns a shell to parse its
 * argument list, so this test spies directly on `node:child_process` (the
 * real system boundary — no test-only seam added to production code) and
 * asserts:
 *   1. `execFile` is invoked with `input.command` as ONE literal, unmodified
 *      argv element (not substring-concatenated into a larger string).
 *   2. The string-based `exec` (the one that runs its argument through a
 *      host shell) is never invoked at all.
 *
 * Against the OLD vulnerable code, assertion (1) fails outright — the old
 * code never calls `execFile`, only `exec` — which is exactly the
 * argv-vs-string distinction this test exists to catch.
 */
import { describe, it, expect, mock, beforeEach } from "bun:test";
import { promisify } from "node:util";
import * as realCp from "node:child_process";

type Call = { file: string; args: string[] };

const execFileCalls: Call[] = [];
const execStringCalls: string[] = [];

/** Re-attach Node's real `util.promisify.custom` shim so `promisify(fn)`
 * resolves to `{ stdout, stderr }` exactly like the genuine
 * `child_process.exec`/`execFile` do — the point of this test is the argv
 * vs. shell-string distinction, not re-deriving promisify semantics. */
function withNodeStylePromisify<F extends (...args: any[]) => void>(fn: F): F {
  (fn as any)[promisify.custom] = (...args: unknown[]) =>
    new Promise((resolve, reject) => {
      fn(
        ...(args as []),
        (
          err: (Error & { stdout?: string; stderr?: string }) | null,
          stdout: string,
          stderr: string,
        ) => {
          if (err) {
            err.stdout = stdout;
            err.stderr = stderr;
            reject(err);
          } else {
            resolve({ stdout, stderr });
          }
        },
      );
    });
  return fn;
}

mock.module("node:child_process", () => ({
  ...realCp,
  exec: withNodeStylePromisify((cmd: string, ...rest: unknown[]) => {
    execStringCalls.push(cmd);
    const cb = rest[rest.length - 1] as (
      err: null,
      stdout: string,
      stderr: string,
    ) => void;
    if (typeof cb === "function") cb(null, "", "");
  }),
  execFile: withNodeStylePromisify(
    (file: string, args: string[], ...rest: unknown[]) => {
      execFileCalls.push({ file, args });
      const cb = rest[rest.length - 1] as (
        err: null,
        stdout: string,
        stderr: string,
      ) => void;
      // Fake a pod name for the `get pods` call; empty stdout otherwise.
      const stdout = args[0] === "get" ? "sandbox-pod-abc123" : "ok\n";
      if (typeof cb === "function") cb(null, stdout, "");
    },
  ),
}));

const { KubernetesSandbox } = await import("../src/sandbox.ts");

beforeEach(() => {
  execFileCalls.length = 0;
  execStringCalls.length = 0;
});

describe("KubernetesSandbox — command-injection hardening (shell.exec)", () => {
  it("passes a $()-style payload through execFile as one literal argv element, never through a host shell", async () => {
    const payload = "echo hi; $(touch /tmp/pwned)";
    const sandbox = new KubernetesSandbox("default", "app=sandbox");

    const result = await sandbox.shell.exec({ command: payload });

    expect(result.exitCode).toBe(0);

    // The string-based, host-shell-parsed `exec` must NEVER be called.
    expect(execStringCalls.length).toBe(0);

    // `kubectl exec` must have been invoked via execFile with the payload
    // as one exact, unexpanded argv element.
    const execInvocation = execFileCalls.find((c) => c.args[0] === "exec");
    expect(execInvocation).toBeDefined();
    expect(execInvocation!.file).toBe("kubectl");
    expect(execInvocation!.args).toContain(payload);

    // Defense in depth: the payload must not appear anywhere *else* as a
    // substring of a longer argv element (which would indicate it had been
    // concatenated into a shell string rather than passed as its own arg).
    for (const arg of execInvocation!.args) {
      if (arg !== payload) {
        expect(arg.includes(payload)).toBe(false);
      }
    }
  });

  it("passes backticks and $VAR references through literally as well", async () => {
    const payload = "cat /etc/hosts && `id` && echo $HOME";
    const sandbox = new KubernetesSandbox("default", "app=sandbox");

    await sandbox.shell.exec({ command: payload });

    expect(execStringCalls.length).toBe(0);
    const execInvocation = execFileCalls.find((c) => c.args[0] === "exec");
    expect(execInvocation!.args).toContain(payload);
  });

  it("selects the pod via execFile too (no string-built kubectl get pods)", async () => {
    const sandbox = new KubernetesSandbox("ns-x", "app=custom");
    await sandbox.shell.exec({ command: "echo hi" });

    expect(execStringCalls.length).toBe(0);
    const getInvocation = execFileCalls.find((c) => c.args[0] === "get");
    expect(getInvocation).toBeDefined();
    expect(getInvocation!.args).toContain("-n");
    expect(getInvocation!.args).toContain("ns-x");
    expect(getInvocation!.args).toContain("-l");
    expect(getInvocation!.args).toContain("app=custom");
  });
});
