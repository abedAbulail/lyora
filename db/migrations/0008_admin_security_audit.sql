-- Only event metadata is retained: never copy credential hashes or session tokens.
CREATE FUNCTION capture_admin_security() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid; event_name text;
BEGIN
 target:=CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END;
 IF EXISTS(SELECT 1 FROM public.app_users WHERE id=target AND platform_role='platform_admin') THEN
  event_name:=CASE WHEN TG_TABLE_NAME='auth_accounts' THEN 'admin.password_updated'
   WHEN TG_OP='INSERT' THEN 'admin.session_started' ELSE 'admin.session_ended' END;
  INSERT INTO public.platform_activity(actor_user_id,action,details) VALUES(target,event_name,'{}');
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER admin_session_audit AFTER INSERT OR DELETE ON auth_sessions FOR EACH ROW EXECUTE FUNCTION capture_admin_security();
CREATE TRIGGER admin_password_audit AFTER UPDATE OF password ON auth_accounts FOR EACH ROW WHEN (OLD.password IS DISTINCT FROM NEW.password) EXECUTE FUNCTION capture_admin_security();
CREATE FUNCTION admin_audit_export(p_details jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 actor:=public.business_actor();
 IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 INSERT INTO public.platform_activity(actor_user_id,action,details) VALUES(actor,'admin.report_exported',p_details);
END $$;
REVOKE ALL ON FUNCTION capture_admin_security(),admin_audit_export(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_audit_export(jsonb) TO lyora_app;
