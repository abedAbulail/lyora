-- Keep new customer names on the same store-scoped identity that owns the card.
CREATE FUNCTION customer_login_phone_account(p_store uuid,p_phone text,p_session text,p_name text,p_signup boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; program uuid;
BEGIN
 IF p_phone !~ '^[1-9][0-9]{7,14}$' OR p_session !~ '^[0-9a-f]{64}$' OR (p_signup AND length(btrim(coalesce(p_name,''))) NOT BETWEEN 2 AND 80) THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id WHERE s.id=p_store AND s.status='active' AND sub.status='active' AND sub.expires_at>now()) THEN RETURN false; END IF;
 SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
 IF program IS NULL THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||p_phone,0));
 IF (SELECT count(*) FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=p_phone AND archived_at IS NULL)>1 THEN RETURN false; END IF;
 SELECT id INTO target FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=p_phone AND archived_at IS NULL;
 IF target IS NULL THEN
  IF NOT p_signup THEN RETURN false; END IF;
  INSERT INTO public.customers(store_id,phone,display_name) VALUES(p_store,p_phone,btrim(p_name)) RETURNING id INTO target;
 ELSE
  IF EXISTS(SELECT 1 FROM public.customers c JOIN public.app_users u ON u.id=c.user_id WHERE c.id=target AND u.disabled_at IS NOT NULL) THEN RETURN false; END IF;
  IF p_signup THEN UPDATE public.customers SET display_name=btrim(p_name) WHERE id=target AND store_id=p_store; END IF;
 END IF;
 INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,target,program) ON CONFLICT DO NOTHING;
 DELETE FROM public.customer_sessions WHERE expires_at<now();
 INSERT INTO public.customer_sessions(token_hash,store_id,customer_id) VALUES(p_session,p_store,target);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION customer_login_phone_account(uuid,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_login_phone_account(uuid,text,text,text,boolean) TO lyora_app;

CREATE FUNCTION customer_verify_code_account(p_id uuid,p_store uuid,p_hash text,p_session text,p_name text,p_signup boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE challenge public.customer_login_codes%ROWTYPE; target uuid; program uuid;
BEGIN
 SELECT * INTO challenge FROM public.customer_login_codes WHERE id=p_id AND store_id=p_store FOR UPDATE;
 IF NOT FOUND OR challenge.consumed OR challenge.expires_at<=now() OR challenge.attempts>=5 THEN RETURN false; END IF;
 UPDATE public.customer_login_codes SET attempts=attempts+1 WHERE id=p_id;
 IF challenge.code_hash<>p_hash OR p_session !~ '^[0-9a-f]{64}$' OR (p_signup AND length(btrim(coalesce(p_name,''))) NOT BETWEEN 2 AND 80) THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id WHERE s.id=p_store AND s.status='active' AND sub.status='active' AND sub.expires_at>now()) THEN RETURN false; END IF;
 SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
 IF program IS NULL THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||challenge.phone,0));
 IF (SELECT count(*) FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=challenge.phone AND archived_at IS NULL)>1 THEN RETURN false; END IF;
 SELECT id INTO target FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=challenge.phone AND archived_at IS NULL;
 IF target IS NULL THEN
  IF NOT p_signup THEN RETURN false; END IF;
  INSERT INTO public.customers(store_id,phone,display_name) VALUES(p_store,challenge.phone,btrim(p_name)) RETURNING id INTO target;
 ELSIF p_signup THEN
  UPDATE public.customers SET display_name=btrim(p_name) WHERE id=target AND store_id=p_store;
 END IF;
 INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,target,program) ON CONFLICT DO NOTHING;
 UPDATE public.customer_login_codes SET consumed=true WHERE id=p_id;
 INSERT INTO public.customer_sessions(token_hash,store_id,customer_id) VALUES(p_session,p_store,target);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION customer_verify_code_account(uuid,uuid,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_verify_code_account(uuid,uuid,text,text,text,boolean) TO lyora_app;

-- Keep the cache row and serial when design is saved so installed passes can be updated in place.
CREATE OR REPLACE FUNCTION restaurant_configure(p_store uuid,p_data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.restaurant_require(p_store,'owner');
 PERFORM public.update_restaurant(p_store,p_data->>'name',p_data->>'phone',p_data->>'address',p_data->>'kind');
 UPDATE public.stores SET logo_data=p_data->>'logo',primary_color=p_data->>'primaryColor',secondary_color=p_data->>'secondaryColor',text_color=coalesce(p_data->>'textColor',text_color),earning_mode=p_data->>'earningMode',earn_units=(p_data->>'earnUnits')::int,spend_amount=(p_data->>'spendAmount')::numeric,timezone=p_data->>'timezone',wallet_design=coalesce(p_data->'walletDesign',wallet_design) WHERE id=p_store;
END $$;

CREATE OR REPLACE FUNCTION customer_wallet_record(p_store uuid,p_hash text,p_payload jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE portal jsonb; target uuid; result jsonb;
BEGIN
 portal:=public.customer_portal(p_store,p_hash,1);
 SELECT id INTO STRICT target FROM public.customers WHERE store_id=p_store AND qr_token=portal->'card'->>'qr_token';
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||target::text,17));
 IF p_payload IS NOT NULL THEN
  IF jsonb_typeof(p_payload)<>'object' OR coalesce(p_payload->>'serialNumber','')='' OR coalesce(p_payload->>'applePass','')='' THEN RAISE EXCEPTION 'invalid wallet response' USING ERRCODE='22023'; END IF;
  INSERT INTO public.customer_wallet_passes(store_id,customer_id,payload) VALUES(p_store,target,p_payload)
  ON CONFLICT(store_id,customer_id) DO UPDATE SET payload=EXCLUDED.payload,created_at=now();
 END IF;
 SELECT payload INTO result FROM public.customer_wallet_passes WHERE store_id=p_store AND customer_id=target;
 RETURN result;
END $$;
