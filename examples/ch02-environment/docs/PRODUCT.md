# Agentic Workstation Monorepo — Product Design

> Companion document for **Chapter 2** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. The product here is a *practitioner environment* rather than an agent.

## 1. Summary

A pnpm + Turborepo monorepo that scaffolds the **agentic workstation** — the substrate every other chapter assumes. One sample app (`apps/agent-console`), one shared agents-guidance file (`agents/AGENTS.md`), a Docker-Compose for local Ollama, a dev container pinning Node 24 LTS, an ESLint flat config, a Vitest config, and `scripts/` for bootstrap / prereqs / model-pull. Chosen toolchain: **Node 24 LTS** (Node 22 LTS minimum), **pnpm 10.33+**, **Turborepo 2.5+**, **Bun** for chapters that opt in.

## 2. PRD — Product Requirements

- **Audience.** Every reader of the book setting up a local environment that will run agents from Chapter 4 onward.
- **Problem.** Local environments diverge enough between machines to turn a sound design into a fragile workflow; coding agents need explicit, tool-readable repository conventions to navigate.
- **Goals.** (a) one-command bootstrap (`pnpm i && pnpm bootstrap`); (b) Docker-Compose local LLM (Ollama); (c) declarative dev container; (d) machine-readable build graph (Turborepo); (e) explicit agent-guidance file at `agents/AGENTS.md`; (f) reproducible across macOS / Linux / WSL via the dev container.
- **Non-goals.** Per-project SDK installation (each chapter manages its own deps); production deployment; cloud-specific tooling.
- **Acceptance criteria.** (a) `pnpm install --frozen-lockfile` succeeds on a fresh checkout; (b) `docker compose up -d ollama` pulls and starts Ollama on `:11434`; (c) `pnpm build / test / lint / typecheck` all run through Turborepo's task graph; (d) the dev container opens with Node 24 + pnpm enabled.

## 3. SPEC — Functional & Non-Functional

**Functional**

- Root `package.json`: scripts for `bootstrap`, `check:prereqs`, `docker:up`, `docker:down`, `models:pull`, `build`, `test`, `lint`, `typecheck`, `dev`.
- `pnpm-workspace.yaml`: `packages: apps/*, agents/*`.
- `turbo.json`: `globalDependencies: [tsconfig.base.json, .env.example]`; tasks: build, test, lint, typecheck, dev.
- `docker-compose.yml`: one service `ollama` on `:11434`.
- `.devcontainer/devcontainer.json` + `.devcontainer/Dockerfile`: `mcr.microsoft.com/devcontainers/typescript-node:1-24-bookworm`.
- `eslint.config.mjs` flat config + `vitest.config.ts` shared config.
- `agents/AGENTS.md`: machine-readable conventions for agentic tooling.

**Non-functional**

- Strict TypeScript at the workspace level (each package extends `tsconfig.base.json`).
- pnpm overrides for security (`vite >= 6.3.5`).
- The dev container also runs in GitHub Codespaces / Gitpod / Coder.

**Out-of-scope**

- Agent runtime tooling (Bun-runtime chapters carry their own toolchains).

## 4. User Stories

1. *As a reader, I want one-command bring-up so that I can start the book in 5 minutes.*
   - Given a fresh clone, when I run `pnpm install && pnpm bootstrap && pnpm docker:up`, Ollama runs locally and the workspace builds clean.

2. *As a coding agent (Cursor / Continue / Claude Code), I want explicit repository conventions so that I don't have to infer them.*
   - Given `agents/AGENTS.md`, when an agent opens the repo, it reads the conventions before generating code, reducing noise and improving suggestions.

3. *As a release engineer, I want a reproducible dev environment so that contributors get identical behaviour.*
   - Given the dev container, when I open it, Node 24 + pnpm + extensions install automatically and `pnpm typecheck` runs without manual setup.

4. *As a Turborepo user, I want a machine-readable build graph so that incremental rebuilds are cache-correct.*
   - Given `turbo.json`, when `pnpm build` runs after a partial edit, only affected packages rebuild; their outputs are cached.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — bootstrap flow.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Local-first environment (§2.3) | `docker-compose.yml` (Ollama) + Continue YAML config |
| Workspace + task graph (§2.5) | `pnpm-workspace.yaml` + `turbo.json` |
| Dev container (§2.6) | `.devcontainer/devcontainer.json` (Node 24-bookworm) + `Dockerfile` |
| Agent-readable repository (§2.5) | `agents/AGENTS.md` + ESLint flat + Vitest config |
| Optional inference tools (§2.4) | scripts to install / pull models (`scripts/pull-models.sh`) |

## 7. Summary

This is the **substrate chapter**: nothing here is an agent, but every later chapter assumes the workstation exists. Choosing Node 24 LTS as the recommended baseline (Node 22 LTS minimum), pnpm 10.33 as the canonical package manager, and Turborepo for the build graph fixes the "works on my machine" axis. Chapters 4-17 carry their own per-project `package.json` with whatever extra runtimes they need (Bun in 7 chapters, npm/node in the rest); this monorepo is the *outer ring* readers clone first.

## 8. References

- Manuscript: Ch2 entire — §2.2 (hardware), §2.3 (local-first), §2.4 (inference), §2.5 (workspace), §2.6 (dev container).
- Code: `apps/agent-console/`, `agents/AGENTS.md`, `docker-compose.yml`, `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `vitest.config.ts`, `eslint.config.mjs`, `.devcontainer/{devcontainer.json,Dockerfile}`, `scripts/`.
- External: Node.js LTS schedule; pnpm + Turborepo docs; Continue's `config.yaml` schema.
- Cross-chapter: every chapter from Ch4 onward depends on this baseline.
