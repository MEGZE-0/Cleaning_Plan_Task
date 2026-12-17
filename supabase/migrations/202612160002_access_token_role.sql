create or replace function public.add_application_role_to_token(event jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_set(
    event,
    '{claims}',
    ((event -> 'claims') - 'user_role') ||
      coalesce(
        (select pg_catalog.jsonb_build_object('user_role', profiles.role)
         from public.profiles
         where profiles.id = (event ->> 'user_id')::uuid),
        '{}'::jsonb
      )
  );
$$;

revoke execute on function public.add_application_role_to_token(jsonb)
  from public, anon, authenticated, service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.add_application_role_to_token(jsonb)
  to supabase_auth_admin;
