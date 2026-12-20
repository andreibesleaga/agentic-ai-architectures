# Failure modes

Each row below points to a test in the offline suite, which needs no API key. The repository has no root test command. Each example runs its own default suite from its own folder, as the CI workflow (`.github/workflows/ci.yml`) does after installing from the lockfile: `npm test`, `pnpm test` or `bun run test`, depending on the example. Live-provider and Docker or Kubernetes suites are not part of that default run and are not referenced here.

As of 19 December 2026.

## Kinds of failure

| Kind | What it means here |
| --- | --- |
| Model call fails or times out | The call to the model provider throws, returns an HTTP error, or does not answer in time. |
| Rate limit (HTTP 429) and retry | A service answers 429 because a caller sent too many requests, or a failed step is tried again after a delay. |
| Malformed or truncated model output | The reply is not valid JSON, is not in the expected format, or is cut off. |
| Output fails schema validation | The reply parses but does not match the schema (Zod, Valibot or a typed plan). |
| Empty, partial or noisy input | A reply, record or message is empty, null, incomplete or unparseable. |
| Tool or external service fails | A tool, database, broker or HTTP service returns an error or cannot be reached. |
| Crash and resume | A run stops part-way and a later run continues from stored state, or stored state survives a restart. |
| Limit reached (steps, tokens, budget, loop) | A cap on iterations, tokens, rounds or time stops the run. |
| Unsafe input or action refused | A guard blocks an injection attempt, an unpaired sender, an unsafe path or an action that needs approval. |

## Index

### 1. Model call fails or times out

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper` | `withTimeout` races the Gemini call against a timer and rejects with `<label> timed out after <ms>ms`. All three Gemini call sites use it (default 120 s, set by `GEMINI_TIMEOUT_MS`). | `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/tests/unit/infrastructure/gemini-client.test.ts` › "rejects with a labelled timeout error when the operation stalls" |
| `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper` | `analyzeImage` catches a failed model call and returns an analysis with `status: "error"` and the error message. It does not throw. | `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/tests/unit/infrastructure/gemini-client.test.ts` › "returns status=error on API failure without throwing" |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | `AgentActor` races each task against `taskTimeoutMs`. A timeout is an ordinary task failure: it is retried, then the task goes to the dead-letter channel `kaiban-events-failed` with the error text. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/actor/AgentActor-timeout.test.ts` › "task exceeding taskTimeoutMs is routed to DLQ" |
| `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | With a key set, the proposer calls the provider with `fetch`. A non-OK reply (here 404) makes it return the next scripted plan instead, so the loop still ends. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/src/propose.test.ts` › "key set + retired model (provider 404): falls back statefully and converges in 3" |
| `examples/ch15-governance/compliance-proxy` | `ProxyHandler.forward` catches a failed `fetch` to the upstream model API, records a failure on the circuit breaker and throws a 502 `BadGateway` with the message "Upstream request failed". | `examples/ch15-governance/compliance-proxy/tests/unit/proxy-handler.test.ts` › "maps upstream transport failures to bad gateway and records failure" |
| `examples/ch01-landscape/customer-support` | `handleChat` catches an error from the supervisor, streams it as a text message, and still sends the run-finished event and closes the writer. | `examples/ch01-landscape/customer-support/tests/unit/chat-controller.test.ts` › "emits RUN_FINISHED even when supervisor throws" |

### 2. Rate limit (HTTP 429) and retry

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | The gateway counts requests per client IP in a sliding window (100 per 60 s on the JSON-RPC route, 5 per 60 s on `/health`) and answers 429 "Too Many Requests" once the limit is passed. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/gateway/GatewayApp-hardening.test.ts` › "returns 429 after exceeding rate limit" |
| `examples/ch15-governance/compliance-proxy` | `@fastify/rate-limit` is keyed on the agent id in the token (or the IP). Over the limit, the proxy answers 429 with `error: "RateLimited"` and a retry-after hint in the message. | `examples/ch15-governance/compliance-proxy/tests/integration/server.test.ts` › "rate limits repeated requests from the same agent" |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | `AgentActor` runs a failing task up to 3 times, waiting `100 ms x attempt` between tries, then publishes it to the dead-letter channel. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/actor/AgentActor.test.ts` › "retries processTask up to 3 times on failure then publishes to DLQ" |

The first two rows are services that answer 429 to their callers. No example reads a 429 from a model provider and retries on it (see the last section).

### 3. Malformed or truncated model output

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch03-agentic-patterns/patterns-sampler` | `parseJson` strips code fences, tries `JSON.parse`, and on failure returns `{ ok: false, error: "invalid JSON: ..." }` instead of throwing. | `examples/ch03-agentic-patterns/patterns-sampler/tests/llm.test.ts` › "returns a typed error string on invalid JSON" |
| `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | If the provider reply is not parseable JSON, or the request throws, the proposer returns the next scripted plan. The scripted position is kept per run. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/src/propose.test.ts` › "key set + unparseable reply or network error: same stateful fallback" |
| `examples/ch10-team-archetypes/archetype-arena` | `agent.ask` retries once with the parse error added to the prompt. After a second unparseable reply it throws an error saying the output failed twice. | `examples/ch10-team-archetypes/archetype-arena/tests/metrics.test.ts` › "agent.ask throws after two unparseable replies" |
| `examples/ch14-observability-testing-economics/observable-agent` | The verifier accepts only a reply that starts with `PASS`. Any other text, `REJECT: ...` or not, is a rejection with the raw text as the reason. | `examples/ch14-observability-testing-economics/observable-agent/tests/verifier.test.ts` › "treats any non-PASS, non-REJECT reply as a reject with the raw text as reason" |
| `examples/ch15-governance/compliance-proxy` | A successful upstream reply whose content type is not JSON is refused with a 502 `BadGateway`, and the circuit breaker records a failure. | `examples/ch15-governance/compliance-proxy/tests/unit/proxy-handler.test.ts` › "rejects successful non-JSON upstream bodies as bad gateway responses" |

### 4. Output fails schema validation

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch04-agentic-shift/research-loop` | Tool arguments from the model go through `WebSearchInput.parse` (query of at least 3 characters) before the tool runs. A bad query throws and no search is made. | `examples/ch04-agentic-shift/research-loop/tests/loop.test.ts` › "throws a ZodError when the LLM emits a query shorter than 3 chars" |
| `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | Each proposed plan goes through `PlanSchema.safeParse`. A plan that fails it (for example a step with no evidence) is recorded as `schema-invalid` and the loop proposes again, up to `maxIter`. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/src/loop.test.ts` › "(b) failed validation re-proposes, bounded by maxIter" |
| `examples/ch16-future-scalable-evolving/hybrid-agent` | A plan that fails `PlanSchema.safeParse` is logged in the trace as `{ rejected: "schema" }` and the loop asks again, with no step run. | `examples/ch16-future-scalable-evolving/hybrid-agent/tests/orchestrator.test.ts` › "schema-reject: malformed plan is captured in trace and loop continues" |
| `examples/ch10-team-archetypes/archetype-arena` | `agent.ask` checks the reply against a Zod schema. On a mismatch it retries once with the error message fed back, and returns the second reply if it fits. | `examples/ch10-team-archetypes/archetype-arena/tests/metrics.test.ts` › "agent.ask retries once on a schema-invalid reply, then succeeds (calls=2)" |
| `examples/ch05-agentic-data/memory-data` | `validateResearchBrief` parses model output with a Zod schema and, on failure, throws "LLM output validation failed" listing each path and message. | `examples/ch05-agentic-data/memory-data/tests/validation.test.ts` › "throws a human-readable error for invalid LLM output" |
| `examples/ch12-mcp-protocol/enterprise-telemetry` | The tool declares `customerId: z.string().min(5)`. The test calls it with a shorter id and gets an in-band error result (`isError: true`) rather than a thrown exception. | `examples/ch12-mcp-protocol/enterprise-telemetry/src/server.test.ts` › "(b₁) Invalid input is returned as isError, never thrown" |

### 5. Empty, partial or noisy input

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch14-observability-testing-economics/observable-agent` | If the verifier reply has no text block, the text is empty and the verdict is a rejection with reason `empty`. | `examples/ch14-observability-testing-economics/observable-agent/tests/verifier.test.ts` › "treats an empty content block as reject reason='empty'" |
| `examples/ch08-kanban-pattern/multi-agent-etl` | The Firecrawl tool returns the text "The API returned an empty response." when the reply has no content for the requested format. | `examples/ch08-kanban-pattern/multi-agent-etl/tests/firecrawl-v2.test.ts` › "says so when the reply carries no content" |
| `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper` | The scanner skips a series folder that holds no supported images. | `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/tests/unit/infrastructure/file-scanner.test.ts` › "excludes empty series folders" |
| `examples/ch01-landscape/customer-support` | If the customer lookup returns null, the hardware workflow still gives its recommendation but makes no claim record. | `examples/ch01-landscape/customer-support/tests/unit/hardware-edge-cases.test.ts` › "handles null customer gracefully (no claim created)" |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | A board message that is not valid JSON is logged and ignored. The review keeps waiting, and a later terminal answer still resolves it. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/shared/hitl.test.ts` › "ignores malformed (non-JSON) board messages" |
| `examples/ch15-governance/compliance-proxy` | The firewall reads `m.content ?? ""` for each message, so a message with null content is scanned as an empty string and allowed. | `examples/ch15-governance/compliance-proxy/tests/unit/heuristic-firewall.test.ts` › "handles null message content gracefully" |

### 6. Tool or external service fails

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch08-kanban-pattern/multi-agent-etl` | The Firecrawl tool catches a failed `fetch` (60 s timeout) and returns the fixed text "An unexpected error occurred." to the agent instead of throwing. The error detail goes to the local log only. | `examples/ch08-kanban-pattern/multi-agent-etl/tests/firecrawl-v2.test.ts` › "returns a message instead of throwing when the network fails" |
| `examples/ch08-kanban-pattern/multi-agent-etl` | A non-OK Firecrawl status becomes a message: "Server Error" for 500 and above, "Client Error" below that, with the status code. | `examples/ch08-kanban-pattern/multi-agent-etl/tests/firecrawl-v2.test.ts` › "reports a provider failure as a server error" |
| `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | When a step's tool throws, the loop stops, returns the results so far, and writes a failure reflection with the step id and error into the experience buffer. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/src/loop.test.ts` › "(d) rejections + reflections persist into the Ch6 Experience Buffer" |
| `examples/ch15-governance/compliance-proxy` | A non-success upstream status is passed on with its status code, and the circuit breaker records a failure. | `examples/ch15-governance/compliance-proxy/tests/unit/proxy-handler.test.ts` › "records failure for non-success upstream responses" |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | The Kafka driver retries a publish after `UNKNOWN_TOPIC_OR_PARTITION` or protocol errors, waiting `2^attempt x 100 ms`, and throws on the last attempt. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/messaging/kafka-driver-retry.test.ts` › "retries when Kafka returns a retryable topic error" |

### 7. Crash and resume

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch04-agentic-shift/research-loop` | `runLoop` loads the saved checkpoint for the thread id. It does not add the user goal a second time and makes one new model call from the saved messages. | `examples/ch04-agentic-shift/research-loop/tests/loop.test.ts` › "resumes from a pre-existing checkpoint without replaying earlier messages" |
| `examples/ch04-agentic-shift/research-loop` | If the saved messages end with a finished assistant answer (no pending `tool_use`), `runLoop` returns that text and makes no model call. | `examples/ch04-agentic-shift/research-loop/tests/loop.test.ts` › "returns cached answer immediately when checkpoint ends with a completed assistant turn" |
| `examples/ch04-agentic-shift/research-loop` | If the saved messages end with a tool request, `runLoop` carries on instead of returning a cached answer. | `examples/ch04-agentic-shift/research-loop/tests/loop.test.ts` › "does not return cached answer when checkpoint ends with a pending tool_use" |
| `examples/ch06-memory-patterns/experience-buffer` | `add` writes the buffer to a JSON file. A new `ExperienceBuffer` on the same path loads the entries back. | `examples/ch06-memory-patterns/experience-buffer/src/buffer.test.ts` › "(c) reflections persist across a fresh process (file reload)" |
| `examples/ch16-future-scalable-evolving/hybrid-agent` | `writeReflection` appends one JSON line per failed run, so the record of earlier failures is kept across runs. | `examples/ch16-future-scalable-evolving/hybrid-agent/tests/reflection.test.ts` › "appends on repeat call (Experience Buffer is append-only)" |

### 8. Limit reached (steps, tokens, budget, loop)

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch04-agentic-shift/research-loop` | After `MAX_ITER` (6) tool rounds, the loop asks the model for a best-effort answer, and the saved iteration count is `MAX_ITER`. | `examples/ch04-agentic-shift/research-loop/tests/loop.test.ts` › "persists iter === MAX_ITER in the checkpoint after ceiling" |
| `examples/ch14-observability-testing-economics/observable-agent` | At the start of each iteration, if total tokens have reached `MAX_TOKENS`, the run returns `ok: false` with reason `budget-exhausted`. | `examples/ch14-observability-testing-economics/observable-agent/tests/budget.test.ts` › "returns reason='budget-exhausted' once total tokens hit MAX_TOKENS" |
| `examples/ch13-advanced-agentic/personal-agent` | `Budget` counts iterations, tokens and wall-clock time. When the iteration limit is passed, `run` returns `budget_exceeded` with the cause in `detail`. | `examples/ch13-advanced-agentic/personal-agent/src/orchestrator.test.ts` › "(e) Budget cap — runaway tool_use loop halts with budget_exceeded" |
| `examples/ch16-future-scalable-evolving/hybrid-agent` | If spent tokens reach the budget, the run returns `budget-exhausted` before the next model call and appends a reflection record. | `examples/ch16-future-scalable-evolving/hybrid-agent/tests/orchestrator.test.ts` › "budget-exhausted: spent ≥ budget after a malformed-plan iteration burns tokens" |
| `examples/ch10-team-archetypes/archetype-arena` | The blackboard loop stops after `MAX_ROUNDS` (6) and reports the tickets nobody claimed as unclaimed. | `examples/ch10-team-archetypes/archetype-arena/tests/archetypes.test.ts` › "hard-stops at MAX_ROUNDS and reports every ticket unclaimed when no one bids" |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | `AgentStatePublisher` adds up tokens across tasks. When the total reaches `maxTokenBudget` it marks the task blocked and throws "Token budget exceeded". | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/actor/AgentActor-timeout.test.ts` › "task whose cumulative tokens exceed maxTokenBudget throws BudgetExceededError" |

### 9. Unsafe input or action refused

| Example | What the code does | Test |
| --- | --- | --- |
| `examples/ch09-distributed-actor-model/kaiban-distributed` | Before running a task, `AgentActor` asks the firewall to check it. A rejected task is not run and goes to the dead-letter channel with the firewall's reason. | `examples/ch09-distributed-actor-model/kaiban-distributed/tests/unit/security/agent-actor-security.test.ts` › "blocks task when firewall rejects it" |
| `examples/ch15-governance/compliance-proxy` | The request pipeline runs the circuit breaker, then the firewall, then the policy engine. A firewall hit returns 403, skips the policy check and writes an audit entry. | `examples/ch15-governance/compliance-proxy/tests/unit/request-pipeline.test.ts` › "blocks with 403 when firewall detects injection" |
| `examples/ch16-future-scalable-evolving/hybrid-agent` | `KubernetesSandbox` passes the command to `kubectl exec` through `execFile` as one argument, never through a host shell. | `examples/ch16-future-scalable-evolving/hybrid-agent/tests/sandbox.test.ts` › "passes a $()-style payload through execFile as one literal argv element, never through a host shell" |
| `examples/ch13-advanced-agentic/personal-agent` | An unpaired sender gets `pairing_required` and a pairing code. The model and the file system are not called. | `examples/ch13-advanced-agentic/personal-agent/src/orchestrator.test.ts` › "(a) Pairing gate — unknown sender → pairing_required, no LLM/FS calls" |
| `examples/ch13-advanced-agentic/personal-agent` | If the file tool throws (as it does for a path outside the allowed folder), `run` sends "Sandbox rejected read: ..." back to the model as an error result and carries on. | `examples/ch13-advanced-agentic/personal-agent/src/orchestrator.test.ts` › "(b₂) FS sandbox boundary — '../escape' returns tool_error, never raw bytes" |
| `examples/ch01-landscape/customer-support` | `shouldRequireApproval` returns true for every refund, so a refund cannot go ahead without a person approving it. | `examples/ch01-landscape/customer-support/tests/unit/approval-gate.test.ts` › "requires approval for refunds" |

## Fault injection

A stub model client fails chosen calls on purpose, so the examples can be shown to fail and recover without a key or a network. It follows a schedule with one entry per model call: `ok` or one of eight fault names. After the schedule is used up every call is `ok`. A seeded generator builds mixed schedules, so a seed gives the same schedule every time. The stub for `examples/ch04-agentic-shift/research-loop` implements its `ChatClient` seam. The stub for `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` replaces the `fetch` that the proposer calls. Both live in `tests/support/fault-stub.ts` in their example folder, and the tests that use them are part of the default suite. To measure recovery over seeded runs, run `scripts/measure.sh` from the repository root after installing both examples. It writes `results/<date>.md`. Run times in that file are indicative only.

| Fault | Example | What the code does | Test |
| --- | --- | --- | --- |
| `call_error` | `examples/ch04-agentic-shift/research-loop` | `runLoop` does not catch a failed model call. The error reaches the caller, nothing is saved for that call, and the same thread can be run again. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "call_error: the provider error reaches the caller and nothing is saved" |
| `timeout` | `examples/ch04-agentic-shift/research-loop` | The timeout error reaches the caller. There is no retry. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "timeout: the timeout error reaches the caller, with no retry" |
| `rate_limit` | `examples/ch04-agentic-shift/research-loop` | The 429 error reaches the caller. The loop does not wait or retry. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "rate_limit: the 429 error reaches the caller and the loop does not wait or retry" |
| `truncated` | `examples/ch04-agentic-shift/research-loop` | The cut-off text is returned as the answer. The stop reason is not checked. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "truncated: the cut-off text is returned as the answer; the stop reason is not checked" |
| `invalid_json` | `examples/ch04-agentic-shift/research-loop` | A reply with no content block gives an empty answer and no error. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "invalid_json: a reply with no content block gives an empty answer, with no error" |
| `wrong_shape` | `examples/ch04-agentic-shift/research-loop` | A tool call whose query is not a string fails `WebSearchInput.parse` with a `ZodError`. No search runs. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "wrong_shape: a tool call with a non-string query throws a ZodError and no search runs" |
| `empty` | `examples/ch04-agentic-shift/research-loop` | An empty reply is returned as an empty answer, with no error. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "empty: an empty reply is returned as an empty answer, with no error" |
| `noisy` | `examples/ch04-agentic-shift/research-loop` | A reply wrapped in prose and a code fence is returned as it is. The loop does not look inside it. | `examples/ch04-agentic-shift/research-loop/tests/fault-injection.test.ts` › "noisy: a reply wrapped in prose and a code fence is returned unchanged" |
| `call_error` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | The proposer catches the failed call and returns the next scripted plan. The loop finishes. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "call_error: the failed call is caught, the scripted fallback is used, the loop still finishes" |
| `timeout` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | A timeout error is caught like any failed call. The scripted plan is used and the loop finishes. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "timeout: a timeout error is treated like any failed call: fallback, then the loop finishes" |
| `rate_limit` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | A 429 reply is a non-OK reply: the scripted plan is used at once. The proposer does not wait or retry. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "rate_limit: a 429 is not retried or waited for; the scripted fallback is used and the loop finishes" |
| `truncated` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | A reply cut off in the middle of the JSON does not parse. The scripted plan is used. The finish reason is not read. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "truncated: a reply cut off mid-JSON does not parse; the fallback is used and the loop finishes" |
| `invalid_json` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | Text that is not JSON gives the scripted plan. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "invalid_json: text that is not JSON gives the fallback and the loop finishes" |
| `wrong_shape` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | JSON of the wrong shape fails `PlanSchema.safeParse`. The loop proposes again and the next reply is used. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "wrong_shape: JSON of the wrong shape is rejected as schema-invalid and the loop asks again" |
| `empty` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | An empty reply does not parse. The scripted plan is used. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "empty: an empty reply does not parse; the fallback is used and the loop finishes" |
| `noisy` | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop` | A valid plan inside prose and a code fence does not parse, so it is thrown away. The scripted plan is used. | `examples/ch07-reasoning-decision-patterns/validation-reasoning-loop/tests/fault-injection.test.ts` › "noisy: a valid plan wrapped in prose and a code fence is not parsed; the fallback is used" |

Latest measurements: [results/2026-12-19.md](../results/2026-12-19.md).

## Local model

The three examples below can run against a free local model through Ollama, by setting `OPENROUTER_BASE_URL` (see each example's README). One live run per example was made on 19 December 2026 with `gemma3:4b`. The rows come from that run only; a small model gives different replies each time, so another run can differ. Live runs are not part of the test suite or CI. Details and times: [results/local-model-2026-12-19.md](../results/local-model-2026-12-19.md).

| Example | What went wrong with a small local model | What the code does |
| --- | --- | --- |
| `examples/ch03-agentic-patterns/patterns-sampler` | In the last demo the model named a handoff target outside `sales`, `tech` and `billing`. Earlier demos showed a repeated tool call, a reply that failed the schema, a replan with changed step ids, and a failed contract check. | A reply that fails the schema is fed back to the model as an error string and the loop asks again. The handoff demo throws on the invalid reply, so the whole run ended with exit 1. |
| `examples/ch10-team-archetypes/archetype-arena` | No invalid JSON or schema error. In the blackboard run the model bid the same specialist at confidence 0.9 in all four rounds. | All four tickets were still resolved in every archetype. The code does not check that the work was shared among the specialists. |
| `examples/ch16-future-scalable-evolving/hybrid-agent` | Nothing went wrong in the one run: the plan was valid on the first try. Only the default goal was run, without the Kubernetes sandbox. | The plan was accepted and the one `query_orders` call went through the MCP server. |

## Not covered by a test

- Model call fails or times out: `ch14` observable-agent lets a failed model call throw to the caller, with no catch and no test. `ch04` research-loop does the same, and the fault-injection tests now show it. `ch13` personal-agent returns `llm_error` with a fixed message when the model call throws (one test checks that the provider's error text is not passed on), but no test covers a retry or a timeout.
- Rate limit and retry: no example reads a 429 (or `Retry-After`) from a model provider and retries on it. The fault-injection tests show `ch04` research-loop passing the 429 to its caller and `ch07` validation-reasoning-loop switching to its scripted plan. The other 429 rows are services limiting their own callers.
- Malformed or truncated model output: no example checks for a reply cut off at the token limit (`max_tokens` stop reason). The fault-injection tests show `ch04` research-loop returning the cut-off text as its answer and `ch07` validation-reasoning-loop failing to parse it and falling back. The proxy's branch for an upstream body that claims to be JSON but is not parseable has no test.
- Tool or external service fails, `ch01` enterprise-risk-auditor: `gatherIntelligence` falls back to offline data when a live Firecrawl or Tavily call fails, but the tests cover only the keyless path and the success path.
- Tool or external service fails, `ch01` customer-support: the MCP client gateway's retry-after-failed-connect is checked in `mcp-client-gateway.test.ts` only against a copy of the pattern written inside the test, not the gateway code.
- Crash and resume: a corrupt or half-written checkpoint file is not handled. `loadCheckpoint` calls `JSON.parse` directly, and no test covers a damaged file. A crash between a model call and the next save loses that step, and no test shows it.
- Unsafe input or action refused: the path containment of the `ch13` file tool is done by the MCP filesystem server and is not tested offline. The row above uses a fake file system that throws.

## What the tests show

We injected eight kinds of model failure into two examples, 50 seeded runs each: call errors, timeouts, rate limits, cut-off replies, invalid JSON, the wrong shape, empty replies and noisy replies. The measurements are in [results/2026-12-19.md](../results/2026-12-19.md). The Python and PHP companions ran the same faults on the same two examples; the figures quoted for them below come from their own results ([Python](https://github.com/andreibesleaga/agentic-ai-python/blob/updates/results/2026-12-19.md), [PHP](https://github.com/andreibesleaga/agentic-ai-php/blob/updates/results/2026-12-19.md)).

- **A deterministic gate around the model is what makes an agent robust.** The validation reasoning loop checks every reply against a schema and falls back to a known plan. It finished 50 of 50 runs under every fault (so did the Python and PHP loops). The price is one extra model call when a reply is rejected: 2.00 calls per run under a fault, against 1.00 without one.
- **A bare loop that trusts the model is the weak point.** Under 30 % mixed faults the research loop finished 38 of 50 runs (the Python and PHP companions: 39 and 31). A failed call, a timeout or a 429 reached the caller as an error in all 50 runs, and invalid JSON, a wrong shape or an empty reply gave no answer in any run.
- **"Finished" is not "correct".** Cut-off and noisy replies were returned as answers in 50 of 50 runs, because the loop does not check why the model stopped.
- **No example retries a rate limit.** Retry with backoff belongs in production code.

The full list, with a test for each behaviour, is in the tables above.

## With a small local model

We ran three examples against a free 4-billion-parameter model (`gemma3:4b`) on a laptop. The details are in [results/local-model-2026-12-19.md](../results/local-model-2026-12-19.md).

- Where the code validates the model's reply and asks again, the run recovered: the patterns sampler fed a reply that failed the schema back to the model and carried on.
- Where a bad reply was not caught, the run crashed: the last demo of the patterns sampler stopped with exit 1 when the model named a handoff target that does not exist.
- In the blackboard archetype one specialist claimed every ticket, in all four rounds.
- The hybrid agent planned and acted correctly in 12 seconds.

Small local models are fine for learning and testing, at no cost. The same gates that protect against a large model's failures matter more with a small one.

## Limits of these tests

- The faults are simulated with seeded stubs at the model boundary: 8 kinds, 2 examples, 50 runs each.
- The local-model runs are single samples of one small model on one laptop.
- Not tested: load, concurrency, real provider latency and cost, network partitions, or adversarial prompt-injection campaigns beyond the existing guardrail tests.

These are teaching examples, not production systems. The tests show behaviour; they do not certify it.
