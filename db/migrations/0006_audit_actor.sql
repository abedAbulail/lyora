ALTER TABLE access_audit ADD COLUMN actor_user_id uuid REFERENCES app_users(id) ON DELETE RESTRICT
  DEFAULT nullif(current_setting('app.user_id',true),'')::uuid;
