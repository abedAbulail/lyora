# Restaurant loyalty workspace

The restaurant system reuses Better Auth, the existing tenant memberships/RLS, subscriptions, rewards, loyalty accounts, immutable ledger, and platform audit log. It adds the missing restaurant registration, staff management, branding, rules, deductions, reward lifecycle, and mobile QR workflows.

## Entry points

- `/restaurant/register?lang=en` or `?lang=ar`: a four-step wizard: owner account, restaurant details (optional branding), loyalty rules, first rewards. Back/Next preserve inputs and images; each step validates before continuing. `/register` redirects here, with no personal-account choice.
- `/restaurant/login?lang=en`: bilingual login for owners and employees. The existing `/login` also recognizes restaurant memberships and routes users into their workspace.
- `/onboarding`: the same configuration workflow for an already authenticated user creating another restaurant.
- `/restaurant/:id`: restaurant statistics, quick customer search/scanning, and recent activity.
- `/restaurant/:id/employees`: create staff login accounts, edit local name/phone, activate/deactivate, and manage granular permissions.
- `/restaurant/:id/customers`: search normalized phone numbers or customer IDs, register customers, and open their loyalty profiles.
- `/restaurant/:id/customers/:customerId`: branded balance/QR, manual units or calculated purchases, deductions with reasons, reward redemption, and paginated transaction history/available rewards.
- `/restaurant/:id/rewards`: create/edit rewards and images, enable/disable, retain redemption counts, and soft-delete.
- `/restaurant/:id/activity`: searchable, paginated action history with actor/time and readable change details.
- `/restaurant/:id/settings`: contact/brand/rules/timezone updates and password change with other-session revocation.
- `/cards/:id`: the authenticated customer's own branded balance, rewards, transaction history, and staff-scannable QR.

The old `/stores/:id` page forwards to the new workspace. Existing restaurant, business, customer-card, and admin APIs remain compatible.

## Registration and identity

Better Auth's optional `restaurantSetup` registration field maps to `auth_users.restaurant_setup`. The server validates and sanitizes it with the shared Zod schema, stripping unknown keys, roles, and credential metadata. Passwords are sent only as the authentication password and hashed by Better Auth.

Registration immediately provisions the restaurant, owner membership, loyalty program, pending subscription, branding/rules, initial rewards, and login session atomically. No email confirmation or verification message is required in the current rollout; the owner goes straight to the dashboard. Public signup without restaurant setup is rejected on the backend as well as removed from the UI. Pending setup is cleared afterward, and retries with the same email cannot create a second restaurant.

Migration 0014 adds a server-controlled `restaurant_ready` eligibility flag, separate from `email_verified`; direct registration never claims proof of email ownership. The flag cannot be supplied through signup input. Previously pending restaurant registrations are provisioned without affecting personal accounts. Existing memberships, disabled-user checks, rate limits and password recovery remain active. The shared auth factory still supports the older verified-email mode for regression coverage, while the application explicitly uses restaurant-only direct registration.

Employees receive owner-provisioned verified login accounts with hashed initial passwords of at least 12 characters. An existing login email cannot be claimed or overwritten by another restaurant. Employee display name, phone, permissions, and activation are local membership data; changing them never changes a shared global identity or another restaurant's access. Existing employee login emails are intentionally immutable in this interface. Credential recovery uses the existing email reset flow.

## Permissions and isolation

Owners manage the entire restaurant. Employees can receive `customers`, `earn`, `deduct`, `redeem`, and `history`; customer access is required for a staff account. History controls restaurant statistics, activity, and transaction history. Employees cannot manage other employees, rewards, restaurant settings, or platform administration. Membership/account/business suspension takes effect on subsequent requests, including existing sessions.

All workspace reads and writes run in an identity-scoped transaction and enforce active restaurant membership in PostgreSQL. The runtime role still cannot own tables or bypass RLS. The legacy ledger function is wrapped with the same permission checks, so restricted staff cannot bypass the new interface through `/api/business`. Its internal implementation is no longer directly executable by the runtime role.

QR codes encode a restaurant/customer route, not a bearer credential. The scanner rejects codes from a different origin or restaurant. Opening a QR still requires an authorized staff session; customers cannot use it to inspect someone else's account.

## Loyalty and data retention

- Purchase earnings are `floor(purchase / configured spend amount) × configured units`; fractional units are never credited. Visit programs use the configured default units, with explicit manual-unit entry available.
- Monetary purchase inputs configure earning rules only; they are not payments, revenue, or charges.
- Units are integer ledger entries. Balance totals remain decimal strings/BigInt through rendering, avoiding precision loss.
- Credits, deductions, and redemptions use unique request keys. Replayed payloads cannot double-credit/debit; a reused key with different contents is rejected. Browser retries retain the key until success.
- The account row is locked during balance changes. Concurrent deductions/redemptions serialize, and insufficient balance is rejected. Reward costs come from the database.
- Deductions require a reason; deductions and redemptions require confirmation in the interface.
- Inactive/deleted rewards cannot be redeemed. Soft deletion preserves historical entries, reward associations, and redemption counts.
- Branding/rule edits never recalculate previous ledger entries. Switching points/stamps is blocked after rewards or transactions exist.
- Customer registration serializes normalized phones within a restaurant, returning the existing customer on a repeat registration. A phone in another restaurant is independent. Historical duplicates created before this workflow remain searchable.
- Existing subscription controls remain in effect. Local development can activate a 30-day trial when `ENABLE_TEST_SUBSCRIPTIONS=true`; production subscriptions are managed by the platform administrator.

Dashboard "today" uses the configured restaurant timezone. Served customers are distinct loyalty accounts with a transaction today. Earned, redeemed, and manually deducted units are separate totals; top customer is based on gross earned units today. Reward redemption count is all time. All statistics and activity come from PostgreSQL.

## Database and files

Migration `0009_restaurant_workspace.sql` adds branding/rules/timezone columns on `stores`, pending verified-registration setup on `auth_users`, local employee profiles/permissions on `store_memberships`, and image/activation/deletion fields on `rewards`. It adds phone/membership indexes, validated membership/read/write functions, verification provisioning, the permission-aware ledger wrapper, and customer/reward audit triggers. The shared audit trigger excludes base64 images to avoid duplicating image payloads in logs.

Main files:

- `src/modules/stores/restaurant.ts`: shared validation and permission types.
- `src/server/restaurant-workspace.ts`: scoped queries, actual dashboard aggregates, and mutations.
- `src/server/auth/config.ts`: sanitized registration setup and existing authentication integration.
- `src/modules/accounts/access.ts`: legacy authorization also honors custom staff permissions.
- `src/app/restaurant/`: bilingual public pages and protected restaurant workspace.
- `src/components/restaurant-*`: shared fields, forms, confirmations, images, QR generation/scanning, layout, tables, and translations via `src/lib/restaurant-i18n.ts`.
- Updated onboarding, login routing, `/api/me`, legacy restaurant redirect, and customer cards.

## APIs

`GET /api/restaurants/:storeId/{context|stats|customers|employees|rewards|activity|transactions}` returns the permitted context/stats or `{ rows, total }`. Lists support `q`, `customerId`, `status`, and `page` with 20 records per page. Reward availability is separately paginated in customer profiles.

`POST /api/restaurants/:storeId/manage` accepts JSON discriminated actions:

- `settings`: complete settings object.
- `employee`: local name/phone, login email, active state, permissions, and initial password when creating; `userId` identifies an update.
- `customer`: name and phone.
- `reward`: name, integer cost, optional image, active state; `rewardId` identifies an update.
- `delete_reward`: reward ID.
- `earn`: account ID, units or spend, and request key.
- `deduct`: account ID, units, reason, and request key.
- `redeem`: account/reward IDs and request key.

`POST /api/restaurants/new/manage` with `create` provisions another restaurant for a verified user using the full registration settings/rewards. Public signup continues through `/api/auth/sign-up/email`; verification and login remain Better Auth endpoints. `/api/me` now adds the first accessible owner/employee restaurant ID for login navigation.

Mutations require the configured same origin, JSON, validated inputs, and at most 2 MB. Image inputs accept PNG/JPEG/WebP, resize in the browser, and persist at most 200,000 base64 characters per image in the database. SVG/script URLs are rejected. No external storage account or image-upload service is needed.

## Validation and operation

```text
npm run db:migrate
npm run dev
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

The automated suite covers verified registration/metadata sanitization, employee credential login and local permissions, normalized duplicate customers, purchase calculations, replay protection, safe deductions, reward lifecycle/history, settings/balance preservation, immediate suspension, and tenant isolation. Existing admin and authentication tests remain included.

Browser tests cover complete registration with an image and real preview-email verification, owner/staff login, permitted/restricted pages, customer search, credits/deductions/redemption confirmations, simultaneous deductions against PostgreSQL, duplicate request replay, live statistics/ledger comparison, reward CRUD, branding/rules, Arabic RTL, desktop/tablet/mobile widths, a stamps program, employee deactivation, and logout. The production QR decoder reads a real generated QR from a continuous camera-like video stream, and camera permission rejection is verified. The admin workflow also remains in `test:e2e`.

The browser suite expects the existing local app/database, preview email, local trials, and Microsoft Edge. It creates unique QA restaurants and permanently closes them afterward. Ledger/audit fixtures remain intentionally to preserve immutable history. Screenshots and traces are under `.local/`.

Production requires the existing database migrations, auth secret, HTTPS, and SMTP configuration. Physical cameras require browser permission and HTTPS (localhost is allowed for local testing); users can always search by phone/ID when a camera is unavailable. Automated video decoding is verified, but real device hardware/browser permissions should also be checked on the deployment device.
