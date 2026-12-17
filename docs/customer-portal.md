# Customer portal

Each restaurant has one customer URL: `/{restaurant-slug}/customer`, for example `/coffee-house/customer` or `/مطعم-الورد/customer`. It opens the card immediately when that browser already has a valid customer session for the restaurant; otherwise it shows that restaurant's phone login form. It never selects or authenticates a customer from the phone number before the customer enters it.

The slug is generated from the registered restaurant name and remains stable when its display name changes. Identical names receive a numeric suffix; reserved application route names receive a `store-` prefix. Arabic names are supported. Restaurant navigation and `/customer` directory links use these URLs. Legacy `/resturant/customer?storeId=...`, `/customer/{storeId}`, and `/cards/{storeId}` links redirect to the matching restaurant URL; the generic legacy login URL redirects to the directory. Existing verified email sessions still work.

For the current rollout, phone login opens the customer card immediately: no code is generated and no SMS request is made. `CUSTOMER_LOGIN_MODE=phone` is the default temporary behavior. Anyone who knows a customer's number can access that store's card in this mode. Set `CUSTOMER_LOGIN_MODE=verified` to restore the retained SMS verification flow.

Enter a full international number including country code (for example `+20...`). Formatting is removed to match the employee enrollment record. The normalized phone identifies one active customer within a restaurant, enforced by a database unique index; the same number in another restaurant is independent. Both current enrollment and the legacy `add_customer` API reuse the same record instead of creating a duplicate. Existing local-format phone records should be corrected by an operator before phone login; no country code is guessed.

The employee dashboard includes **Record a purchase by phone**. Customer enrollment, active loyalty account creation, and awarding units commit together using the established restaurant authorization and immutable ledger. Repeating the same request key does not award twice. Customer login reuses this profile; a first login without a previous purchase creates an empty card.

The Arabic/English mobile portal includes balance, lifetime earnings, next reward progress, stamp visualization, personal QR, reward descriptions and eligibility, redemption counts, and activity with employee and store attribution. History is paginated in groups of 20. While visible, the portal refreshes from the authoritative ledger every three seconds and on focus; failed refreshes preserve the last data and show a notice. Redemptions remain employee operations.

## SMS configuration

Apply customer migrations through `0013_store_customer_identity.sql` with `npm run db:migrate` (or start the existing local database with `npm run db:local`). QR identifiers are excluded from future audit snapshots and exports.

Migration 0013 replaces old machine-generated store slugs and enforces normalized phone uniqueness. It archives only empty, unlinked duplicate customer profiles, preserving their records and accounts. If a duplicate has ledger history or a linked user, the migration fails and rolls back rather than hiding balances or identities; reconcile those records deliberately before retrying. No ledger entries are edited or deleted.

The following SMS settings only apply when `CUSTOMER_LOGIN_MODE=verified`. For local verification development, explicitly set `CUSTOMER_SMS_MODE=preview`. The code is displayed only in this mode and only outside production. Restart the development server after changing environment settings.

Verified login in production requires:

```dotenv
CUSTOMER_LOGIN_MODE=verified
CUSTOMER_SMS_MODE=webhook
CUSTOMER_SMS_WEBHOOK_URL=https://your-sms-adapter.example/send
CUSTOMER_SMS_WEBHOOK_SECRET=your-private-adapter-token
```

The HTTPS endpoint receives POST JSON `{ to, code, expiresInSeconds, message }`, an `Authorization: Bearer ...` header, and an `Idempotency-Key` matching the challenge ID. It must deliver the SMS and return a 2xx response. Redirects are rejected and requests time out after ten seconds. Production never returns preview codes. Keep this endpoint server controlled; do not accept it from customer input.

Codes are HMAC hashed with `AUTH_SECRET`, single use, limited to five attempts, and expire after five minutes. Issuance is limited to once per minute and five per hour per store/phone, plus a global 100/minute cap. Unavailable stores and rate limits return a generic challenge response. Used/expired challenges and sessions are cleaned during code issuance.

Customer sessions contain 256 random bits, are stored only as SHA-256 hashes, expire after seven days, and use HttpOnly/SameSite cookies (Secure and `__Host-` in production). They authorize one customer within one store and cannot authenticate staff APIs. Archived customers/stores, disabled linked identities, revoked or expired sessions are rejected. An expired store subscription blocks login and new ledger operations while existing customers retain read access to their history.

QR codes contain a random opaque identifier plus store routing; no phone number, name, balance, or login credential. Resolving a token requires an authenticated employee with customer access in that store. The existing employee scanner uses this resolver before opening the customer record. QR possession alone cannot read customer data or award units. Old UUID-only QR images should be refreshed from the employee/customer screen.

## Validation

`tests/customer-portal.test.ts` covers first purchases, replay protection, both login modes, cross-store isolation, QR permissions, history, bigint progress, pagination, OTP expiry/attempt limits and session revocation. `tests/customer-identity.test.ts` covers migration safety, duplicate prevention at database and legacy API levels, cross-store phone reuse, Arabic slugs, stable links, collisions and reserved routes. `tests/e2e/customer.spec.ts` covers restaurant-name URLs, persistent sessions, legacy redirects, same-phone independent cards, direct login without codes, live employee updates, Arabic layout, QR, origin checks and logout. The browser test requires a running development server in phone mode and the local database migrated.
