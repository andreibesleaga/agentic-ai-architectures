# Chapter 1 — The TypeScript Agentic Landscape

Notes for Chapter 1 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Three contrasting reference implementations, one per architectural shape the chapter compares. Each has its own README with the deep docs — this page is a pointer.

## Examples

| # | Project | Stack | What it shows |
| - | ------- | ----- | ------------- |
| 1 | [`eco-pharma-redesigner/`](eco-pharma-redesigner/) | Bun · Vercel AI SDK · Gemini 2.5 Flash Lite · Zod | Tightly-coupled **sequential pipeline** — illustrates the "PoC Trap" the chapter warns against |
| 2 | [`enterprise-risk-auditor/`](enterprise-risk-auditor/) | Next.js 15 · LangGraph.js · Vercel AI SDK · GPT-4o · Tavily · Firecrawl | Full **agentic pipeline** with HITL approval gate frontend |
| 3 | [`customer-support/`](customer-support/) | LangGraph.js · MCP | **Hybrid multi-framework orchestration** — supervisor + 4 domain workers +  MCP tools + generative UI |

---

## Eco-Pharma Redesigner

A minimal three-agent pipeline that analyses pharmaceutical packaging, proposes sustainable alternatives, and runs FDA compliance checks — every step enforced with Zod. **Deliberately synchronous and tightly coupled** to show how this shape fails when any one agent stalls.

```bash
cd eco-pharma-redesigner
bun install
bun test                                   # mocked, no API key needed
echo "GOOGLE_GENERATIVE_AI_API_KEY=..." > .env
bun start
```

Pipeline: `Image + Drug Specs → Vision Agent → ESG Agent → Auditor → Final JSON Report`.

## Enterprise Vendor Risk Auditor (EVRA)

An autonomous agent that investigates a vendor's security posture, checks compliance against internal policy, scores risk, and waits for CISO approval before finalising. The chapter's centrepiece — it exercises **all four pillars** of the TS agentic ecosystem in one app:

| Concern | Library |
| ------- | ------- |
| Orchestration (state machine) | LangGraph.js |
| LLM calls (risk scoring) | Vercel AI SDK + OpenAI GPT-4o |
| Web research (breach news) | Tavily Search API |
| Page scraping (security docs) | Firecrawl |
| UI + API routes | Next.js 15 App Router |

Flow: `submit URL → research (Firecrawl + Tavily) → compliance check → LLM risk score → HITL approval gate → finalise / reject`.

```bash
cd enterprise-risk-auditor
cp .env.example .env.local                 # OpenAI, Tavily, Firecrawl keys
npm install
npm run dev                                # http://localhost:3000
npm test                                   # offline vitest suite, no API keys
```

See [`enterprise-risk-auditor/README.md`](enterprise-risk-auditor/README.md) for the workflow, the test count, and deployment (Vercel / Docker / Railway), and its `docs/PRODUCT.md` for the design and the implementation map.

## Customer Support Resolution System

A pnpm + Turborepo monorepo demonstrating **cross-framework interoperability** in one production-grade app. A LangGraph.js supervisor triages messages and routes to four domain workers — backed by an MCP server with 9 SQLite tools and a CopilotKit / AG-UI generative frontend. Tracing via LangSmith.

```bash
cd customer-support
pnpm install
pnpm build
pnpm db:seed
pnpm dev
```

See [`customer-support/README.md`](customer-support/README.md) for the full architecture (supervisor / 4 workers / MCP / HITL panel / generative widgets).

---

## License

MIT — see [`../../LICENSE`](../../LICENSE).
