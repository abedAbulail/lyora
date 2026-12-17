CREATE TABLE auth_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 80),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions(user_id);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions(expires_at);
CREATE TABLE auth_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  password text,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);
CREATE INDEX auth_accounts_user_idx ON auth_accounts(user_id);
CREATE TABLE auth_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_verifications_identifier_idx ON auth_verifications(identifier);
CREATE INDEX auth_verifications_expiry_idx ON auth_verifications(expires_at);
CREATE TABLE auth_rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  count integer NOT NULL,
  last_request bigint NOT NULL
);

ALTER TABLE app_users ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth_users(id) ON DELETE RESTRICT;

-- No automatic linking by email: existing identities require explicit migration.
-- The business identity is provisioned atomically and always starts as 'user'.
CREATE FUNCTION provision_auth_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.app_users (id, auth_user_id, email, display_name)
    VALUES (NEW.id, NEW.id, NEW.email, NEW.name);
  ELSE
    UPDATE public.app_users SET email = NEW.email, display_name = NEW.name
    WHERE auth_user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION provision_auth_identity() FROM PUBLIC;
CREATE TRIGGER auth_identity_sync AFTER INSERT OR UPDATE OF email, name ON auth_users
FOR EACH ROW EXECUTE FUNCTION provision_auth_identity();

GRANT SELECT, INSERT, UPDATE, DELETE ON auth_users, auth_sessions, auth_accounts, auth_verifications, auth_rate_limits TO lyora_app;
-- app_users platform roles and memberships remain unwritable by lyora_app.

CREATE TABLE access_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operator text NOT NULL DEFAULT current_user,
  target_user_id uuid NOT NULL REFERENCES app_users(id),
  store_id uuid REFERENCES stores(id),
  action text NOT NULL,
  assigned_role text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Provisioning CLI only; no runtime grant for access_audit.
