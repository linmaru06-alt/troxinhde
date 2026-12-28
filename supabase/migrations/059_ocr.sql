-- Trọ Xinh 059. Chạy cả tệp trên dự án đã có 057B. Chạy lại được.
begin;
set local lock_timeout = '5s';
select 'public.contract_056(text,jsonb)'::regprocedure;
select photo_url from public.meter_readings limit 0;
select invoice_proof_url from public.k23_expenses limit 0;
alter table public.k23_tenants add column if not exists birth_date date;
create or replace function public.contract_059(op text,payload jsonb)
returns jsonb language plpgsql security invoker
set search_path=pg_catalog,public,pg_temp as '
declare
  actor uuid := public.current_profile_id();
  born date := nullif(payload->>''tenant_birth_date'','''')::date;
  result jsonb;
begin
  if actor is null or op is distinct from ''create'' or payload->>''tenant_id'' is not null then
    raise insufficient_privilege;
  end if;
  if born is null or born > current_date or born < date ''1900-01-01'' then
    raise exception ''Ngày sinh không hợp lệ'';
  end if;
  result := public.contract_056(op,payload);
  update public.k23_tenants set birth_date=born
    where owner_id=actor and id=(result->>''tenant_id'')::uuid;
  if not found then raise exception ''Không lưu được ngày sinh. Đã hủy tạo hợp đồng.''; end if;
  return result;
end;';
revoke execute on function public.contract_059(text,jsonb) from public,anon;
grant execute on function public.contract_059(text,jsonb) to authenticated;
select birth_date from public.k23_tenants limit 0;
select 1 / (has_function_privilege('authenticated','public.contract_059(text,jsonb)','execute')
 and not has_function_privilege('anon','public.contract_059(text,jsonb)','execute'))::int as check_permissions;
notify pgrst, 'reload schema';
commit;
select 'Trọ Xinh 059 OK' as ket_qua;
