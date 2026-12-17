-- These columns support authorization; global email/profile data stays private.
GRANT SELECT (id, platform_role, disabled_at) ON app_users TO lyora_app;

-- The server sets app.user_id only from a verified session, never from input.
-- These additional SELECT policies let a user discover their own memberships.
CREATE POLICY own_memberships ON store_memberships FOR SELECT TO lyora_app
  USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY own_customer_profiles ON customers FOR SELECT TO lyora_app
  USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
CREATE POLICY accessible_stores ON stores FOR SELECT TO lyora_app
  USING (
    EXISTS (
      SELECT 1 FROM store_memberships m
      WHERE m.store_id = stores.id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
        AND m.disabled_at IS NULL
    ) OR EXISTS (
      SELECT 1 FROM customers c
      WHERE c.store_id = stores.id
        AND c.user_id = nullif(current_setting('app.user_id', true), '')::uuid
        AND c.archived_at IS NULL
    )
  );
