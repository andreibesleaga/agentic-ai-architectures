# Chapter 2 — Setting Up the Practitioner's Environment

Notes for Chapter 2 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

This folder is the baseline workstation - a pinned pnpm + Turborepo workspace with a Dev Container, an Ollama hook for local models, a Continue config, and shell scripts to get a new machine running in one command. This is just an example of multiple setups that could be attained with current existing projects.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **ch02-environment**.

![Screenshot](./docs/screenshot.png)

---

## What's in here

| File / dir | Why it's there |
| ---------- | -------------- |
| `package.json` + `pnpm-workspace.yaml` + `.npmrc` | Pinned package manager + workspace contract (`apps/*`, `agents/*`) |
| `turbo.json` | Machine-readable task graph (`build`, `test`, `lint`, `typecheck`, `dev`) |
| `.devcontainer/` | VS Code Dev Container for reproducible setup on any host |
| `docker-compose.yml` | Containerised Ollama for local model inference |
| `.continue/config.yaml` | Continue IDE assistant config (current YAML format) |
| `scripts/` | `check-prereqs.sh`, `bootstrap.sh`, `pull-models.sh` |
| `apps/agent-console/` | Tiny smoke-test app that proves the workspace builds and tests |

## Quick start

```bash
cd examples/ch02-environment
bash ./scripts/check-prereqs.sh        # Git / Docker / Node 22+ / pnpm / VS Code
bash ./scripts/bootstrap.sh            # pnpm install + .env scaffolding
pnpm build && pnpm test && pnpm lint && pnpm typecheck
```

Optional — start a local Ollama runtime for offline inference:

```bash
docker compose up -d ollama
bash ./scripts/pull-models.sh          # qwen2.5-coder:7b (chat) + 1.5b (autocomplete)
```

Or open the folder in VS Code and run **Dev Containers: Reopen in Container** — `pnpm install` runs automatically on first open.

## Verified against current upstream docs

- **Ollama**: `curl -fsSL https://ollama.com/install.sh | sh`.
- **Bun**: `curl -fsSL https://bun.com/install | bash`.
- **Continue**: `config.yaml` is the current format; `config.json` is deprecated.
- **pnpm**: workspace root is `pnpm-workspace.yaml`; `workspace:*` prevents accidental registry resolution.
- **Turborepo**: tasks declared at the root `tasks` object with `dependsOn`, `outputs`, `cache`, `persistent`.
- **VS Code Dev Containers**: `.devcontainer/devcontainer.json` is the standard entry point.

## How this folder relates to later chapters

All the examples in typescript repository demonstrate frameworks and patterns. This folder is the **workstation** that makes those examples reproducible and it can be used as a baseline.
