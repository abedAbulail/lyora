ALTER TABLE stores ADD COLUMN logo_data text NOT NULL DEFAULT '' CHECK(length(logo_data)<=200000);
ALTER TABLE stores ADD COLUMN primary_color text NOT NULL DEFAULT '#18181b' CHECK(primary_color ~ '^#[0-9a-fA-F]{6}$');
ALTER TABLE stores ADD COLUMN secondary_color text NOT NULL DEFAULT '#f4f4f5' CHECK(secondary_color ~ '^#[0-9a-fA-F]{6}$');
ALTER TABLE stores ADD COLUMN earning_mode text NOT NULL DEFAULT 'purchase' CHECK(earning_mode IN ('purchase','visit'));
ALTER TABLE stores ADD COLUMN earn_units integer NOT NULL DEFAULT 1 CHECK(earn_units BETWEEN 1 AND 1000000);
ALTER TABLE stores ADD COLUMN spend_amount numeric(12,2) NOT NULL DEFAULT 1 CHECK(spend_amount>0);
ALTER TABLE stores ADD COLUMN timezone text NOT NULL DEFAULT 'Africa/Cairo' CHECK(timezone IN ('Africa/Cairo','Asia/Riyadh','Asia/Dubai','UTC','Europe/London','America/New_York'));
ALTER TABLE auth_users ADD COLUMN restaurant_setup text CHECK(length(restaurant_setup)<=2000000);
ALTER TABLE store_memberships ADD COLUMN employee_name text CHECK(length(employee_name) BETWEEN 2 AND 80);
ALTER TABLE store_memberships ADD COLUMN employee_phone text NOT NULL DEFAULT '' CHECK(length(employee_phone)<=40);
ALTER TABLE store_memberships ADD COLUMN permissions text[] NOT NULL DEFAULT ARRAY['customers','earn','deduct','redeem','history'] CHECK(permissions <@ ARRAY['customers','earn','deduct','redeem','history']::text[]);
ALTER TABLE rewards ADD COLUMN image_data text NOT NULL DEFAULT '' CHECK(length(image_data)<=200000);
ALTER TABLE rewards ADD COLUMN enabled boolean NOT NULL DEFAULT true;
ALTER TABLE rewards ADD COLUMN deleted_at timestamptz;
-- Prevent new duplicate phone registrations; historic duplicates remain searchable.
CREATE INDEX customers_phone_search ON customers(store_id,(regexp_replace(phone,'[^0-9]','','g')));
CREATE INDEX restaurant_membership_status ON store_memberships(store_id,role,disabled_at);
-- Audit image changes without duplicating base64 payloads in every event/report.
CREATE OR REPLACE FUNCTION capture_platform_activity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE record_data jsonb; previous_data jsonb; business uuid;
BEGIN
 record_data := (CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END)-'logo_data'-'image_data';
 previous_data := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD)-'logo_data'-'image_data' ELSE NULL END;
 business := CASE WHEN TG_TABLE_NAME='stores' THEN (record_data->>'id')::uuid ELSE (record_data->>'store_id')::uuid END;
 INSERT INTO public.platform_activity(store_id,actor_user_id,action,details) VALUES(business,nullif(current_setting('app.user_id',true),'')::uuid,CASE WHEN TG_TABLE_NAME='access_audit' THEN record_data->>'action' ELSE TG_TABLE_NAME||'.'||lower(TG_OP) END,jsonb_build_object('record',record_data,'previous',previous_data));
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE FUNCTION restaurant_require(p_store uuid,p_permission text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; member public.store_memberships%ROWTYPE;
BEGIN
 actor:=public.business_actor();PERFORM set_config('app.store_id',p_store::text,true);
 PERFORM 1 FROM public.stores WHERE id=p_store AND status='active' AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO member FROM public.store_memberships WHERE store_id=p_store AND user_id=actor AND disabled_at IS NULL FOR SHARE;
 IF member.user_id IS NULL OR (member.role<>'owner' AND (p_permission='owner' OR (p_permission IS NOT NULL AND NOT p_permission=ANY(member.permissions)))) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501';END IF;
 RETURN actor;
END $$;

CREATE FUNCTION restaurant_configure(p_store uuid,p_data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.restaurant_require(p_store,'owner');
 PERFORM public.update_restaurant(p_store,p_data->>'name',p_data->>'phone',p_data->>'address',p_data->>'kind');
 UPDATE public.stores SET logo_data=p_data->>'logo',primary_color=p_data->>'primaryColor',secondary_color=p_data->>'secondaryColor',earning_mode=p_data->>'earningMode',earn_units=(p_data->>'earnUnits')::int,spend_amount=(p_data->>'spendAmount')::numeric,timezone=p_data->>'timezone' WHERE id=p_store;
END $$;

CREATE FUNCTION provision_registered_restaurant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb; business uuid; reward jsonb;
BEGIN
 IF NEW.email_verified AND NOT OLD.email_verified AND NEW.restaurant_setup IS NOT NULL THEN
  data:=NEW.restaurant_setup::jsonb;
  PERFORM set_config('app.user_id',NEW.id::text,true);
  business:=public.create_restaurant(data->>'name',data->>'kind',data->>'phone',data->>'address');
  PERFORM public.restaurant_configure(business,data);
  FOR reward IN SELECT value FROM jsonb_array_elements(data->'rewards') LOOP
   INSERT INTO public.rewards(store_id,program_id,name,cost,image_data) SELECT business,id,reward->>'name',(reward->>'cost')::bigint,reward->>'image' FROM public.loyalty_programs WHERE store_id=business AND status='active';
  END LOOP;
  UPDATE public.auth_users SET restaurant_setup=NULL WHERE id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER registration_restaurant AFTER UPDATE OF email_verified ON auth_users FOR EACH ROW EXECUTE FUNCTION provision_registered_restaurant();

CREATE FUNCTION restaurant_employee(p_store uuid,p_user uuid,p_data jsonb,p_hash text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; target uuid; mail text; existing_role text;
BEGIN
 actor:=public.restaurant_require(p_store,'owner');mail:=lower(btrim(p_data->>'email'));
 IF p_user IS NULL THEN
  IF EXISTS(SELECT 1 FROM public.auth_users WHERE email=mail) THEN RAISE EXCEPTION 'email already registered; use a different employee email' USING ERRCODE='22023';END IF;
  IF p_hash IS NULL OR length(p_hash)<32 THEN RAISE EXCEPTION 'initial password required' USING ERRCODE='22023';END IF;
  INSERT INTO public.auth_users(name,email,email_verified) VALUES(p_data->>'name',mail,true) RETURNING id INTO target;
  INSERT INTO public.auth_accounts(user_id,account_id,provider_id,password) VALUES(target,target::text,'credential',p_hash);
  INSERT INTO public.store_memberships(store_id,user_id,role,employee_name,employee_phone,permissions,disabled_at) VALUES(p_store,target,'employee',p_data->>'name',p_data->>'phone',ARRAY(SELECT jsonb_array_elements_text(p_data->'permissions')),CASE WHEN (p_data->>'active')::boolean THEN NULL ELSE now() END);
 ELSE
  SELECT role INTO existing_role FROM public.store_memberships WHERE store_id=p_store AND user_id=p_user FOR UPDATE;
  IF existing_role IS DISTINCT FROM 'employee' THEN RAISE EXCEPTION 'employee not found' USING ERRCODE='22023';END IF;
  SELECT email INTO mail FROM public.auth_users WHERE id=p_user;
  IF mail IS DISTINCT FROM lower(btrim(p_data->>'email')) THEN RAISE EXCEPTION 'login email is immutable; use account recovery to change credentials' USING ERRCODE='22023';END IF;
  -- Profile/permissions are local to this restaurant; never modify a shared global identity.
  UPDATE public.store_memberships SET employee_name=p_data->>'name',employee_phone=p_data->>'phone',permissions=ARRAY(SELECT jsonb_array_elements_text(p_data->'permissions')),disabled_at=CASE WHEN (p_data->>'active')::boolean THEN NULL ELSE now() END WHERE store_id=p_store AND user_id=p_user;
  target:=p_user;
 END IF;
 RETURN target;
END $$;

CREATE FUNCTION restaurant_customer(p_store uuid,p_name text,p_phone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; program uuid; normalized text;
BEGIN
 PERFORM public.restaurant_require(p_store,'customers');
 normalized:=regexp_replace(p_phone,'[^0-9]','','g');
 IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR length(normalized) NOT BETWEEN 4 AND 20 THEN RAISE EXCEPTION 'invalid customer' USING ERRCODE='22023';END IF;
 -- Serialize the normalized phone within this restaurant without blocking other restaurants.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||normalized,0));
 SELECT id INTO target FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=normalized AND archived_at IS NULL ORDER BY created_at LIMIT 1;
 IF target IS NOT NULL THEN RETURN target;END IF;
 SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
 IF program IS NULL THEN RAISE EXCEPTION 'no active program' USING ERRCODE='22023';END IF;
 INSERT INTO public.customers(store_id,display_name,phone) VALUES(p_store,btrim(p_name),normalized) RETURNING id INTO target;
 INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,target,program);
 RETURN target;
END $$;

CREATE FUNCTION restaurant_reward(p_store uuid,p_reward uuid,p_data jsonb,p_delete boolean DEFAULT false) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; program uuid;
BEGIN
 PERFORM public.restaurant_require(p_store,'owner');
 IF p_reward IS NULL THEN
  SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
  INSERT INTO public.rewards(store_id,program_id,name,cost,image_data,enabled,archived_at) VALUES(p_store,program,p_data->>'name',(p_data->>'cost')::bigint,p_data->>'image',(p_data->>'active')::boolean,CASE WHEN (p_data->>'active')::boolean THEN NULL ELSE now() END) RETURNING id INTO target;
 ELSE
  UPDATE public.rewards SET name=CASE WHEN p_delete THEN name ELSE p_data->>'name' END,cost=CASE WHEN p_delete THEN cost ELSE (p_data->>'cost')::bigint END,image_data=CASE WHEN p_delete THEN image_data ELSE p_data->>'image' END,
  enabled=CASE WHEN p_delete THEN false ELSE (p_data->>'active')::boolean END,archived_at=CASE WHEN p_delete OR NOT (p_data->>'active')::boolean THEN now() ELSE NULL END,deleted_at=CASE WHEN p_delete THEN now() ELSE NULL END
  WHERE id=p_reward AND store_id=p_store AND deleted_at IS NULL RETURNING id INTO target;
  IF target IS NULL THEN RAISE EXCEPTION 'reward not found' USING ERRCODE='22023';END IF;
 END IF;
 RETURN target;
END $$;

-- Keep the established ledger's locking, server-owned costs, and replay protection.
ALTER FUNCTION record_restaurant_loyalty(uuid,uuid,text,bigint,uuid,text) RENAME TO record_restaurant_loyalty_base;
REVOKE EXECUTE ON FUNCTION record_restaurant_loyalty_base(uuid,uuid,text,bigint,uuid,text) FROM lyora_app;
CREATE FUNCTION record_restaurant_loyalty(p_store uuid,p_account uuid,p_kind text,p_amount bigint,p_reward uuid,p_key text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.restaurant_require(p_store,CASE WHEN p_kind='earn' THEN 'earn' ELSE 'redeem' END);
 RETURN public.record_restaurant_loyalty_base(p_store,p_account,p_kind,p_amount,p_reward,p_key);
END $$;
CREATE FUNCTION restaurant_transaction(p_store uuid,p_data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; operation text; amount bigint; current_balance numeric; program uuid; old public.loyalty_entries%ROWTYPE; target uuid; settings public.stores%ROWTYPE;
BEGIN
 operation:=p_data->>'action';actor:=public.restaurant_require(p_store,operation);
 SELECT * INTO settings FROM public.stores WHERE id=p_store;
 IF operation='earn' THEN
  IF p_data->>'spend' IS NOT NULL THEN
   IF settings.earning_mode<>'purchase' THEN RAISE EXCEPTION 'this program earns units per visit, not spend' USING ERRCODE='22023';END IF;
   amount:=floor((p_data->>'spend')::numeric/settings.spend_amount)*settings.earn_units;
  ELSE amount:=(p_data->>'amount')::bigint;END IF;
  IF amount NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'purchase does not earn any units or exceeds transaction limit' USING ERRCODE='22023';END IF;
  RETURN public.record_restaurant_loyalty(p_store,(p_data->>'accountId')::uuid,'earn',amount,NULL,p_data->>'requestKey');
 ELSIF operation='redeem' THEN
  RETURN public.record_restaurant_loyalty(p_store,(p_data->>'accountId')::uuid,'redeem',NULL,(p_data->>'rewardId')::uuid,p_data->>'requestKey');
 ELSIF operation<>'deduct' THEN RAISE EXCEPTION 'invalid operation' USING ERRCODE='22023';END IF;
 PERFORM 1 FROM public.store_subscriptions WHERE store_id=p_store AND status='active' AND expires_at>now() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'subscription inactive' USING ERRCODE='22023';END IF;
 SELECT a.program_id INTO program FROM public.loyalty_accounts a JOIN public.customers c ON c.id=a.customer_id AND c.store_id=a.store_id JOIN public.loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id
 WHERE a.id=(p_data->>'accountId')::uuid AND a.store_id=p_store AND c.archived_at IS NULL AND p.status='active' FOR UPDATE OF a;
 IF program IS NULL THEN RAISE EXCEPTION 'invalid loyalty account' USING ERRCODE='22023';END IF;
 amount:=(p_data->>'amount')::bigint;
 IF amount NOT BETWEEN 1 AND 1000000 OR length(btrim(p_data->>'note')) NOT BETWEEN 3 AND 240 THEN RAISE EXCEPTION 'invalid deduction' USING ERRCODE='22023';END IF;
 SELECT * INTO old FROM public.loyalty_entries WHERE store_id=p_store AND request_key=p_data->>'requestKey';
 IF FOUND THEN
  IF old.account_id<>(p_data->>'accountId')::uuid OR old.kind<>'adjustment' OR old.amount<>-amount OR old.note IS DISTINCT FROM p_data->>'note' THEN RAISE EXCEPTION 'request key reused for another operation' USING ERRCODE='22023';END IF;
  RETURN old.id;
 END IF;
 SELECT coalesce(sum(e.amount),0) INTO current_balance FROM public.loyalty_entries e WHERE e.store_id=p_store AND e.account_id=(p_data->>'accountId')::uuid;
 IF current_balance<amount THEN RAISE EXCEPTION 'insufficient balance' USING ERRCODE='22023';END IF;
 INSERT INTO public.loyalty_entries(store_id,program_id,account_id,actor_user_id,kind,amount,note,request_key) VALUES(p_store,program,(p_data->>'accountId')::uuid,actor,'adjustment',-amount,p_data->>'note',p_data->>'requestKey') RETURNING id INTO target;
 RETURN target;
END $$;

CREATE FUNCTION restaurant_records(p_store uuid,p_kind text) RETURNS SETOF jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; permission text; role_name text;
BEGIN
 permission:=CASE WHEN p_kind='employees' THEN 'owner' WHEN p_kind IN ('activity','transactions','dashboard') THEN 'history' WHEN p_kind IN ('customers','rewards') THEN 'customers' ELSE NULL END;
 actor:=public.restaurant_require(p_store,permission);
 IF p_kind='context' THEN
 RETURN QUERY SELECT to_jsonb(s)||jsonb_build_object('role',m.role,'permissions',m.permissions,'subscription_active',coalesce(sub.status='active' AND sub.expires_at>now(),false),'expires_at',sub.expires_at) FROM public.stores s JOIN public.store_memberships m ON m.store_id=s.id AND m.user_id=actor LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id WHERE s.id=p_store;
 ELSIF p_kind='employees' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT m.user_id AS id,coalesce(m.employee_name,u.display_name) AS name,m.employee_phone AS phone,u.email,m.permissions,m.disabled_at,m.created_at,u.disabled_at AS account_disabled_at FROM public.store_memberships m JOIN public.app_users u ON u.id=m.user_id WHERE m.store_id=p_store AND m.role='employee') r;
 ELSIF p_kind='customers' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT c.id,c.display_name AS name,c.phone,c.created_at,a.id AS account_id,coalesce(sum(e.amount),0)::text AS balance FROM public.customers c JOIN public.loyalty_accounts a ON a.customer_id=c.id AND a.store_id=c.store_id JOIN public.loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id AND p.status='active' LEFT JOIN public.loyalty_entries e ON e.account_id=a.id AND e.store_id=a.store_id WHERE c.store_id=p_store AND c.archived_at IS NULL GROUP BY c.id,a.id) r;
 ELSIF p_kind='rewards' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT r.*,r.cost::text AS units,(SELECT count(*) FROM public.loyalty_entries e WHERE e.store_id=p_store AND e.reward_id=r.id) AS redemptions FROM public.rewards r WHERE store_id=p_store AND deleted_at IS NULL) r;
 ELSIF p_kind='transactions' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT e.id,e.account_id,e.kind,e.amount::text AS amount,e.note,e.created_at,c.id AS customer_id,c.display_name AS customer,coalesce(m.employee_name,u.display_name) AS actor,r.name AS reward FROM public.loyalty_entries e JOIN public.loyalty_accounts a ON a.id=e.account_id AND a.store_id=e.store_id JOIN public.customers c ON c.id=a.customer_id AND c.store_id=e.store_id LEFT JOIN public.app_users u ON u.id=e.actor_user_id LEFT JOIN public.store_memberships m ON m.store_id=e.store_id AND m.user_id=e.actor_user_id LEFT JOIN public.rewards r ON r.id=e.reward_id AND r.store_id=e.store_id WHERE e.store_id=p_store) r;
 ELSIF p_kind='activity' THEN
 RETURN QUERY SELECT jsonb_build_object('id',a.id,'action',a.action,'created_at',a.created_at,'actor',coalesce(m.employee_name,u.display_name,'System'),'details',a.details) FROM public.platform_activity a LEFT JOIN public.app_users u ON u.id=a.actor_user_id LEFT JOIN public.store_memberships m ON m.store_id=p_store AND m.user_id=a.actor_user_id WHERE a.store_id=p_store;
 ELSE RAISE EXCEPTION 'invalid dataset' USING ERRCODE='22023';END IF;
END $$;
CREATE TRIGGER restaurant_customer_audit AFTER INSERT OR UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION capture_platform_activity();
CREATE TRIGGER restaurant_reward_audit AFTER INSERT OR UPDATE ON rewards FOR EACH ROW EXECUTE FUNCTION capture_platform_activity();
DO $$ DECLARE fn record; BEGIN
 FOR fn IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('restaurant_require','restaurant_configure','provision_registered_restaurant','restaurant_employee','restaurant_customer','restaurant_reward','record_restaurant_loyalty','restaurant_transaction','restaurant_records') LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
 IF fn.signature::text NOT LIKE 'provision_registered_restaurant%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO lyora_app',fn.signature);END IF;
 END LOOP;
END $$;
