-- The Discord /status command (Edge Function, service role) reuses the dashboard's
-- overview query. The service role already bypasses RLS on the tables themselves.
grant execute on function public.app_overview() to service_role;
