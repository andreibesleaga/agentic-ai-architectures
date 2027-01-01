# Enterprise Vendor Risk Auditor (EVRA)

An autonomous agent that investigates a vendor's security posture, checks compliance against internal policy, generates a risk score, and requests CISO approval before finalising the report. Demonstrates LangGraph.js state machines with a Human-in-the-Loop approval gate.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **enterprise-risk-auditor**.

![Screenshot](./docs/screenshot.png)

---

## Tech Stack

| Concern | Library |
|---------|---------|
| **Orchestration** (state machine) | LangGraph.js |
| **LLM calls** (risk scoring) | Vercel AI SDK + OpenAI GPT-4o |
| **Web research** (breach news) | Tavily Search API |
| **Page scraping** (security docs) | Firecrawl |
| **UI + API routes** | Next.js 16 App Router |

## Workflow

```
User submits vendor URL
  --> researchNode (Firecrawl + Tavily)
  --> complianceNode (String matching; extendable to Policy RAG)
  --> analysisNode (GPT-4o risk score)
  --> approvalGateNode (HITL)
  --> CISO approves/rejects --> finalizeNode / rejectNode
```

## Prerequisites

- Node.js 22+
- API keys for [OpenAI](https://platform.openai.com), [Tavily](https://tavily.com), and [Firecrawl](https://firecrawl.dev)

## Quick Start

```bash
npm install
cp .env.example .env.local   # fill in API keys
npm run dev                   # http://localhost:3000
```

1. Enter a vendor URL (e.g. `https://stripe.com`)
2. Click **Run Audit**
3. Review the risk score in the **CISO Approval Panel**
4. Click **Approve Vendor** or **Reject Vendor**

## Tests

```bash
npm test
```

5 test files, 32 tests covering compliance, auditor services, risk scoring, graph nodes, and HITL routing.

## Deployment

- **Vercel:** push to GitHub, import at vercel.com/new, add env vars
- **Docker:** `docker build -t risk-auditor . && docker run -p 3000:3000 --env-file .env.local risk-auditor`
- **Railway:** connect repo, set the service's Root Directory to `/examples/ch01-landscape/enterprise-risk-auditor` and add the env vars; Railway finds the `Dockerfile`. Railway [no longer reads `railway.toml`](https://docs.railway.com/config-as-code), so set in the service settings: Healthcheck Path `/`, Healthcheck Timeout `100` seconds. The start command can stay empty (the image runs `npm start`)

## License

MIT
