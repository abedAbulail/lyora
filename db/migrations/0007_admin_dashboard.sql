ALTER TABLE stores ADD COLUMN business_type text NOT NULL DEFAULT 'restaurant' CHECK (business_type IN ('restaurant','store'));
ALTER TABLE stores ADD COLUMN deleted_at timestamptz;
ALTER TABLE stores ADD CHECK (deleted_at IS NULL OR status='archived');
ALTER TABLE store_subscriptions ADD COLUMN plan text NOT NULL DEFAULT 'Trial' CHECK (length(plan) BETWEEN 1 AND 80);
ALTER TABLE store_subscriptions ADD COLUMN price numeric(12,2) NOT NULL DEFAULT 0 CHECK (price>=0);
ALTER TABLE store_subscriptions ADD COLUMN currency text NOT NULL DEFAULT 'EGP' CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE store_subscriptions ADD COLUMN interval_months integer NOT NULL DEFAULT 1 CHECK (interval_months BETWEEN 1 AND 36);
ALTER TABLE store_subscriptions ADD COLUMN payment_due_at timestamptz;
ALTER TABLE store_subscriptions ADD COLUMN billing_id uuid NOT NULL DEFAULT gen_random_uuid();

CREATE TABLE platform_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES stores(id),
 billing_id uuid NOT NULL, amount numeric(12,2) NOT NULL CHECK (amount>0),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'), reference text NOT NULL UNIQUE CHECK (length(reference) BETWEEN 1 AND 160),
 paid_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), actor_user_id uuid NOT NULL REFERENCES app_users(id)
);
CREATE INDEX platform_payments_cycle ON platform_payments(store_id,billing_id);
CREATE TABLE platform_activity (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid REFERENCES stores(id),
 actor_user_id uuid REFERENCES app_users(id), action text NOT NULL, details jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX platform_activity_time ON platform_activity(created_at DESC);
CREATE INDEX platform_activity_store ON platform_activity(store_id,created_at DESC);
ALTER TABLE platform_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE platform_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY admin_read ON platform_payments FOR SELECT USING (public.business_is_admin());
CREATE POLICY admin_read ON platform_activity FOR SELECT USING (public.business_is_admin());
GRANT SELECT ON platform_payments,platform_activity TO lyora_app;

CREATE FUNCTION capture_platform_activity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE record_data jsonb; previous_data jsonb; business uuid;
BEGIN
 record_data := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 previous_data := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END;
 business := CASE WHEN TG_TABLE_NAME='stores' THEN (record_data->>'id')::uuid ELSE (record_data->>'store_id')::uuid END;
 INSERT INTO public.platform_activity(store_id,actor_user_id,action,details)
 VALUES(business,nullif(current_setting('app.user_id',true),'')::uuid,
 CASE WHEN TG_TABLE_NAME='access_audit' THEN record_data->>'action' ELSE TG_TABLE_NAME||'.'||lower(TG_OP) END,
 jsonb_build_object('record',record_data,'previous',previous_data));
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['stores','store_memberships','store_subscriptions','platform_payments','loyalty_entries','access_audit'] LOOP
 EXECUTE format('CREATE TRIGGER platform_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.capture_platform_activity()',t);
 END LOOP;
END $$;
INSERT INTO platform_activity(store_id,actor_user_id,action,details,created_at)
 SELECT store_id,actor_user_id,action,to_jsonb(a),created_at FROM access_audit a;
INSERT INTO platform_activity(store_id,actor_user_id,action,details,created_at)
 SELECT store_id,actor_id,'subscription.test_activation',to_jsonb(e),created_at FROM subscription_events e;

CREATE FUNCTION admin_records(p_kind text) RETURNS SETOF jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.business_actor();
 IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 IF p_kind='businesses' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (
 SELECT s.*,o.display_name AS owner_name,o.email,
 (SELECT count(*) FROM public.store_memberships m WHERE m.store_id=s.id AND m.role='employee') AS employees,
 CASE WHEN sub.status='active' AND sub.expires_at<=now() THEN 'expired' ELSE coalesce(sub.status,'pending') END AS subscription_status
 FROM public.stores s LEFT JOIN LATERAL (SELECT u.display_name,u.email FROM public.store_memberships m JOIN public.app_users u ON u.id=m.user_id WHERE m.store_id=s.id AND m.role='owner' ORDER BY m.created_at,m.user_id LIMIT 1) o ON true
 LEFT JOIN public.store_subscriptions sub ON sub.store_id=s.id) r;
 ELSIF p_kind='employees' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT m.user_id AS id,m.store_id,s.name AS business,u.display_name AS name,u.email,m.role,m.created_at,
 CASE WHEN m.disabled_at IS NOT NULL OR u.disabled_at IS NOT NULL OR s.status<>'active' THEN 'suspended' ELSE 'active' END AS status
 FROM public.store_memberships m JOIN public.app_users u ON u.id=m.user_id JOIN public.stores s ON s.id=m.store_id WHERE m.role='employee') r;
 ELSIF p_kind='accounts' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT id,display_name AS name,email,platform_role AS role,created_at,CASE WHEN disabled_at IS NULL THEN 'active' ELSE 'suspended' END AS status FROM public.app_users) r;
 ELSIF p_kind='subscriptions' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT sub.*,sub.store_id AS id,s.name AS business,s.deleted_at,
 coalesce(sub.activated_at,s.created_at) AS created_at,
 CASE WHEN sub.status='active' AND sub.expires_at<=now() THEN 'expired' ELSE sub.status END AS subscription_status,
 CASE WHEN sub.price=0 THEN 'free' WHEN coalesce(p.collected,0)>=sub.price THEN 'paid' WHEN coalesce(p.collected,0)>0 THEN 'partial' ELSE 'unpaid' END AS payment_status,
 (sub.price>coalesce(p.collected,0) AND sub.payment_due_at<now()) AS overdue,
 coalesce(p.collected,0) AS collected,greatest(sub.price-coalesce(p.collected,0),0) AS balance,
 greatest(ceil(extract(epoch FROM (sub.expires_at-now()))/86400),0) AS remaining_days
 FROM public.store_subscriptions sub JOIN public.stores s ON s.id=sub.store_id
 LEFT JOIN LATERAL (SELECT sum(amount) AS collected FROM public.platform_payments p WHERE p.store_id=sub.store_id AND p.billing_id=sub.billing_id AND p.currency=sub.currency) p ON true) r;
 ELSIF p_kind='payments' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT p.*,s.name AS business,u.display_name AS actor,p.paid_at AS report_date FROM public.platform_payments p JOIN public.stores s ON s.id=p.store_id LEFT JOIN public.app_users u ON u.id=p.actor_user_id) r;
 ELSIF p_kind='activity' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT a.*,s.name AS business,coalesce(u.display_name,'System / provisioning') AS actor FROM public.platform_activity a LEFT JOIN public.stores s ON s.id=a.store_id LEFT JOIN public.app_users u ON u.id=a.actor_user_id) r;
 ELSIF p_kind='operations' THEN
 RETURN QUERY SELECT to_jsonb(r) FROM (SELECT e.*,s.name AS business,u.display_name AS actor FROM public.loyalty_entries e JOIN public.stores s ON s.id=e.store_id LEFT JOIN public.app_users u ON u.id=e.actor_user_id) r;
 ELSE RAISE EXCEPTION 'invalid dataset' USING ERRCODE='22023'; END IF;
END $$;

CREATE FUNCTION admin_manage(p_action text,p_store uuid,p_data jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; sub public.store_subscriptions%ROWTYPE; start_at timestamptz; end_at timestamptz;
BEGIN
 actor:=public.business_actor();
 IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM set_config('app.store_id',p_store::text,true);
 PERFORM 1 FROM public.stores WHERE id=p_store AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'business not found or deleted' USING ERRCODE='22023'; END IF;
 IF p_action='edit' THEN
 IF length(btrim(p_data->>'name')) NOT BETWEEN 2 AND 80 OR length(p_data->>'phone')>40 OR length(p_data->>'address')>240 THEN RAISE EXCEPTION 'invalid business' USING ERRCODE='22023'; END IF;
 UPDATE public.stores SET name=btrim(p_data->>'name'),phone=p_data->>'phone',address=p_data->>'address',business_type=p_data->>'businessType' WHERE id=p_store;
 ELSIF p_action='delete' THEN
 UPDATE public.stores SET status='archived',deleted_at=now() WHERE id=p_store;
 UPDATE public.store_memberships SET disabled_at=coalesce(disabled_at,now()) WHERE store_id=p_store;
 ELSIF p_action='subscription' THEN
 SELECT * INTO sub FROM public.store_subscriptions WHERE store_id=p_store FOR UPDATE;
 start_at:=nullif(p_data->>'startsAt','')::timestamptz; end_at:=nullif(p_data->>'expiresAt','')::timestamptz;
 IF p_data->>'status'='active' AND (start_at IS NULL OR end_at IS NULL OR end_at<=start_at) THEN RAISE EXCEPTION 'invalid subscription dates' USING ERRCODE='22023'; END IF;
 UPDATE public.store_subscriptions SET plan=p_data->>'plan',price=(p_data->>'price')::numeric,currency=p_data->>'currency',interval_months=(p_data->>'intervalMonths')::integer,
 status=p_data->>'status',activated_at=start_at,expires_at=end_at,payment_due_at=nullif(p_data->>'dueAt','')::timestamptz,
 activation_mode=CASE WHEN p_data->>'status'='active' THEN 'manual' ELSE NULL END,activated_by=actor,
 billing_id=CASE WHEN start_at IS DISTINCT FROM sub.activated_at OR end_at IS DISTINCT FROM sub.expires_at THEN gen_random_uuid() ELSE sub.billing_id END WHERE store_id=p_store;
 ELSIF p_action='payment' THEN
 SELECT * INTO sub FROM public.store_subscriptions WHERE store_id=p_store FOR UPDATE;
 IF (p_data->>'currency') IS DISTINCT FROM sub.currency OR (p_data->>'billingId')::uuid IS DISTINCT FROM sub.billing_id THEN RAISE EXCEPTION 'billing cycle or currency changed; reload before recording payment' USING ERRCODE='22023'; END IF;
 IF (p_data->>'paidAt')::timestamptz>now()+interval '5 minutes' THEN RAISE EXCEPTION 'future payment date' USING ERRCODE='22023'; END IF;
 INSERT INTO public.platform_payments(store_id,billing_id,amount,currency,reference,paid_at,actor_user_id)
 VALUES(p_store,sub.billing_id,(p_data->>'amount')::numeric,sub.currency,btrim(p_data->>'reference'),(p_data->>'paidAt')::timestamptz,actor);
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
END $$;
-- Existing trial activation remains available, alongside recorded manual billing.
ALTER TABLE store_subscriptions DROP CONSTRAINT store_subscriptions_activation_mode_check;
ALTER TABLE store_subscriptions ADD CHECK (activation_mode IN ('test','manual'));
REVOKE ALL ON FUNCTION capture_platform_activity(),admin_records(text),admin_manage(text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_records(text),admin_manage(text,uuid,jsonb) TO lyora_app;
