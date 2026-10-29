# Enterprise Risk Auditor — Product Design

> Companion document for **Chapter 1** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A LangGraph-based **vendor-risk auditor** that orchestrates four nodes — research, compliance, analysis, approval-gate — over a typed `VendorRiskState` graph. Mounted as a Next.js API route (`/api/agent/route.ts`) so the whole agent runs inside a single Vercel-style serverless function. The Ch1 canonical example of the **state-graph topology with a CISO approval gate**.

## 2. PRD — Product Requirements

- **Audience.** Risk/compliance teams onboarding new vendors; CISOs who need an audit trail before approving a vendor.
- **Problem.** Vendor onboarding requires assembling security posture data, breach history, compliance gaps, and a risk score — usually a multi-day human task. A linear script can't model the conditional "halt-for-approval" step cleanly.
- **Goals.** (a) typed shared state across nodes; (b) parallel research + breach-news lookup; (c) CISO approval gate that *halts* the graph until re-invocation; (d) deterministic finalisation only after explicit approval.
- **Non-goals.** Continuous monitoring (one-shot audit only); ML-derived risk scoring; multi-vendor batch.
- **Acceptance criteria.** (a) the graph pauses after `approval_gate` (compiled with `interruptAfter: ['approval_gate']` and a `MemorySaver` checkpointer) until `state.approved` is set, then `routeApproval(state)` routes to `finalize` or `reject`; (b) every node updates `VendorRiskState.status` to a value from the enum; (c) the graph compiles and runs inside one Next.js API route; (d) `BaseMessage[]` history accumulates across nodes via a concat reducer.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `VendorRiskState` shape: `messages, vendorUrl, vendorName, securityData?, breachNews?, complianceGaps, riskScore, status, approved?`.
- `StateGraph` channels with explicit reducers (concat for `messages`, last-write for the rest).
- Nodes: `researchNode`, `complianceNode`, `analysisNode`, `approvalGateNode`, `finalize`, `reject`.
- Status enum: `scanning | rag_check | analyzing | awaiting_approval | complete | rejected | error`.
- `routeApproval(state)` returns `'finalize' | 'reject' | END` based on `state.approved`.

**Non-functional**

- Strict TypeScript.
- Single Next.js API route handles graph invocation; long-running steps may be delegated to a background worker.
- LangChain LLM provider key required at runtime.

**Out-of-scope**

- Cron-style continuous monitoring; multi-tenant vendor catalogues; integrations with external GRC tools.

## 4. User Stories

1. *As a security analyst, I want one button that produces a full vendor risk dossier so that I don't manually collate from five sources.*
   - Given a vendor URL, when `/api/agent/route.ts` is POSTed, the graph runs through `researchNode → complianceNode → analysisNode`, populating `securityData`, `breachNews`, `complianceGaps`, and `riskScore`.

2. *As a CISO, I want the graph to halt until I approve so that no risk verdict reaches a database without my sign-off.*
   - Given `status = "awaiting_approval"`, when the graph reaches `approvalGateNode`, it pauses (interrupt after `approval_gate`) with `state.approved === undefined`. The approve route writes `approved: true|false` into the saved checkpoint and resumes it, which proceeds to `finalize` or `reject`.

3. *As a developer, I want typed shared state so that nodes can't silently desync on the field names.*
   - Given a new node, when it returns a partial state update, the channel reducer applies it according to the declared merge function.

4. *As an operator, I want one-process deployment so that the agent runs in the same Vercel function as the rest of the app.*
   - Given the Next.js project builds, when deployed, `/api/agent/route.ts` invokes the LangGraph without spawning external processes.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — state graph + approval gate.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| State-graph topology (Ch1 §1.6) | `lib/agent/graph.ts` `StateGraph` with channels |
| Typed shared state | `lib/types.ts` `VendorRiskState` interface |
| Approval-gate routing | `routeApproval()` returning `END` when undecided |
| Concurrency-safe message channel | concat-reducer on `messages: BaseMessage[]` |
| Single-process deployment | `app/api/agent/route.ts` Next.js API route |

## 7. Summary

This project shows the **state-graph topology** Ch1 contrasts with the linear PoC (eco-pharma) and the supervisor monorepo (customer-support). The crucial pedagogical move is the *halting* approval gate — the graph returns to its caller mid-execution and is resumed by a separate POST. Ch10 generalises this halt-and-resume pattern as the *Hierarchical with Pause Points* archetype; Ch15's `compliance-proxy` is the network-layer analogue.

## 8. References

- Manuscript: Ch1 §1.6, explicit `._File:` callouts for `lib/types.ts` + `lib/agent/graph.ts`; line 562 cites `app/api/agent/route.ts`.
- Code: `lib/types.ts`, `lib/agent/{graph,nodes}.ts`, `app/api/agent/route.ts`.
- External: `@langchain/langgraph`, `@langchain/core`.
- Cross-chapter: Ch10 (topologies), Ch15 (governance proxy).
