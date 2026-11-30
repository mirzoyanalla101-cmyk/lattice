# Lattice (deploy build)

A deployable build of the Lattice data workbench. The full source (monorepo with tests and docs) is in `lattice.zip`.

- `app.js`, `app.css`: the workbench, bundled (not minified) from `apps/web/src` and `packages/shared/src`.
- `api/index.js`: the Express API bundled from `apps/api/src` as one Vercel function.
- Environment variables: `DATABASE_URL` (Neon, pooled) and `CRON_SECRET`.
- Demo login: `owner@lattice.test` / `lattice-demo`.
