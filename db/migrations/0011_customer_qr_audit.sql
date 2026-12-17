-- QR identifiers belong on the card, not in permanent activity exports.
CREATE OR REPLACE FUNCTION capture_platform_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE record_data jsonb; previous_data jsonb; business uuid;
BEGIN
 record_data := (CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END)-'logo_data'-'image_data'-'qr_token';
 previous_data := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD)-'logo_data'-'image_data'-'qr_token' ELSE NULL END;
 business := CASE WHEN TG_TABLE_NAME='stores' THEN (record_data->>'id')::uuid ELSE (record_data->>'store_id')::uuid END;
 INSERT INTO public.platform_activity(store_id,actor_user_id,action,details) VALUES(business,nullif(current_setting('app.user_id',true),'')::uuid,CASE WHEN TG_TABLE_NAME='access_audit' THEN record_data->>'action' ELSE TG_TABLE_NAME||'.'||lower(TG_OP) END,jsonb_build_object('record',record_data,'previous',previous_data));
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
