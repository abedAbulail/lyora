# Customer portal

Each restaurant has one customer URL: `/{restaurant-slug}/customer`, for example `/coffee-house/customer` or `/مطعم-الورد/customer`. It opens the card immediately when that browser already has a valid customer session for the restaurant; otherwise it shows that restaurant's phone login form. It never selects or authenticates a customer from the phone number before the customer enters it.

The slug is generated from the registered restaurant name and remains stable when its display name changes. Identical names receive a numeric suffix; reserved application route names receive a `store-` prefix. Arabic names are supported. Restaurant navigation and `/customer` directory links use these URLs. Legacy `/resturant/customer?storeId=...`, `/customer/{storeId}`, and `/cards/{storeId}` links redirect to the matching restaurant URL; the generic legacy login URL redirects to the directory. Existing verified email sessions still work.

For the current trial build, customers choose **Create account** or **Log in** and enter their international phone number. Account creation also asks for the customer's name. No SMS or confirmation code is sent. This temporary flow identifies a customer by the phone number they enter; do not use it as the final production authentication flow.

Enter a full international number including country code (for example `+20...`). Formatting is removed to match the employee enrollment record. The normalized phone identifies one active customer within a restaurant, enforced by a database unique index; the same number in another restaurant is independent. Both current enrollment and the legacy `add_customer` API reuse the same record instead of creating a duplicate. Existing local-format phone records should be corrected by an operator before phone login; no country code is guessed.

The employee dashboard includes **Record a purchase by phone**. Customer enrollment, active loyalty account creation, and awarding units commit together using the established restaurant authorization and immutable ledger. Repeating the same request key does not award twice. Customer login reuses this profile; account signup saves the entered name to that customer profile.

The Arabic/English mobile portal includes balance, lifetime earnings, next reward progress, stamp visualization, personal QR, reward descriptions and eligibility, redemption counts, and activity with employee and store attribution. History is paginated in groups of 20. While visible, the portal refreshes from the authoritative ledger every three seconds and on focus; failed refreshes preserve the last data and show a notice. Redemptions remain employee operations.

## Database setup

Apply customer and wallet migrations through `0019_customer_profile_and_wallet_refresh.sql` with `npm run db:migrate` (or start the existing local database with `npm run db:local`). QR identifiers are excluded from future audit snapshots and exports.

Migration 0013 replaces old machine-generated store slugs and enforces normalized phone uniqueness. It archives only empty, unlinked duplicate customer profiles, preserving their records and accounts. If a duplicate has ledger history or a linked user, the migration fails and rolls back rather than hiding balances or identities; reconcile those records deliberately before retrying. No ledger entries are edited or deleted.

Customer sessions contain 256 random bits, are stored only as SHA-256 hashes, expire after seven days, and use HttpOnly/SameSite cookies (Secure and `__Host-` in production). They authorize one customer within one store and cannot authenticate staff APIs. Archived customers/stores, disabled linked identities, revoked or expired sessions are rejected. An expired store subscription blocks login and new ledger operations while existing customers retain read access to their history.

QR codes contain a random opaque identifier plus store routing; no phone number, name, balance, or login credential. Resolving a token requires an authenticated employee with customer access in that store. The existing employee scanner uses this resolver before opening the customer record. QR possession alone cannot read customer data or award units. Old UUID-only QR images should be refreshed from the employee/customer screen.

## Validation

`tests/customer-portal.test.ts` covers first purchases, replay protection, both login modes, cross-store isolation, QR permissions, history, bigint progress, pagination, OTP expiry/attempt limits and session revocation. `tests/customer-identity.test.ts` covers migration safety, duplicate prevention at database and legacy API levels, cross-store phone reuse, Arabic slugs, stable links, collisions and reserved routes. `tests/e2e/customer.spec.ts` covers restaurant-name URLs, persistent sessions, legacy redirects, same-phone independent cards, direct login without codes, live employee updates, Arabic layout, QR, origin checks and logout. The browser test requires a running development server in phone mode and the local database migrated.
