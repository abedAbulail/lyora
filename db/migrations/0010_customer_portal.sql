-- Customer authentication is deliberately scoped to a customer and store. It
-- cannot create a staff identity or authenticate to the business APIs.
ALTER TABLE customers ADD COLUMN qr_token text NOT NULL DEFAULT replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
CREATE UNIQUE INDEX customers_qr_token ON customers(qr_token);
ALTER TABLE rewards ADD COLUMN description text NOT NULL DEFAULT '' CHECK(length(description)<=500);
CREATE TABLE customer_login_codes (
 id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores(id), phone text NOT NULL,
 code_hash text NOT NULL, attempts integer NOT NULL DEFAULT 0, consumed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
CREATE INDEX customer_codes_phone ON customer_login_codes(store_id,phone,created_at);
CREATE INDEX customer_codes_time ON customer_login_codes(created_at);
CREATE TABLE customer_sessions (
 token_hash text PRIMARY KEY, store_id uuid NOT NULL, customer_id uuid NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 FOREIGN KEY(store_id,customer_id) REFERENCES customers(store_id,id)
);
CREATE INDEX customer_sessions_expiry ON customer_sessions(expires_at);
REVOKE ALL ON customer_login_codes,customer_sessions FROM PUBLIC,lyora_app;

CREATE FUNCTION customer_store_directory() RETURNS TABLE(id uuid,name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.name FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.status='active' AND sub.status='active' AND sub.expires_at>now() ORDER BY s.name,s.id;
$$;

CREATE FUNCTION customer_request_code(p_id uuid,p_store uuid,p_phone text,p_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_phone !~ '^[0-9]{8,15}$' OR p_hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(1280919380);
 -- Global cap also bounds SMS costs without trusting spoofable IP headers.
 IF (SELECT count(*) FROM public.customer_login_codes WHERE created_at>now()-interval '1 minute')>=100
 OR (SELECT count(*) FROM public.customer_login_codes WHERE store_id=p_store AND phone=p_phone AND created_at>now()-interval '1 hour')>=5
 OR EXISTS(SELECT 1 FROM public.customer_login_codes WHERE store_id=p_store AND phone=p_phone AND created_at>now()-interval '1 minute') THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.id=p_store AND s.status='active' AND sub.status='active' AND sub.expires_at>now()) THEN RETURN false; END IF;
 UPDATE public.customer_login_codes SET consumed=true WHERE store_id=p_store AND phone=p_phone AND NOT consumed;
 INSERT INTO public.customer_login_codes(id,store_id,phone,code_hash) VALUES(p_id,p_store,p_phone,p_hash);
 DELETE FROM public.customer_login_codes WHERE created_at<now()-interval '1 day';
 DELETE FROM public.customer_sessions WHERE expires_at<now();
 RETURN true;
END $$;

CREATE FUNCTION customer_verify_code(p_id uuid,p_store uuid,p_hash text,p_session text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE challenge public.customer_login_codes%ROWTYPE; target uuid; program uuid;
BEGIN
 SELECT * INTO challenge FROM public.customer_login_codes WHERE id=p_id AND store_id=p_store FOR UPDATE;
 IF NOT FOUND OR challenge.consumed OR challenge.expires_at<=now() OR challenge.attempts>=5 THEN RETURN false; END IF;
 UPDATE public.customer_login_codes SET attempts=attempts+1 WHERE id=p_id;
 IF challenge.code_hash<>p_hash OR p_session !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id WHERE s.id=p_store AND s.status='active' AND sub.status='active' AND sub.expires_at>now()) THEN RETURN false; END IF;
 SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
 IF program IS NULL THEN RETURN false; END IF;
 -- Same lock and normalization as the employee's first-purchase enrollment.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||challenge.phone,0));
 IF (SELECT count(*) FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=challenge.phone AND archived_at IS NULL)>1 THEN RETURN false; END IF;
 SELECT id INTO target FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=challenge.phone AND archived_at IS NULL;
 IF target IS NULL THEN
  INSERT INTO public.customers(store_id,phone,display_name) VALUES(p_store,challenge.phone,'Customer') RETURNING id INTO target;
 END IF;
 INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,target,program) ON CONFLICT DO NOTHING;
 UPDATE public.customer_login_codes SET consumed=true WHERE id=p_id;
 INSERT INTO public.customer_sessions(token_hash,store_id,customer_id) VALUES(p_session,p_store,target);
 RETURN true;
END $$;

CREATE FUNCTION customer_logout(p_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DELETE FROM public.customer_sessions WHERE token_hash=p_hash;
$$;

CREATE FUNCTION customer_portal(p_store uuid,p_hash text,p_page integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; account uuid; program uuid; result jsonb;
BEGIN
 IF p_page NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'invalid page' USING ERRCODE='22023'; END IF;
 SELECT c.id INTO target FROM public.customer_sessions sess JOIN public.customers c ON c.id=sess.customer_id AND c.store_id=sess.store_id
 WHERE sess.token_hash=p_hash AND sess.store_id=p_store AND sess.expires_at>now() AND c.archived_at IS NULL
 AND (c.user_id IS NULL OR EXISTS(SELECT 1 FROM public.app_users u WHERE u.id=c.user_id AND u.disabled_at IS NULL));
 IF target IS NULL AND public.business_is_authenticated() THEN
  SELECT c.id INTO target FROM public.customers c WHERE c.store_id=p_store AND c.user_id=public.business_actor() AND c.archived_at IS NULL;
 END IF;
 IF target IS NULL OR NOT EXISTS(SELECT 1 FROM public.stores WHERE id=p_store AND status='active') THEN RAISE EXCEPTION 'customer authentication required' USING ERRCODE='42501'; END IF;
 SELECT a.id,a.program_id INTO account,program FROM public.loyalty_accounts a JOIN public.loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id
 WHERE a.store_id=p_store AND a.customer_id=target AND p.status='active';
 IF account IS NULL THEN RAISE EXCEPTION 'no active card' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('card',jsonb_build_object('name',s.name,'display_name',c.display_name,'phone',c.phone,'loyalty_kind',p.kind,
 'primary_color',s.primary_color,'secondary_color',s.secondary_color,'logo_data',s.logo_data,'timezone',s.timezone,'qr_token',c.qr_token,
 'balance',(SELECT coalesce(sum(amount),0)::text FROM public.loyalty_entries WHERE store_id=p_store AND account_id=account),
 'total_earned',(SELECT coalesce(sum(amount),0)::text FROM public.loyalty_entries WHERE store_id=p_store AND account_id=account AND kind='earn')),
 'rewards',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.cost::bigint,r.id) FROM
 (SELECT rw.id,rw.name,rw.description,rw.image_data,rw.cost::text,rw.enabled AND rw.archived_at IS NULL AND rw.deleted_at IS NULL AS active,
 (SELECT count(*)::int FROM public.loyalty_entries e WHERE e.store_id=p_store AND e.account_id=account AND e.reward_id=rw.id AND e.kind='redeem') AS redeemed
 FROM public.rewards rw WHERE rw.store_id=p_store AND rw.program_id=program AND
 ((rw.enabled AND rw.archived_at IS NULL AND rw.deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.loyalty_entries e WHERE e.store_id=p_store AND e.account_id=account AND e.reward_id=rw.id))) r),'[]'),
 'entries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC,e.id DESC) FROM
 (SELECT le.id,le.kind,le.amount::text,le.created_at,le.note,rw.name AS reward,coalesce(m.employee_name,u.display_name) AS actor
 FROM public.loyalty_entries le LEFT JOIN public.rewards rw ON rw.id=le.reward_id AND rw.store_id=le.store_id
 LEFT JOIN public.store_memberships m ON m.store_id=le.store_id AND m.user_id=le.actor_user_id LEFT JOIN public.app_users u ON u.id=le.actor_user_id
 WHERE le.store_id=p_store AND le.account_id=account ORDER BY le.created_at DESC,le.id DESC LIMIT 20 OFFSET (p_page-1)*20) e),'[]'),
 'total_entries',(SELECT count(*)::int FROM public.loyalty_entries WHERE store_id=p_store AND account_id=account),'page',p_page)
 INTO result FROM public.customers c JOIN public.stores s ON s.id=c.store_id JOIN public.loyalty_programs p ON p.id=program WHERE c.id=target AND c.store_id=p_store;
 RETURN result;
END $$;

CREATE FUNCTION customer_qr(p_store uuid,p_customer uuid DEFAULT NULL,p_token text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.restaurant_require(p_store,'customers');
 SELECT jsonb_build_object('customerId',id,'token',qr_token) INTO result FROM public.customers
 WHERE store_id=p_store AND archived_at IS NULL AND ((p_customer IS NOT NULL AND id=p_customer) OR (p_customer IS NULL AND qr_token=p_token));
 IF result IS NULL THEN RAISE EXCEPTION 'invalid QR' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;

-- First purchase by phone: customer creation and ledger award commit together.
ALTER FUNCTION restaurant_reward(uuid,uuid,jsonb,boolean) RENAME TO restaurant_reward_base;
REVOKE EXECUTE ON FUNCTION restaurant_reward_base(uuid,uuid,jsonb,boolean) FROM lyora_app;
CREATE FUNCTION restaurant_reward(p_store uuid,p_reward uuid,p_data jsonb,p_delete boolean DEFAULT false) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid;
BEGIN
 IF length(coalesce(p_data->>'description',''))>500 THEN RAISE EXCEPTION 'description too long' USING ERRCODE='22023'; END IF;
 target:=public.restaurant_reward_base(p_store,p_reward,p_data,p_delete);
 IF NOT p_delete THEN UPDATE public.rewards SET description=coalesce(p_data->>'description','') WHERE store_id=p_store AND id=target; END IF;
 RETURN target;
END $$;
CREATE FUNCTION restaurant_purchase(p_store uuid,p_data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE customer uuid; account uuid;
BEGIN
 PERFORM public.restaurant_require(p_store,'earn');
 customer:=public.restaurant_customer(p_store,coalesce(nullif(p_data->>'name',''),'Customer'),p_data->>'phone');
 SELECT a.id INTO account FROM public.loyalty_accounts a JOIN public.loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id
 WHERE a.store_id=p_store AND a.customer_id=customer AND p.status='active';
 RETURN public.restaurant_transaction(p_store,(p_data-'phone'-'name')||jsonb_build_object('action','earn','accountId',account));
END $$;

DO $$ DECLARE fn record; BEGIN
 FOR fn IN SELECT oid::regprocedure AS signature FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN
 ('restaurant_reward','customer_store_directory','customer_request_code','customer_verify_code','customer_logout','customer_portal','customer_qr','restaurant_purchase') LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO lyora_app',fn.signature);
 END LOOP;
END $$;
