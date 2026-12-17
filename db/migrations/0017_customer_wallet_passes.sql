CREATE TABLE customer_wallet_passes (
 store_id uuid NOT NULL,
 customer_id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(octet_length(payload::text)<=15000000),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(store_id,customer_id),
 FOREIGN KEY(store_id,customer_id) REFERENCES customers(store_id,id)
);
ALTER TABLE customer_wallet_passes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_wallet_passes FROM PUBLIC,lyora_app;

CREATE FUNCTION customer_wallet_record(p_store uuid,p_hash text,p_payload jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE portal jsonb; target uuid; result jsonb;
BEGIN
 portal:=public.customer_portal(p_store,p_hash,1);
 SELECT id INTO STRICT target FROM public.customers WHERE store_id=p_store AND qr_token=portal->'card'->>'qr_token';
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store::text||target::text,17));
 IF p_payload IS NOT NULL THEN
  IF jsonb_typeof(p_payload)<>'object' OR coalesce(p_payload->>'serialNumber','')='' OR coalesce(p_payload->>'applePass','')='' THEN
   RAISE EXCEPTION 'invalid wallet response' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.customer_wallet_passes(store_id,customer_id,payload) VALUES(p_store,target,p_payload)
  ON CONFLICT(store_id,customer_id) DO NOTHING;
 END IF;
 SELECT payload INTO result FROM public.customer_wallet_passes WHERE store_id=p_store AND customer_id=target;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION customer_wallet_record(uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION customer_wallet_record(uuid,text,jsonb) TO lyora_app;
