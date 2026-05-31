# Chapter 9 — The Distributed Actor Model

Notes for Chapter 9 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

A single-threaded agent breaks the first time real load shows up. This folder builds a **distributed** multi-agent system — fan-out across competing worker actors, fan-in through aggregator nodes, governance review, then a Human-in-the-Loop decision — with no central runtime. Agents talk through asynchronous queues so nodes can come and go.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`kaiban-distributed/`](./kaiban-distributed/) | The Global Research Swarm: orchestrator + N searchers + writer + reviewer + editor, connected by Redis + Kaiban A2A Gateway |

## kaiban-distributed — the Global Research Swarm

**Topology.** `Orchestrator → N searchers (fan-out) → Writer (fan-in) → Reviewer → Editor → HITL`. Every hop goes through the message broker; no agent calls another directly.

| Concern | Pattern / library |
| ------- | ----------------- |
| Location transparency | Kaiban Distributed (A2A Gateway, Redis / Kafka) |
| Worker scaling (fan-out) | BullMQ competing consumers on Redis |
| Consolidation (fan-in) | Writer node aggregates N results |
| Governance + HITL | State-machine passing + terminal IO loops |
| Visualisation | Kanban Web Viewer |

Messages are serialisable `ResearchContext` objects: an id, the original query, lifecycle status, raw search hits, the consolidated draft, governance feedback, editor approval, and metadata (tokens spent + active node list — the location-transparency check).

## Quick start

```bash
cd kaiban-distributed
npm install
cp .env.example .env                       # set OPENAI_API_KEY

# Start Redis + A2A Gateway + 4 searchers + writer + reviewer + editor
docker compose -f examples/global-research/docker-compose.yml up --build
# Optional: chaos mode (random node crashes, Redis re-queues) — set CHAOS_MODE=true in .env
```

Open `kaiban-distributed/examples/global-research/viewer/board.html` to watch the Kanban board live, then fire the orchestrator:

```bash
GATEWAY_URL=http://localhost:3000 \
REDIS_URL=redis://localhost:6379 \
QUERY="The Future of AI Agents" \
NUM_SEARCHERS=4 \
npx ts-node examples/global-research/orchestrator.ts
```

The terminal will eventually prompt **PUBLISH / REVISE / REJECT** once the editor stage finishes.

### Tests

```bash
npm test                                          # unit tests
npm run test:e2e -- global-research               # E2E (needs Docker Compose up)
```

### One-command interactive script

```bash
./scripts/global-research.sh start --searchers 6
./scripts/global-research.sh start --chaos        # fault-tolerance smoke
./scripts/monitor.sh                              # live BullMQ + Docker logs dashboard
```

## Scaling

```bash
# Docker: scale searchers
docker compose -f examples/global-research/docker-compose.yml up --scale searcher=8

# Kubernetes: HPA on Redis queue depth
kubectl apply -f examples/global-research/infra/kubernetes/
kubectl scale deployment kaiban-research-searcher --replicas=8
```

## Deeper docs (in the sub-folder)

- [`kaiban-distributed/README.md`](kaiban-distributed/README.md) — engine principles, A2A Gateway, BullMQ vs. Kafka
- [`kaiban-distributed/EXAMPLES.md`](kaiban-distributed/EXAMPLES.md) — Global Research Swarm + Blog Team workflows
- [`kaiban-distributed/docs/KAIBANJS_INTEGRATION.md`](kaiban-distributed/docs/KAIBANJS_INTEGRATION.md) — wiring single-threaded KaibanJS teams into a distributed cluster


## See also — single-process Fan-Out/Fan-In stepping-stone

Before scaling Fan-Out/Fan-In across a broker and competing-consumer queues, the same topology can be expressed inside one Node process with LangGraph.js. [`../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`](../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/) uses an append-reducer to fan out per-image analysis, fan in for per-series synthesis, and then collapse to a temporal-evolution node — useful as a reading order for readers not yet ready for the distributed actor mesh. Its ethics surface (mandatory disclaimer, payload-reduction sustainability, healthcare/SDG-3 framing) is documented in its own folder and in [`../ch17-ethics-alignment-sustainability/README.md`](../ch17-ethics-alignment-sustainability/README.md).


**Note**: The `kaiban-distributed` framework is licensed under GPL-3.0. Please review the LICENSE file for proprietary integration constraints.
