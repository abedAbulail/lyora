-- Local development only. Hosted credentials must be provisioned separately.
CREATE ROLE lyora_app LOGIN PASSWORD 'lyora_app_local'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
GRANT CONNECT ON DATABASE lyora TO lyora_app;
