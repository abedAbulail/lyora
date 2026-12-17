# Neon database

The app is linked to project `solitary-sea-52202215` in organization
`org-noisy-flower-28613979`, on the `production` branch. `.neon` records that
context; `neon.ts` preserves the existing Better Auth implementation.

All 17 SQL migrations were tested on a temporary branch before being applied
to production. The temporary branch was removed after verification.

The private `.env` now contains:

- `DATABASE_URL`: pooled connection as the restricted `lyora_app` role.
- `MIGRATION_DATABASE_URL`: direct owner connection for migrations and access administration.
- `DATABASE_URL_UNPOOLED`: direct owner connection supplied by Neon tooling.
- `NEON_BRANCH`: the linked production branch.

Both app and migration connections verify TLS certificates. Do not expose these
values in browser variables, commit them, or use the owner connection as the app
runtime connection. `npm run db:check` verifies role restrictions and tenant RLS;
`npm run db:migrate` checks and applies the immutable migration history.

Neon's generic `env pull`, `link`, and `checkout` commands can replace
`DATABASE_URL` with an owner connection, which this app rejects. Use
`--no-env-pull` for `link`/`checkout`, or `env pull --file .local/neon.env`
to inspect new credentials privately. Keep separate restricted runtime and
direct migration credentials for each branch.

The local database and its data remain unchanged. Existing restaurants,
customers, passwords, logos, and balances were **not copied** to Neon. Create
new accounts through the app, or arrange an explicit data migration. The local
`seed:admin` command intentionally refuses remote databases; use `access:grant`
with the owner connection to promote an existing verified account when needed.

For Vercel, copy the private runtime URL to its server environment settings and
configure the HTTPS `AUTH_URL`, `AUTH_SECRET`, and production SMTP settings as
described in [vercel-readiness.md](vercel-readiness.md). Applying migrations is
a separate owner operation; the deployed app must use `lyora_app`.

Neon's Codex plugin was installed using agent ID `codex`. Restart the agent to
load its MCP integration.

The previous local environment is backed up privately in
`.local/neon-setup/env.before-neon`. Restoring it switches the app back to its
original local database; it does not copy data between databases.
