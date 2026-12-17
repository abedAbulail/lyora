-- Temporary phone-only login, explicitly requested for the current rollout.
-- Session scope and all loyalty/staff authorization remain unchanged.
CREATE FUNCTION customer_login_phone(p_store uuid,p_phone text,p_session text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; program uuid;
BEGIN
 IF p_phone !~ '^[1-9][0-9]{7,14}$' OR p_session !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores s JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.id=p_store AND s.status='active' AND sub.status='active' AND sub.expires_at>now()) THEN RETURN false; END IF;
 SELECT id INTO program FROM public.loyalty_programs WHERE store_id=p_store AND status='active';
 IF program IS NULL THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||p_phone,0));
 IF (SELECT count(*) FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=p_phone AND archived_at IS NULL)>1 THEN RETURN false; END IF;
 SELECT id INTO target FROM public.customers WHERE store_id=p_store AND regexp_replace(phone,'[^0-9]','','g')=p_phone AND archived_at IS NULL;
 IF target IS NULL THEN
  INSERT INTO public.customers(store_id,phone,display_name) VALUES(p_store,p_phone,'Customer') RETURNING id INTO target;
 ELSIF EXISTS(SELECT 1 FROM public.customers c JOIN public.app_users u ON u.id=c.user_id WHERE c.id=target AND u.disabled_at IS NOT NULL) THEN RETURN false;
 END IF;
 INSERT INTO public.loyalty_accounts(store_id,customer_id,program_id) VALUES(p_store,target,program) ON CONFLICT DO NOTHING;
 DELETE FROM public.customer_sessions WHERE expires_at<now();
 INSERT INTO public.customer_sessions(token_hash,store_id,customer_id) VALUES(p_session,p_store,target);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION customer_login_phone(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_login_phone(uuid,text,text) TO lyora_app;
