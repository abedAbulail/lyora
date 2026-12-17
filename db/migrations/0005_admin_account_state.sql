CREATE FUNCTION admin_set_user_state(p_user uuid,p_disabled boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor uuid; target_role text;
BEGIN
  actor := public.business_actor();
  IF NOT public.business_is_admin() THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
  SELECT platform_role INTO target_role FROM public.app_users WHERE id=p_user FOR UPDATE;
  IF target_role IS NULL THEN RAISE EXCEPTION 'unknown account' USING ERRCODE='22023'; END IF;
  IF p_user=actor OR target_role='platform_admin' THEN RAISE EXCEPTION 'administrator account is protected' USING ERRCODE='22023'; END IF;
  UPDATE public.app_users SET disabled_at=CASE WHEN p_disabled THEN now() ELSE NULL END WHERE id=p_user;
  IF p_disabled THEN DELETE FROM public.auth_sessions WHERE user_id=p_user; END IF;
  INSERT INTO public.access_audit(target_user_id,action) VALUES(p_user,CASE WHEN p_disabled THEN 'disable_user' ELSE 'enable_user' END);
END;
$$;
REVOKE ALL ON FUNCTION admin_set_user_state(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_set_user_state(uuid,boolean) TO lyora_app;
