-- Initial schema. This file is immutable once applied; add a new migration for changes.
CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) > 3),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  platform_role text NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'platform_admin')),
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email)
);

CREATE TABLE stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE store_memberships (
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('owner', 'employee')),
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, user_id)
);
CREATE INDEX store_memberships_user_idx ON store_memberships(user_id);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  user_id uuid REFERENCES app_users(id) ON DELETE RESTRICT,
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  phone text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id),
  UNIQUE (store_id, user_id)
);

CREATE TABLE loyalty_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  kind text NOT NULL CHECK (kind IN ('points', 'stamps')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id)
);

CREATE TABLE rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  program_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  cost bigint NOT NULL CHECK (cost > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, program_id) REFERENCES loyalty_programs(store_id, id) ON DELETE RESTRICT,
  UNIQUE (store_id, program_id, id)
);
CREATE INDEX rewards_program_idx ON rewards(store_id, program_id);

CREATE TABLE loyalty_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL,
  program_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, customer_id) REFERENCES customers(store_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (store_id, program_id) REFERENCES loyalty_programs(store_id, id) ON DELETE RESTRICT,
  UNIQUE (store_id, customer_id, program_id),
  UNIQUE (store_id, program_id, id)
);
CREATE INDEX loyalty_accounts_program_idx ON loyalty_accounts(store_id, program_id);

-- Signed integer units: points or stamps according to the account's program.
-- Balances will be derived from this ledger. Business writes are disabled for
-- the runtime role until a transactional, authorized service is implemented.
CREATE TABLE loyalty_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  program_id uuid NOT NULL,
  account_id uuid NOT NULL,
  reward_id uuid,
  actor_user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('earn', 'redeem', 'adjustment')),
  amount bigint NOT NULL CHECK (amount <> 0),
  request_key text NOT NULL CHECK (length(btrim(request_key)) BETWEEN 1 AND 128),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, program_id, account_id) REFERENCES loyalty_accounts(store_id, program_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (store_id, program_id, reward_id) REFERENCES rewards(store_id, program_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (store_id, actor_user_id) REFERENCES store_memberships(store_id, user_id) ON DELETE RESTRICT,
  CHECK ((kind = 'earn' AND amount > 0 AND reward_id IS NULL)
    OR (kind = 'redeem' AND amount < 0 AND reward_id IS NOT NULL)
    OR (kind = 'adjustment' AND reward_id IS NULL AND note IS NOT NULL AND length(btrim(note)) > 0)),
  UNIQUE (store_id, request_key)
);
CREATE INDEX loyalty_entries_account_idx ON loyalty_entries(store_id, account_id, created_at, id);
CREATE INDEX loyalty_entries_reward_idx ON loyalty_entries(store_id, program_id, reward_id);
CREATE INDEX loyalty_entries_actor_idx ON loyalty_entries(store_id, actor_user_id);

CREATE FUNCTION reject_ledger_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'loyalty entries are immutable; append a compensating entry' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER loyalty_entries_immutable BEFORE UPDATE OR DELETE ON loyalty_entries
FOR EACH ROW EXECUTE FUNCTION reject_ledger_change();

ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores FORCE ROW LEVEL SECURITY;
CREATE POLICY store_scope ON stores
  USING (id = nullif(current_setting('app.store_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('app.store_id', true), '')::uuid);

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['store_memberships', 'customers', 'loyalty_programs', 'rewards', 'loyalty_accounts', 'loyalty_entries'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY store_scope ON %I USING (store_id = nullif(current_setting(''app.store_id'', true), '''')::uuid) WITH CHECK (store_id = nullif(current_setting(''app.store_id'', true), '''')::uuid)', table_name);
  END LOOP;
END;
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO lyora_app;
GRANT SELECT ON stores, store_memberships, customers, loyalty_programs, rewards, loyalty_accounts, loyalty_entries TO lyora_app;
-- No user PII access, business writes, schema changes, or role changes granted.
