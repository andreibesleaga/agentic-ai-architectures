# Examples

Companion code for **Agentic AI Architectures: Multi-Agent System Patterns with TypeScript** (Andrei N. Besleaga, Wiley, 2026).

Each subdirectory is keyed to a book chapter. Each is self-contained, with its own README, runtime, package manager, and tests. Pick the chapter you care about and use what its README asks for — you do not need every toolchain to read the book.

> **Errata & updates:** dependencies here are locked to exact versions for reproducibility. For framework adaptations published after the book, see the [`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch and its `UPDATES.md`.

## Chapter index

| Directory | Chapter | Status | Runtime / stack |
|-----------|---------|--------|-----------------|
| [`ch01-landscape/`](ch01-landscape/) | 1 — The TypeScript Agentic Landscape | runnable (3 sub-projects) | Bun + Vercel AI SDK · Next.js 16 + LangGraph.js · pnpm + Turborepo + MCP |
| [`ch02-environment/`](ch02-environment/) | 2 — Setting Up the Practitioner's Environment | runnable (configurations) | pnpm + Turborepo · Dev Container · Ollama |
| [`ch03-agentic-patterns/`](ch03-agentic-patterns/) | 3 — The Theory of Agentic Design Patterns | theory + runnable (`patterns-sampler`) | README.md + Bun + OpenRouter |
| [`ch04-agentic-shift/`](ch04-agentic-shift/) | 4 — The Agentic Shift | runnable (`research-loop`) | Node + tsx + Anthropic SDK + vitest |
| [`ch05-agentic-data/`](ch05-agentic-data/) | 5 — The Agentic Data Stack | runnable (`memory-data`) | Node + tsx + vitest + Vercel AI SDK + Zod + Valibot |
| [`ch06-memory-patterns/`](ch06-memory-patterns/) | 6 — Perception and Cognitive Memory Patterns | runnable (`experience-buffer`) | Bun + Zod (SumTree + JSON persistence) |
| [`ch07-reasoning-decision-patterns/`](ch07-reasoning-decision-patterns/) | 7 — Reasoning and Decision Patterns | runnable (`validation-reasoning-loop`) | Bun + Zod + Ch 6 buffer vendored into `src/buffer.ts` |
| [`ch08-kanban-pattern/`](ch08-kanban-pattern/) | 8 — The Kanban Pattern | runnable (`multi-agent-etl`) | KaibanJS playground + Node + tsx CLI |
| [`ch09-distributed-actor-model/`](ch09-distributed-actor-model/) | 9 — The Distributed Actor Model | runnable (`kaiban-distributed`) | Node + Redis + BullMQ + Docker Compose + Kubernetes |
| [`ch10-team-archetypes/`](ch10-team-archetypes/) | 10 — Team Archetypes | theory + runnable (`archetype-arena`) | README.md + Bun + OpenRouter |
| [`ch11-a2a-protocol/`](ch11-a2a-protocol/) | 11 — Agent2Agent (A2A) Protocol | runnable (`concierge-vendor`) | Node stdlib only (`node:http` + native `fetch`) |
| [`ch12-mcp-protocol/`](ch12-mcp-protocol/) | 12 — The Model Context Protocol | runnable (`enterprise-telemetry`) | Bun + `@modelcontextprotocol/sdk` |
| [`ch13-advanced-agentic/`](ch13-advanced-agentic/) | 13 — OS-Level Personal Agents | runnable (`personal-agent`) | Bun + Anthropic SDK + MCP filesystem + grammY |
| [`ch14-observability-testing-economics/`](ch14-observability-testing-economics/) | 14 — Observability, Testing, Economics | runnable (`observable-agent`) | Bun + OpenRouter + OpenTelemetry |
| [`ch15-governance/`](ch15-governance/) | 15 — Security, Governance & Compliance | runnable (`compliance-proxy`) | Node + Fastify + JWT + YAML policy engine |
| [`ch16-future-scalable-evolving/`](ch16-future-scalable-evolving/) | 16 — Future: Scalable, Self-Evolving | runnable (`hybrid-agent`) | Bun + OpenRouter + Docker + kind + kubectl |
| [`ch17-ethics-alignment-sustainability/`](ch17-ethics-alignment-sustainability/) | 17 — Ethics, Alignment, Sustainability | theory + bonus (`AgenticMedicalImagingHelper`) | README.md + Jest + LangGraph.js + Gemini Vision |

## Getting started

Each chapter has its own runtime. Check the chapter's README before running. Typical patterns:

- **Bun chapters** (1 eco-pharma-redesigner, 3, 6, 7, 10, 12, 13, 14, 16):
  ```bash
  cd <chapter-directory>/<project>/
  bun install
  bun run test
  ```
- **Node + tsx chapters** (1 enterprise-risk-auditor, 4, 5, 8, 9, 11, 15, 17):
  ```bash
  cd <chapter-directory>/<project>/
  npm install
  npm test
  ```
- **pnpm + Turborepo chapters** (1 customer-support, 2):
  ```bash
  cd ch01-landscape/customer-support/   # or ch02-environment/
  pnpm install
  pnpm test
  ```

## Conventions

- Every example folder has its own `README.md` with setup + how to run + tests.
- Chapter 17 delivers a theory README plus a bonus runnable; chapters 3 and 10 pair a condensed theory README with a minimal runnable sampler (`patterns-sampler`, `archetype-arena`); all other chapters ship at least one runnable example.
- Tests live next to source. Where applicable, an API key (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, etc.) is optional with a deterministic offline fallback, so CI tests stay green without an API key.
- Cross-chapter composition is shown by vendoring — e.g. Ch 7 copies the Ch 6 experience-buffer code into its own `src/buffer.ts` (byte-identical to `ch06-memory-patterns/experience-buffer/src/buffer.ts`) so each example stays self-contained rather than wired as a workspace dependency.
- Some examples require Dockerized containers (Ch 9, 16) instead of local Node/Bun. Check the project's own README.

## Status

The repository is the active companion code for the book. Every chapter now ships at least one runnable example: chapters 3 and 10 pair condensed theory READMEs with minimal zero-framework samplers (`patterns-sampler`, `archetype-arena`), and chapter 17 ships its bonus AgenticMedicalImagingHelper alongside its theory README.

## License

MIT — see [LICENSE](LICENSE). Sub-projects that carry their own LICENSE file override this one for code in that folder.
