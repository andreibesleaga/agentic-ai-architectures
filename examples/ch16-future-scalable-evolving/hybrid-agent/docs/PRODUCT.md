# Hybrid Agent — Product Design

> Companion document for **Chapter 16 §16.7** of _Agentic AI Architectures: Multi-Agent System Patterns with TypeScript_. The repo's `README.md` carries the manuscript-verbatim PRD; this PRODUCT.md is the unified product view.

## 1. Summary

The simplest hybrid agentic architecture: a **cloud LLM** (OpenRouter) for reasoning, a **Kubernetes Agent Sandbox** for isolated code execution, and a **localized MCP server** over SQLite for data access — the agent never touches the underlying file system directly. The whole orchestrator is a ~70-line port of the manuscript skeleton; the rest of the repo is the substrate (Sandbox interface, MCP client, SQLite-backed MCP server, k8s manifests, three test tiers progressively exercising more of the system).

## 2. PRD — see README.md

The PRD lives verbatim in [`../README.md`](../README.md) (lifted from manuscript §16.7.1). Summary:

- **Audience.** Single autonomous loop locally on Bun/Node 22; production target is a Kubernetes cluster.
- **Goals.** Cloud reasoning + isolated execution + localized data access; iteration cap + token budget; reflection write on exhaustion.
- **Non-goals.** Multi-agent meshes; live observability (Ch14); compliance proxy (Ch15).
- **Acceptance criteria (from §16.7.1).** (a) plan steps are typed; (b) code execution is sandboxed and never touches host FS; (c) data access is MCP-mediated; (d) iteration cap + token budget enforced; (e) exhaustion writes a §6.4 reflection.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `runHybridAgent(goal, ctx)` — entry point matching the §16.7.4 skeleton.
- Typed plan + step schemas (`src/schemas.ts`): `StepSchema = { kind: 'tool'|'exec', tool?, args?, command? }`; `PlanSchema = { steps: Step[].min(1) }`.
- `AgentSandbox` interface (`src/sandbox.ts`) backed by Kubernetes Agent Sandbox CRDs (with a kind-cluster fallback YAML).
- `IMcpClient` (`src/mcp-client.ts`) — connects to the localized MCP server.
- MCP edge server (`mcp-server/server.ts`) — SQLite-backed, exposes `query_orders` tool with Zod-validated input.
- Reflection write on exhaustion (`src/reflection.ts`) — append to `REFLECTIONS_PATH`.

**Non-functional**

- Strict TS, Bun runtime, two Dockerfiles (`infra/Dockerfile` for orchestrator, `infra/mcp.Dockerfile` for MCP server).
- Three test tiers: offline / live API / full K8s E2E (the last spins up Docker images on a real `kind` cluster).
- Sandboxed runtime for the executed code: `KubernetesSandbox` runs each `exec` in its own pod, gVisor-isolated **when the gVisor RuntimeClass/CRDs are installed on the cluster** (the fallback is a plain alpine Deployment). The `LocalSandbox` used for offline runs provides no isolation at all.

**Out-of-scope**

- Multi-region deployment; observability backends (Ch14 wraps this); compliance proxy (Ch15).

## 4. User Stories

1. _As an agent author, I want sandboxed code execution so that an LLM-generated `rm -rf` can never reach my host._
   - Given a `step.kind === 'exec'`, when execution dispatches, the command runs inside the Kubernetes sandbox; the host file system is never touched.

2. _As an agent author, I want localized data access via MCP so that the cloud model never reads my private data directly._
   - Given a `step.kind === 'tool'` with `tool: "query_orders"`, when the orchestrator routes, the MCP server (in-cluster) handles the SQLite read; the cloud model only sees structured results.

3. _As a finance lead, I want token + iteration caps so that runaway agents don't burn unbounded budget._
   - Given `MAX_ITER` + `TOKEN_BUDGET`, when either cap is hit, the orchestrator stops, writes a reflection to `REFLECTIONS_PATH`, and returns `{ ok:false, iterations }`.

4. _As an SRE, I want a kind-cluster fallback so that I can run the full pipeline locally without installing the agent-sandbox CRDs._
   - Given a kind cluster, when `scripts/e2e/up.sh` runs and the CRDs are absent, `sandbox-fallback.yaml` provisions 3 alpine pods so the orchestrator's `pickPod()` resolves.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — plan / tool / exec loop with budget + reflection.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§)                   | Implementation                                                          |
| --------------------------------------- | ----------------------------------------------------------------------- |
| Hybrid scalability (§16.7)              | Cloud LLM + sandbox + MCP composition                                   |
| Typed plan schema (§16.7.4)             | `src/schemas.ts` Step/Plan                                              |
| Sandboxed execution (§16.7.5)           | `src/sandbox.ts` + `infra/k8s/sandbox-template.yaml` (+ fallback)       |
| Localized MCP server (§16.7.7)          | `mcp-server/server.ts` SQLite + `query_orders`                          |
| Reflection on exhaustion (§16.4 / §6.4) | `src/reflection.ts` + `REFLECTIONS_PATH`                                |
| Multi-stage Dockerfile (§16.7.5)        | `infra/Dockerfile` (orchestrator) + `infra/mcp.Dockerfile` (server)     |
| Kubernetes manifests (§16.7.6)          | `infra/k8s/*.yaml` (deployment + RBAC + sandbox + warm pool + fallback) |

## 7. Summary

This is the **forward-looking integration chapter**: every primitive from earlier chapters returns here — Ch4's loop, Ch6's reflection, Ch12's MCP, Ch3's typed contracts — composed across cloud + edge. The repo is faithful to the manuscript skeleton (~70 lines for the orchestrator) plus the full substrate to actually run it. Ch14 layers OTel on top; Ch15 layers compliance-proxy in front; Ch9 distributes this across an actor mesh.

## 8. References

- Manuscript: Ch16 §16.7 (hybrid hands-on), §16.7.1 (PRD), §16.7.4 (orchestrator skeleton), §16.7.5 (Dockerfile), §16.7.6 (k8s manifests), §16.7.7 (MCP server).
- Code: `src/{orchestrator,sandbox,mcp-client,llm,reflection,schemas,config,index}.ts`; `mcp-server/{server,seed}.ts`; `tests/` (3 tiers); `infra/{Dockerfile, mcp.Dockerfile, k8s/}`.
- External: OpenRouter, `@modelcontextprotocol/sdk`, Kubernetes Agent Sandbox CRDs (with kind fallback).
- Cross-chapter: Ch4 (loop), Ch6 (reflection), Ch12 (MCP), Ch14 (observability), Ch15 (compliance proxy), Ch9 (mesh scaling).
