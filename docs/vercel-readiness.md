# Vercel readiness review

Checked 17 December 2026. The application is technically a candidate for Vercel, but the current local environment cannot be uploaded unchanged. This review did not create a Vercel project or make a deployment; actual Linux function packaging, hosted database connectivity, SMTP delivery, and deployed end-to-end behavior remain unverified.

Vercel's [Terms of Service, section 4](https://vercel.com/legal/terms) restrict Hobby to personal or non-commercial use. A commercial restaurant loyalty service should use an eligible paid plan. A build fitting Hobby's resource limits does not establish eligibility under that policy.

## Checks completed

| Check | Result |
| --- | --- |
| Production Next.js build | Passed |
| Type checking during build | Passed |
| Deployment configuration lint | Passed |
| Node version | Tested on 24.19.0; package and lockfile pinned to 24.x |
| Route output traces | 36 inspected; largest dependency trace approximately 6.51 MiB |
| Shared server runtime trace | Approximately 10.33 MiB |
| Missing traced files | None found |
| Local artifacts/environment files in final inspected traces | None found |
| Sample signed Apple pass | 13,142 bytes |

These are local Windows trace estimates, not a Vercel-built function-size measurement. They leave substantial room under Vercel's documented [250 MB uncompressed Node function limit](https://vercel.com/docs/functions/limitations). Node 24 is among Vercel's [supported versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). The application requires server-side Next.js functions; do not configure it as a static export.

The initial trace review found preview-email JSON files pulled into route dependencies by filesystem tracing. `next.config.ts` now excludes `.local` and `.env` files from route/shared-runtime traces. `.vercelignore` also excludes local databases, browsers, screenshots, environment files, dependencies, and build artifacts from source uploads. Rebuilding verified that those local files no longer appear in the inspected traces.

## Required environment changes

| Setting | Current local state | Required deployed state |
| --- | --- | --- |
| `DATABASE_URL` | Localhost PostgreSQL | Hosted PostgreSQL runtime connection, preferably pooled |
| `AUTH_URL` | Local HTTP origin | Exact stable HTTPS deployment/custom-domain origin |
| `AUTH_SECRET` | Local configuration | Separate strong deployment secret |
| `AUTH_EMAIL_MODE` | `preview` | `disabled` for hosted testing without email; `smtp` for delivery |
| `SMTP_URL` | Missing | Required only with `AUTH_EMAIL_MODE=smtp` |
| `AUTH_EMAIL_FROM` | Missing | Required only with `AUTH_EMAIL_MODE=smtp` |
| `WALLET_API_KEY` | Configured locally | Set as a private Vercel environment variable |
| `CUSTOMER_LOGIN_MODE` | `phone` | Explicitly choose the intended mode |

Hosted authentication rejects preview email and HTTP localhost origins. Set `AUTH_EMAIL_MODE=disabled` to test registration and login without SMTP; password reset emails will not be sent. Preview mail writes into `.local/mail`, which is not a deployment mail service. Keep owner/migration database credentials off application runtime deployments.

Create the `lyora_app` runtime role on the hosted database with its own credentials, no table ownership, and no RLS bypass. The connection supplied by a database marketplace integration may be an owner connection; that will fail this application's runtime-role checks. Apply all migrations through `0017_customer_wallet_passes.sql` using the separate migration account before testing the deployed app. Do not run the local `compose.yaml`, embedded Postgres, `db:local`, or local setup scripts on Vercel.

Production disables the test-subscription activation button regardless of `ENABLE_TEST_SUBSCRIPTIONS`. Test subscriptions therefore do not automatically become a production billing mechanism; configure subscriptions through the existing platform administration.

## Resource considerations

Vercel documents 4.5 MB default request/response limits for ordinary functions, with streamed responses exempt from the response limit. Uploaded restaurant images are resized before submission, and the tested wallet pass is small. Large buffered CSV/XLSX/PDF exports and customer JSON containing many reward images can still exceed that limit. They should be size-limited, streamed where appropriate, or delivered through object storage before large-data use. See [function limits](https://vercel.com/docs/functions/limitations).

Customer profiles poll every three seconds while visible: approximately 1,200 refresh requests per active profile-hour, before other requests. Monitor function invocation/CPU usage, database connection limits, and provider quotas rather than assuming an unlimited free service. `pg` uses up to five connections per warm server instance; deployment concurrency multiplies that pool.

The wallet route makes an outbound request with a 25-second timeout. Enable Fluid Compute and verify the configured function duration supports that request; Vercel currently documents a 300-second Hobby maximum with Fluid Compute. Cached passes are stored in PostgreSQL, so they survive function restarts. WalletWallet and SMTP/database plans are separate from Vercel hosting.

## Deployment settings and next verification

1. Set the project root to this `lyora` folder containing `package.json`, not the parent workspace containing other projects.
2. Select the Next.js framework preset. Install with `npm ci`; build with `npm run build`; retain the default `.next` output behavior. Node is pinned to 24.x.
3. Provision hosted PostgreSQL, create the runtime role, and apply migrations from a trusted workstation/CI environment.
4. Add the production variables above in Vercel's environment settings. Do not upload the local `.env` file. Use a stable production hostname for `AUTH_URL`, not a changing preview URL.
5. Deploy in an account/plan appropriate to the intended use, then test registration, login/logout, password reset email, restaurant/customer isolation, settings/logo uploads, customer phone sign-in, QR scanning, exports, and both wallet actions.

The full application's Vercel deployment remains blocked on external database/mail provisioning and production settings. No new database, SMTP account, or Vercel deployment was created during this review. Machine-readable local evidence is in `.local/vercel-readiness.json`.
