-- Public store identity may include only the branding already shown on loyalty cards.
DROP FUNCTION customer_store_info(text,uuid);
CREATE FUNCTION customer_store_info(p_slug text DEFAULT NULL,p_store uuid DEFAULT NULL)
RETURNS TABLE(id uuid,name text,slug text,subscription_active boolean,primary_color text,secondary_color text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.name,s.slug,coalesce(sub.status='active' AND sub.expires_at>now(),false),s.primary_color,s.secondary_color
 FROM public.stores s LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.status='active' AND s.deleted_at IS NULL
 AND (p_slug IS NULL OR s.slug=p_slug) AND (p_store IS NULL OR s.id=p_store);
$$;
REVOKE ALL ON FUNCTION customer_store_info(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_store_info(text,uuid) TO lyora_app;
