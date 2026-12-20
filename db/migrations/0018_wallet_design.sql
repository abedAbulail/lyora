ALTER TABLE stores
 ADD COLUMN wallet_design jsonb NOT NULL DEFAULT '{"phonePlacement":"secondary","qrPosition":"side","headerText":"","memberLabel":"","phoneLabel":"","barcodeAltText":"","backgroundColor":"","textColor":"","accentColor":""}'::jsonb
 CHECK(jsonb_typeof(wallet_design)='object' AND octet_length(wallet_design::text)<=2048);

CREATE OR REPLACE FUNCTION restaurant_configure(p_store uuid,p_data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.restaurant_require(p_store,'owner');
 PERFORM public.update_restaurant(p_store,p_data->>'name',p_data->>'phone',p_data->>'address',p_data->>'kind');
 UPDATE public.stores SET logo_data=p_data->>'logo',primary_color=p_data->>'primaryColor',secondary_color=p_data->>'secondaryColor',text_color=coalesce(p_data->>'textColor',text_color),earning_mode=p_data->>'earningMode',earn_units=(p_data->>'earnUnits')::int,spend_amount=(p_data->>'spendAmount')::numeric,timezone=p_data->>'timezone',wallet_design=coalesce(p_data->'walletDesign',wallet_design) WHERE id=p_store;
 DELETE FROM public.customer_wallet_passes WHERE store_id=p_store;
END $$;

DROP FUNCTION customer_store_info(text,uuid);
CREATE FUNCTION customer_store_info(p_slug text DEFAULT NULL,p_store uuid DEFAULT NULL)
RETURNS TABLE(id uuid,name text,slug text,subscription_active boolean,primary_color text,secondary_color text,text_color text,logo_data text,wallet_design jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.name,s.slug,coalesce(sub.status='active' AND sub.expires_at>now(),false),s.primary_color,s.secondary_color,s.text_color,s.logo_data,s.wallet_design
 FROM public.stores s LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.status='active' AND s.deleted_at IS NULL
 AND (p_slug IS NULL OR s.slug=p_slug) AND (p_store IS NULL OR s.id=p_store);
$$;
REVOKE ALL ON FUNCTION customer_store_info(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_store_info(text,uuid) TO lyora_app;
