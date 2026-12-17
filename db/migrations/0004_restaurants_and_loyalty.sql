ALTER TABLE stores ADD COLUMN phone text NOT NULL DEFAULT '' CHECK (length(phone) <= 40);
ALTER TABLE stores ADD COLUMN address text NOT NULL DEFAULT '' CHECK (length(address) <= 240);
ALTER TABLE stores ADD COLUMN loyalty_kind text NOT NULL DEFAULT 'points' CHECK (loyalty_kind IN ('points','stamps'));
CREATE UNIQUE INDEX one_active_program_per_store ON loyalty_programs(store_id) WHERE status = 'active';

CREATE TABLE store_subscriptions (
  store_id uuid PRIMARY KEY REFERENCES stores(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active')),
  activation_mode text CHECK (activation_mode = 'test'),
  activated_at timestamptz,
  expires_at timestamptz,
  activated_by uuid REFERENCES app_users(id),
  CHECK (status = 'pending' OR (activation_mode IS NOT NULL AND activated_at IS NOT NULL AND expires_at > activated_at))
);
CREATE TABLE subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id),
  actor_id uuid NOT NULL REFERENCES app_users(id),
  mode text NOT NULL CHECK (mode = 'test'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE store_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events FORCE ROW LEVEL SECURITY;

CREATE FUNCTION business_is_admin() RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_users WHERE id = nullif(current_setting('app.user_id',true),'')::uuid AND platform_role='platform_admin' AND disabled_at IS NULL);
$$;
CREATE FUNCTION business_is_authenticated() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.disabled_at IS NULL AND a.email_verified);
$$;
CREATE FUNCTION business_actor() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid;
BEGIN
  SELECT u.id INTO actor FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id
  WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.disabled_at IS NULL AND a.email_verified FOR SHARE OF u;
  IF actor IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE='42501'; END IF;
  RETURN actor;
END;
$$;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['stores','store_memberships','customers','loyalty_programs','rewards','loyalty_accounts','loyalty_entries','store_subscriptions','subscription_events'] LOOP
    EXECUTE format('CREATE POLICY platform_admin_read ON public.%I FOR SELECT USING (public.business_is_admin())',t);
  END LOOP;
END $$;
-- The directory exposes restaurant metadata only, never customer information.
CREATE POLICY restaurant_directory ON stores FOR SELECT USING (status='active' AND public.business_is_authenticated());
CREATE POLICY subscription_scope ON store_subscriptions USING (store_id=nullif(current_setting('app.store_id',true),'')::uuid) WITH CHECK (store_id=nullif(current_setting('app.store_id',true),'')::uuid);
CREATE POLICY subscription_public_status ON store_subscriptions FOR SELECT USING (public.business_is_authenticated());
CREATE POLICY subscription_event_scope ON subscription_events USING (store_id=nullif(current_setting('app.store_id',true),'')::uuid) WITH CHECK (store_id=nullif(current_setting('app.store_id',true),'')::uuid);
GRANT SELECT ON store_subscriptions, subscription_events TO lyora_app;

CREATE FUNCTION require_restaurant_access(p_store uuid, p_employee boolean DEFAULT false) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; member_role text;
BEGIN
  actor := public.business_actor();
  PERFORM set_config('app.store_id',p_store::text,true);
  PERFORM 1 FROM public.stores WHERE id=p_store AND status='active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  SELECT role INTO member_role FROM public.store_memberships WHERE store_id=p_store AND user_id=actor AND disabled_at IS NULL FOR SHARE;
  IF member_role IS NULL OR (member_role<>'owner' AND NOT p_employee) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  RETURN actor;
END;
$$;

CREATE FUNCTION create_restaurant(p_name text,p_kind text,p_phone text DEFAULT '',p_address text DEFAULT '',p_owner uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; owner_id uuid; new_id uuid := gen_random_uuid();
BEGIN
  actor := public.business_actor(); owner_id := coalesce(p_owner,actor);
  IF owner_id<>actor AND NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR p_kind NOT IN ('points','stamps') THEN RAISE EXCEPTION 'invalid restaurant' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id WHERE u.id=owner_id AND u.disabled_at IS NULL AND a.email_verified;
  IF NOT FOUND THEN RAISE EXCEPTION 'verified owner required' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.store_id',new_id::text,true);
  INSERT INTO public.stores(id,name,slug,phone,address,loyalty_kind) VALUES(new_id,btrim(p_name),'restaurant-'||replace(new_id::text,'-',''),p_phone,p_address,p_kind);
  INSERT INTO public.store_memberships(store_id,user_id,role) VALUES(new_id,owner_id,'owner');
  INSERT INTO public.loyalty_programs(store_id,name,kind,status) VALUES(new_id,CASE WHEN p_kind='points' THEN 'برنامج النقاط' ELSE 'برنامج الأختام' END,p_kind,'active');
  INSERT INTO public.store_subscriptions(store_id) VALUES(new_id);
  INSERT INTO public.access_audit(target_user_id,store_id,action,assigned_role) VALUES(owner_id,new_id,'create_restaurant','owner');
  RETURN new_id;
END;
$$;

CREATE FUNCTION admin_create_owner(p_name text,p_email text,p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; target uuid; verified boolean;
BEGIN
  actor := public.business_actor();
  IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  SELECT id,email_verified INTO target,verified FROM public.auth_users WHERE email=lower(btrim(p_email));
  IF target IS NOT NULL THEN
    IF NOT verified THEN RAISE EXCEPTION 'existing account must verify email first' USING ERRCODE='22023'; END IF;
    RETURN target;
  END IF;
  IF length(p_hash)<32 THEN RAISE EXCEPTION 'invalid password hash' USING ERRCODE='22023'; END IF;
  INSERT INTO public.auth_users(name,email,email_verified) VALUES(btrim(p_name),lower(btrim(p_email)),true) RETURNING id INTO target;
  INSERT INTO public.auth_accounts(user_id,account_id,provider_id,password) VALUES(target,target::text,'credential',p_hash);
  INSERT INTO public.access_audit(target_user_id,action,assigned_role) VALUES(target,'admin_create_owner','user');
  RETURN target;
END;
$$;

CREATE FUNCTION activate_test_subscription(p_store uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; current_end timestamptz; current_status text;
BEGIN
  actor := public.business_actor();
  IF current_setting('app.test_mode',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'test activation disabled' USING ERRCODE='42501'; END IF;
  IF public.business_is_admin() THEN
    PERFORM set_config('app.store_id',p_store::text,true);
    PERFORM 1 FROM public.stores WHERE id=p_store AND status='active' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'active restaurant required' USING ERRCODE='22023'; END IF;
  ELSE PERFORM public.require_restaurant_access(p_store); END IF;
  SELECT expires_at,status INTO current_end,current_status FROM public.store_subscriptions WHERE store_id=p_store FOR UPDATE;
  IF current_status='active' AND current_end>now() THEN RETURN current_end; END IF;
  current_end := now()+interval '30 days';
  INSERT INTO public.store_subscriptions(store_id,status,activation_mode,activated_at,expires_at,activated_by)
  VALUES(p_store,'active','test',now(),current_end,actor)
  ON CONFLICT(store_id) DO UPDATE SET status='active',activation_mode='test',activated_at=now(),expires_at=EXCLUDED.expires_at,activated_by=actor;
  INSERT INTO public.subscription_events(store_id,actor_id,mode) VALUES(p_store,actor,'test');
  RETURN current_end;
END;
$$;

CREATE FUNCTION admin_set_restaurant_status(p_store uuid,p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid;
BEGIN
  actor := public.business_actor();
  IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  IF p_status NOT IN ('active','suspended') THEN RAISE EXCEPTION 'invalid status' USING ERRCODE='22023'; END IF;
  PERFORM set_config('app.store_id',p_store::text,true);
  UPDATE public.stores SET status=p_status WHERE id=p_store;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown restaurant' USING ERRCODE='22023'; END IF;
  INSERT INTO public.access_audit(target_user_id,store_id,action) VALUES(actor,p_store,'restaurant_'||p_status);
END;
$$;

CREATE FUNCTION platform_user_directory() RETURNS TABLE(id uuid,name text,email text,role text,disabled boolean,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.business_actor();
  IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT u.id,u.display_name,u.email,u.platform_role,u.disabled_at IS NOT NULL,u.created_at FROM public.app_users u ORDER BY u.created_at DESC LIMIT 500;
END;
$$;

CREATE FUNCTION update_restaurant(p_store uuid,p_name text,p_phone text,p_address text,p_kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE old_kind text;
BEGIN
  PERFORM public.require_restaurant_access(p_store);
  IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR p_kind NOT IN ('points','stamps') THEN RAISE EXCEPTION 'invalid settings' USING ERRCODE='22023'; END IF;
  SELECT loyalty_kind INTO old_kind FROM public.stores WHERE id=p_store FOR UPDATE;
  IF old_kind<>p_kind AND (EXISTS(SELECT 1 FROM public.loyalty_entries WHERE store_id=p_store) OR EXISTS(SELECT 1 FROM public.rewards WHERE store_id=p_store)) THEN
    RAISE EXCEPTION 'program type cannot change after rewards or transactions exist' USING ERRCODE='22023';
  END IF;
  UPDATE public.stores SET name=btrim(p_name),phone=p_phone,address=p_address,loyalty_kind=p_kind WHERE id=p_store;
  UPDATE public.loyalty_programs SET kind=p_kind,name=CASE WHEN p_kind='points' THEN 'برنامج النقاط' ELSE 'برنامج الأختام' END WHERE store_id=p_store AND status='active';
END;
$$;

CREATE FUNCTION join_restaurant(p_store uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; customer uuid; program uuid; display text;
BEGIN
  actor := public.business_actor(); PERFORM set_config('app.store_id',p_store::text,true);
  PERFORM 1 FROM public.stores WHERE id=p_store AND status='active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.store_memberships WHERE store_id=p_store AND user_id=actor AND disabled_at IS NOT NULL) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.store_subscriptions WHERE store_id=p_store AND status='active' AND expires_at>now() FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'subscription inactive' USING ERRCODE='22023'; END IF;
  SELECT display_name INTO display FROM public.app_users WHERE id=actor;
  INSERT INTO public.customers(store_id,user_id,display_name) VALUES(p_store,actor,display)
  ON CONFLICT(store_id,user_id) DO UPDATE SET archived_at=NULL RETURNING id INTO customer;
  SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
  IF program IS NULL THEN RAISE EXCEPTION 'no active program' USING ERRCODE='22023'; END IF;
  INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,customer,program) ON CONFLICT(store_id,customer_id,program_id) DO NOTHING;
  RETURN customer;
END;
$$;

CREATE FUNCTION add_restaurant_customer(p_store uuid,p_name text,p_phone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE customer uuid; program uuid;
BEGIN
  PERFORM public.require_restaurant_access(p_store);
  IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR length(p_phone)>40 THEN RAISE EXCEPTION 'invalid customer' USING ERRCODE='22023'; END IF;
  SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
  IF program IS NULL THEN RAISE EXCEPTION 'no active program' USING ERRCODE='22023'; END IF;
  INSERT INTO public.customers(store_id,display_name,phone) VALUES(p_store,btrim(p_name),p_phone) RETURNING id INTO customer;
  INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,customer,program);
  RETURN customer;
END;
$$;

CREATE FUNCTION create_restaurant_reward(p_store uuid,p_name text,p_cost bigint) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE reward uuid; program uuid;
BEGIN
  PERFORM public.require_restaurant_access(p_store);
  IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR p_cost NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'invalid reward' USING ERRCODE='22023'; END IF;
  SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
  INSERT INTO public.rewards(store_id,program_id,name,cost) VALUES(p_store,program,btrim(p_name),p_cost) RETURNING id INTO reward;
  RETURN reward;
END;
$$;

CREATE FUNCTION record_restaurant_loyalty(p_store uuid,p_account uuid,p_kind text,p_amount bigint,p_reward uuid,p_key text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; program uuid; amount bigint; cost bigint; balance numeric; entry public.loyalty_entries%ROWTYPE; entry_id uuid;
BEGIN
  actor := public.require_restaurant_access(p_store,true);
  IF p_kind NOT IN ('earn','redeem') OR length(btrim(p_key)) NOT BETWEEN 1 AND 128 THEN RAISE EXCEPTION 'invalid operation' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.store_subscriptions WHERE store_id=p_store AND status='active' AND expires_at>now() FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'subscription inactive' USING ERRCODE='22023'; END IF;
  SELECT a.program_id INTO program FROM public.loyalty_accounts a JOIN public.customers c ON c.id=a.customer_id AND c.store_id=a.store_id
  JOIN public.loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id
  WHERE a.id=p_account AND a.store_id=p_store AND c.archived_at IS NULL AND p.status='active' FOR UPDATE OF a;
  IF program IS NULL THEN RAISE EXCEPTION 'invalid loyalty account' USING ERRCODE='22023'; END IF;
  IF p_kind='earn' THEN
    IF p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 1000000 OR p_reward IS NOT NULL THEN RAISE EXCEPTION 'invalid amount' USING ERRCODE='22023'; END IF;
    amount := p_amount;
  ELSE
    SELECT r.cost INTO cost FROM public.rewards r WHERE r.id=p_reward AND r.store_id=p_store AND r.program_id=program AND r.archived_at IS NULL FOR SHARE;
    IF cost IS NULL OR p_amount IS NOT NULL THEN RAISE EXCEPTION 'invalid reward' USING ERRCODE='22023'; END IF;
    amount := -cost;
  END IF;
  SELECT * INTO entry FROM public.loyalty_entries WHERE store_id=p_store AND request_key=p_key;
  IF FOUND THEN
    IF entry.account_id<>p_account OR entry.kind<>p_kind OR entry.amount<>amount OR entry.reward_id IS DISTINCT FROM p_reward THEN RAISE EXCEPTION 'request key reused for another operation' USING ERRCODE='22023'; END IF;
    RETURN entry.id;
  END IF;
  SELECT coalesce(sum(e.amount),0) INTO balance FROM public.loyalty_entries e WHERE e.store_id=p_store AND e.account_id=p_account;
  IF balance+amount<0 THEN RAISE EXCEPTION 'insufficient balance' USING ERRCODE='22023'; END IF;
  INSERT INTO public.loyalty_entries(store_id,program_id,account_id,actor_user_id,kind,amount,reward_id,request_key)
  VALUES(p_store,program,p_account,actor,p_kind,amount,p_reward,p_key) RETURNING id INTO entry_id;
  RETURN entry_id;
END;
$$;

DO $$ DECLARE fn record; BEGIN
  FOR fn IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN (
    'business_is_admin','business_is_authenticated','business_actor','require_restaurant_access','create_restaurant','admin_create_owner',
    'activate_test_subscription','admin_set_restaurant_status','platform_user_directory','update_restaurant','join_restaurant','add_restaurant_customer','create_restaurant_reward','record_restaurant_loyalty'
  ) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO lyora_app',fn.signature);
  END LOOP;
END $$;
