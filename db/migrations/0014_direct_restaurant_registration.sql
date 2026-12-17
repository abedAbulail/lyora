-- Direct restaurant registration is independent of email ownership verification.
ALTER TABLE auth_users ADD COLUMN restaurant_ready boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION business_is_authenticated() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id
 WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.disabled_at IS NULL AND (a.email_verified OR a.restaurant_ready));
$$;
CREATE OR REPLACE FUNCTION business_actor() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT u.id INTO actor FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id
 WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.disabled_at IS NULL AND (a.email_verified OR a.restaurant_ready) FOR SHARE OF u;
 IF actor IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;

CREATE OR REPLACE FUNCTION create_restaurant(p_name text,p_kind text,p_phone text DEFAULT '',p_address text DEFAULT '',p_owner uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; owner_id uuid; new_id uuid:=gen_random_uuid();
BEGIN
 actor:=public.business_actor();owner_id:=coalesce(p_owner,actor);
 IF owner_id<>actor AND NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 IF length(btrim(p_name)) NOT BETWEEN 2 AND 80 OR p_kind NOT IN ('points','stamps') THEN RAISE EXCEPTION 'invalid restaurant' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.app_users u JOIN public.auth_users a ON a.id=u.auth_user_id WHERE u.id=owner_id AND u.disabled_at IS NULL AND (a.email_verified OR a.restaurant_ready);
 IF NOT FOUND THEN RAISE EXCEPTION 'verified owner required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('app.store_id',new_id::text,true);
 INSERT INTO public.stores(id,name,slug,phone,address,loyalty_kind) VALUES(new_id,btrim(p_name),'restaurant-'||replace(new_id::text,'-',''),p_phone,p_address,p_kind);
 INSERT INTO public.store_memberships(store_id,user_id,role) VALUES(new_id,owner_id,'owner');
 INSERT INTO public.loyalty_programs(store_id,name,kind,status) VALUES(new_id,'Loyalty',p_kind,'active');
 INSERT INTO public.store_subscriptions(store_id) VALUES(new_id);
 INSERT INTO public.access_audit(target_user_id,store_id,action,assigned_role) VALUES(owner_id,new_id,'create_restaurant','owner');
 RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION admin_create_owner(p_name text,p_email text,p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; target uuid; ready boolean;
BEGIN
 actor:=public.business_actor();
 IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT id,(email_verified OR restaurant_ready) INTO target,ready FROM public.auth_users WHERE email=lower(btrim(p_email));
 IF target IS NOT NULL THEN
  IF NOT ready THEN RAISE EXCEPTION 'existing account must verify email first' USING ERRCODE='22023'; END IF;
  RETURN target;
 END IF;
 IF length(p_hash)<32 THEN RAISE EXCEPTION 'invalid password hash' USING ERRCODE='22023'; END IF;
 INSERT INTO public.auth_users(name,email,email_verified) VALUES(btrim(p_name),lower(btrim(p_email)),true) RETURNING id INTO target;
 INSERT INTO public.auth_accounts(user_id,account_id,provider_id,password) VALUES(target,target::text,'credential',p_hash);
 INSERT INTO public.access_audit(target_user_id,action,assigned_role) VALUES(target,'admin_create_owner','user');
 RETURN target;
END $$;

CREATE OR REPLACE FUNCTION provision_registered_restaurant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE data jsonb; business uuid; reward jsonb;
BEGIN
 IF (NEW.email_verified OR NEW.restaurant_ready) AND NEW.restaurant_setup IS NOT NULL THEN
  data:=NEW.restaurant_setup::jsonb;
  PERFORM set_config('app.user_id',NEW.id::text,true);
  business:=public.create_restaurant(data->>'name',data->>'kind',data->>'phone',data->>'address');
  PERFORM public.restaurant_configure(business,data);
  FOR reward IN SELECT value FROM jsonb_array_elements(data->'rewards') LOOP
   PERFORM public.restaurant_reward(business,NULL,reward||jsonb_build_object('active',true));
  END LOOP;
  UPDATE public.auth_users SET restaurant_setup=NULL WHERE id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER registration_restaurant ON auth_users;
CREATE TRIGGER registration_restaurant AFTER INSERT OR UPDATE OF email_verified,restaurant_ready ON auth_users
FOR EACH ROW EXECUTE FUNCTION provision_registered_restaurant();

-- Finish previously pending restaurant registrations without claiming that the
-- email has been verified. Existing personal accounts are not promoted.
UPDATE auth_users SET restaurant_ready=true WHERE restaurant_setup IS NOT NULL AND NOT restaurant_ready;
