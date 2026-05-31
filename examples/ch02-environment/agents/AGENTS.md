# Chapter 2 Workspace Guidance

- Prefer `pnpm` at the workspace root; do not mix package managers.
- Treat `apps/` as runnable entry points and `packages/` as reusable internal libraries.
- Use `workspace:*` when wiring internal package dependencies.
- Run `pnpm build`, `pnpm test`, and `pnpm lint` before proposing structural changes.
- Keep local-first defaults: local files, local tests, local containers, optional local models.
- Use `.env.example` as the contract for runtime configuration; never commit real secrets.