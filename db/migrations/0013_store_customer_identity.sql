-- Restaurant names provide stable, unique public customer URLs.
ALTER TABLE stores DROP CONSTRAINT stores_slug_check;
ALTER TABLE stores ADD CONSTRAINT stores_slug_check CHECK (
 length(slug) BETWEEN 1 AND 100 AND slug=lower(slug) AND slug !~ '[/?#%[:space:][:cntrl:]]'
);
CREATE FUNCTION assign_store_slug() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE base text; candidate text; suffix integer:=1;
BEGIN
 IF NEW.slug IS NOT NULL AND NEW.slug <> 'restaurant-'||replace(NEW.id::text,'-','') THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(1280919381);
 base:=btrim(regexp_replace(regexp_replace(lower(normalize(btrim(NEW.name),NFKC)),'[[:cntrl:]]','','g'),'[[:space:][:punct:]]+','-','g'),'-');
 base:=left(base,80);
 IF base='' THEN base:='store'; END IF;
 IF base=ANY(ARRAY['admin','api','cards','customer','dashboard','restaurant','resturant','restaurants','stores','platform','login','register','onboarding','forgot-password','reset-password','verify-email','_next']) THEN base:='store-'||base; END IF;
 candidate:=base;
 WHILE EXISTS(SELECT 1 FROM public.stores WHERE slug=candidate AND id<>NEW.id) LOOP
  suffix:=suffix+1; candidate:=base||'-'||suffix::text;
 END LOOP;
 NEW.slug:=candidate;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION assign_store_slug() FROM PUBLIC;
CREATE TRIGGER store_public_slug BEFORE INSERT OR UPDATE OF slug ON stores FOR EACH ROW EXECUTE FUNCTION assign_store_slug();
-- Replace only the old machine-generated slugs; explicit existing slugs stay stable.
DO $$ DECLARE item record; BEGIN
 FOR item IN SELECT id FROM stores WHERE slug='restaurant-'||replace(id::text,'-','') ORDER BY created_at,id LOOP
  UPDATE stores SET slug=NULL WHERE id=item.id;
 END LOOP;
END $$;

-- Preserve duplicate profiles/history. Only empty unlinked duplicates can be
-- archived automatically; ambiguous financial histories require reconciliation.
DO $$ DECLARE item record; BEGIN
 FOR item IN SELECT id,store_id FROM (
  SELECT id,store_id,row_number() OVER(PARTITION BY store_id,regexp_replace(phone,'[^0-9]','','g') ORDER BY (user_id IS NOT NULL) DESC,created_at,id) AS position
  FROM customers WHERE archived_at IS NULL AND nullif(regexp_replace(phone,'[^0-9]','','g'),'') IS NOT NULL
 ) duplicates WHERE position>1 LOOP
  IF EXISTS(SELECT 1 FROM customers WHERE id=item.id AND user_id IS NOT NULL)
  OR EXISTS(SELECT 1 FROM loyalty_entries e JOIN loyalty_accounts a ON a.id=e.account_id AND a.store_id=e.store_id WHERE a.customer_id=item.id AND a.store_id=item.store_id) THEN
   RAISE EXCEPTION 'duplicate customer has linked identity or ledger history; reconcile before migration' USING ERRCODE='23514';
  END IF;
  UPDATE customers SET archived_at=now() WHERE id=item.id AND store_id=item.store_id;
 END LOOP;
END $$;
CREATE UNIQUE INDEX customers_store_phone_unique ON customers(store_id,(regexp_replace(phone,'[^0-9]','','g')))
 WHERE archived_at IS NULL AND nullif(regexp_replace(phone,'[^0-9]','','g'),'') IS NOT NULL;

-- The legacy API must share the same normalization, locking and account reuse.
CREATE OR REPLACE FUNCTION add_restaurant_customer(p_store uuid,p_name text,p_phone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.require_restaurant_access(p_store);
 RETURN public.restaurant_customer(p_store,p_name,p_phone);
END $$;

CREATE FUNCTION customer_store_info(p_slug text DEFAULT NULL,p_store uuid DEFAULT NULL)
RETURNS TABLE(id uuid,name text,slug text,subscription_active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT s.id,s.name,s.slug,coalesce(sub.status='active' AND sub.expires_at>now(),false)
 FROM public.stores s LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id
 WHERE s.status='active' AND s.deleted_at IS NULL
 AND (p_slug IS NULL OR s.slug=p_slug) AND (p_store IS NULL OR s.id=p_store);
$$;
REVOKE ALL ON FUNCTION customer_store_info(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_store_info(text,uuid) TO lyora_app;
