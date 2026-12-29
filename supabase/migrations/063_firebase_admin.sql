-- Trọ Xinh 063. Chạy toàn bộ sau 058 và 062. Không sửa dữ liệu giao dịch.
begin;
set local lock_timeout='5s';
-- Firebase ID tokens without a Postgres role claim use the default PostgREST role.
-- The gateway verifies the signature, then we bind the issuer, audience and UID.
create or replace function public.require_admin_063()
returns void language plpgsql stable security definer
set search_path=pg_catalog,public,pg_temp
as $body$
declare
  claims jsonb := auth.jwt();
begin
  if claims->>'iss' is distinct from 'https://securetoken.google.com/troxinh-eb'
    or claims->>'aud' is distinct from 'troxinh-eb'
    or nullif(claims->>'sub','') is null
    or coalesce(claims->'firebase'->>'sign_in_provider','') in ('','anonymous')
    or public.private_admin_058() is not true
    or not exists (
      select 1 from public.profiles p
      where p.id=public.current_profile_id()
        and p.firebase_uid=claims->>'sub'
        and p.app_role='admin'
        and p.firebase_uid !~* '^demo[_-]'
        and coalesce(to_jsonb(p)->>'is_demo_account','false')='false'
        and coalesce(to_jsonb(p)->>'is_banned','false')='false'
    ) then
    raise exception 'Cần phiên Firebase của quản trị viên đang hoạt động' using errcode='42501';
  end if;
end;
$body$;
revoke all on function public.require_admin_063() from public,anon,authenticated;

create or replace function public.admin_counts_063(since_at timestamptz default null)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,pg_temp
as $counts$
begin
  perform public.require_admin_063();
  return (
    with visits as (
      select status,requested_date,requested_time from public.viewing_requests
      where since_at is null or created_at>=since_at
    )
    select jsonb_build_object(
      'applications',(select count(*) from public.owner_applications where status='pending'),
      'bookings',(select count(*) from visits),
      'pending',coalesce((select jsonb_agg(jsonb_build_object('day',requested_date,'slot',requested_time))
        from visits where status::text in ('pending','Chờ chủ trọ xác nhận')),'[]'::jsonb),
      'users',(select count(*) from public.profiles),
      'owners',(select count(*) from public.profiles where coalesce(app_role::text,role::text)='owner')
    )
  );
end;
$counts$;
revoke all on function public.admin_counts_063(timestamptz) from public,anon,authenticated;
grant execute on function public.admin_counts_063(timestamptz) to anon,authenticated;

create or replace function public.admin_finance_063()
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,pg_temp
as $body$
begin
  perform public.require_admin_063();
  return public.admin_finance_062();
end;
$body$;
revoke all on function public.admin_finance_063() from public, anon, authenticated;
grant execute on function public.admin_finance_063() to anon, authenticated;
do $verify$
begin
  perform requested_date, requested_time, status, created_at from public.viewing_requests limit 0;
  perform status from public.owner_applications limit 0;
  perform role,app_role from public.profiles limit 0;
  if has_function_privilege('anon','public.admin_finance_062()','execute')
    or not has_function_privilege('authenticated','public.admin_finance_063()','execute')
    or not has_function_privilege('anon','public.admin_finance_063()','execute') then
    raise exception 'Sai quyền hàm tài chính';
  end if;
  if nullif(auth.jwt()->>'sub','') is null then
    begin
      perform public.admin_finance_063();
      raise exception 'Không chặn được khách';
    exception when insufficient_privilege then null;
    end;
  end if;
end;
$verify$;
notify pgrst,'reload schema';
commit;
select 'Trọ Xinh 063 OK' as ket_qua;
