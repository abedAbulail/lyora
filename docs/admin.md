# Admin dashboard

Open `/admin` (unauthenticated visitors are sent to `/admin/login`). The local database-backed account is initialized by `npm run seed:admin`, using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the private `.env`. The requested local credentials are `admin@gmail.com` / `admin123`. No credentials are shipped in client code.

The panel reuses Better Auth, its signed HTTP-only cookies, persisted rate limits, verified identities, and the existing `platform_admin` role. Every page, API, and privileged database function checks administrator access. Runtime connections retain RLS restrictions; the application never uses the migration owner's credentials.

## Features and routes

- `/admin`: current statistics, 7/30/90-day and custom date ranges, registrations, cumulative growth, account/subscription/payment distributions, monthly receipts, and MRR by currency.
- `/admin/businesses`: search, type/account filters, sorting, pagination, and exports.
- `/admin/businesses/new`: atomic owner, business, loyalty program, and pending subscription provisioning. Existing verified owners retain their passwords.
- `/admin/businesses/:id`: edit business metadata, suspend/activate, permanently close, inspect owner/employees, update/renew a subscription, record payments, and inspect activity/payment/operations history.
- `/admin/subscriptions` and `/admin/subscriptions/:id`: separate subscription and payment states, due dates, remaining days, balances, history, and billing controls.
- `/admin/employees`, `/admin/payments`, `/admin/activity`, `/admin/operations`, `/admin/accounts`: searchable, sortable, paginated records, with business links. Employee status incorporates membership, account, and business suspension.
- `/admin/reports`: all/filtered CSV, XLSX, and PDF exports for businesses, employees, subscriptions, payments, activity, and dashboard data.
- `/admin/settings`: password change (revokes other sessions) and account access management. Administrator accounts cannot be suspended through account management.

The existing `/platform` page remains available for compatibility; the shared workspace's administration navigation now opens `/admin`. Existing restaurant/customer APIs and pages are preserved.

## Database changes

`0007_admin_dashboard.sql` adds business type and deletion timestamps to `stores`; billing plan, cycle ID, currency, price, interval, and payment due date to `store_subscriptions`; and the `platform_payments` and `platform_activity` tables. It adds restricted `admin_records` and `admin_manage` functions, RLS read policies, indexes, and transactional audit triggers on business, membership, subscription, payment, and loyalty changes. Existing access audit and subscription activation events are imported; detailed snapshots are recorded from this migration onward.

`0008_admin_security_audit.sql` adds sanitized administrator session/password event triggers and the restricted `admin_audit_export` function. Tokens and credential hashes never enter activity details. Runtime users cannot update/delete audit or payment records. Subscription audit snapshots include previous/current state for history.

Deletion permanently archives a business and revokes its memberships. It preserves shared owner accounts, subscription records, receipts, loyalty operations, and audit history. Deleted businesses cannot be reactivated. No tenant records are physically cascaded away.

## Billing definitions

- Subscription state is pending, active, or derived expired; expiration is calculated using the database clock.
- Payment state is free, unpaid, partial, or paid, derived from the price and receipts for the current billing cycle. A free trial is never reported as an unpaid invoice.
- Overdue means a positive outstanding balance past its explicit payment due date, independent of subscription expiration.
- Changing start/expiration opens a new cycle. Old receipts remain associated with the old cycle. A stale payment form cannot silently apply a receipt to a different cycle or currency.
- MRR is the sum of active subscription prices divided by billing months, excluding deleted businesses. It represents contracted plan value, not cash receipts.
- Collected revenue is the sum of recorded receipts across all cycles, including historical businesses. Different currencies are never summed together.
- Current active business/subscription cards exclude deleted businesses. Subscription tables/distributions retain historical subscriptions, payments, and obligations. Growth counts registrations, including businesses closed later.

This records manually confirmed payments; it does not process charges, connect a payment provider, or automatically issue invoices/refunds. Those integrations were absent from the existing application.

## API contract

- `GET /api/admin/{businesses|employees|subscriptions|payments|activity|accounts|operations}` returns `{ rows, total }`.
- `GET /api/admin/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD` returns aggregated counts, currency totals, daily registrations/growth, subscription/payment distributions, and monthly receipts.
- `POST /api/admin/manage` accepts validated discriminated actions: `create`, `edit`, `status`, `delete`, `account`, `subscription`, `payment`. JSON and the configured same origin are required. Provisioning, writes, and their audit events commit together.
- `GET /api/admin/export?dataset=businesses&format=xlsx` downloads a report. Datasets: businesses, employees, subscriptions, payments, activity, dashboard. Formats: csv/xlsx/pdf. Add `scope=all` to ignore table filters.

List/report filters: `q`, `status`, `payment`, `type`, `storeId`, `from`, `to`, `sort`, `direction`, `page`, `pageSize`. `status` refers to the account state on businesses/employees/accounts, subscription state on subscriptions, or action type on activity. `payment` supports paid/unpaid/partial/free/overdue. Dashboard filters apply to time-series dates; cards are current totals. Exports include every matching record, independent of table pagination.

Date ranges and report timestamps use UTC, with an inclusive end date. Billing datetime fields explicitly use UTC. Charts support up to 366 days; CSV/XLSX support 50,000 records and PDF supports 5,000 per report. Narrow filters for larger datasets. PDFs embed the bundled OFL-licensed Noto Sans Arabic font. CSV neutralizes spreadsheet formula prefixes; XLSX uses inline strings for text.

## Running and validation

```text
npm run db:local      # local development database only
npm run db:migrate
npm run seed:admin    # existing local bootstrap; disabled in production
npm run dev
npm run lint
npm run typecheck
npm test
npm run test:e2e      # running local app, .env, local PostgreSQL, Microsoft Edge required
npm run build
```

End-to-end tests use the configured development database, create unique QA businesses and payment receipts, and permanently close the fixtures afterward. Financial/audit fixtures remain intentionally; run against a dedicated development database if those records are unwanted. Browser artifacts are saved under `.local/playwright-report`, `.local/admin-desktop.png`, and `.local/admin-mobile.png`.

For deployment, apply both migrations with the migration owner separately from runtime, configure HTTPS/auth secrets and SMTP, provision/verify an administrator through the existing registration and `access:grant` workflow, and select a strong production password. Local bootstrap and preview email remain disabled in production. The application does not expose database credentials or infrastructure settings in its Settings page.
