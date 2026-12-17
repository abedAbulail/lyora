-- Null retains automatic text colors until an owner saves an explicit choice.
ALTER TABLE stores ADD COLUMN text_color text CHECK(text_color IS NULL OR text_color ~ '^#[0-9a-fA-F]{6}$');

CREATE OR REPLACE FUNCTION restaurant_configure(p_store uuid,p_data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.restaurant_require(p_store,'owner');
 PERFORM public.update_restaurant(p_store,p_data->>'name',p_data->>'phone',p_data->>'address',p_data->>'kind');
 UPDATE public.stores SET logo_data=p_data->>'logo',primary_color=p_data->>'primaryColor',secondary_color=p_data->>'secondaryColor',text_color=coalesce(p_data->>'textColor',text_color),earning_mode=p_data->>'earningMode',earn_units=(p_data->>'earnUnits')::int,spend_amount=(p_data->>'spendAmount')::numeric,timezone=p_data->>'timezone' WHERE id=p_store;
END $$;

-- Public store identity may include only the branding already shown on loyalty cards.
DROP FUNCTION customer_store_info(text,uuid);
CREATE FUNCTION customer_store_info(p_slug text DEFAULT NULL,p_store uuid DEFAULT NULL)
RETURNS TABLE(id uuid,name text,slug text,subscription_active boolean,primary_color text,secondary_color text,text_color text,logo_data text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.name,s.slug,coalesce(sub.status='active' AND sub.expires_at>now(),false),s.primary_color,s.secondary_color,s.text_color,s.logo_data
 FROM public.stores s LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.status='active' AND s.deleted_at IS NULL
 AND (p_slug IS NULL OR s.slug=p_slug) AND (p_store IS NULL OR s.id=p_store);
$$;
REVOKE ALL ON FUNCTION customer_store_info(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_store_info(text,uuid) TO lyora_app;

CREATE OR REPLACE FUNCTION customer_portal(p_store uuid,p_hash text,p_page integer DEFAULT 1) RETURNS jsonb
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
 'primary_color',s.primary_color,'secondary_color',s.secondary_color,'text_color',s.text_color,'logo_data',s.logo_data,'timezone',s.timezone,'qr_token',c.qr_token,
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
