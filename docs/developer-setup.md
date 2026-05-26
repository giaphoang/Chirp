# Developer setup

```bash
pnpm install
pnpm proto:generate
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

`pnpm install` also enables the repo-local Git hooks via `.githooks/`.

Core commands:

```bash
pnpm dev
pnpm dev:api
pnpm dev:user
pnpm dev:admin
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm build
```

What runs automatically:

```bash
git commit        # staged Biome check + typecheck/test:unit for changed workspaces and dependents
GitHub PR CI      # install, lint, typecheck, unit tests, build for affected workspaces
```

Useful resets:

```bash
pnpm clean
pnpm install
```
