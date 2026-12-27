-- Trọ Xinh 058. Sao lưu, kiểm tra đúng dự án, chạy nguyên tệp.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog,public,pg_temp;

-- Kiểm tra các cột bắt buộc trước khi đổi quyền.
do '
begin
 perform id, firebase_uid, app_role from public.profiles limit 0;
 perform user_id,status from public.owner_applications limit 0;
 perform id from public.audit_logs limit 0;
 perform id,tenant_id,room_id,owner_id,invoice_code,billing_month,billing_year,total_amount,status from public.invoices limit 0;
 perform id,phone,owner_id from public.k23_tenants limit 0;
 perform invoice_id,amount,description from public.invoice_items limit 0;
 perform id,room_number,building_id,owner_id from public.rooms limit 0;
 perform id,name,owner_id from public.buildings limit 0;
end;
';

create or replace function public.private_admin_058() returns boolean
language sql stable security definer set search_path=pg_catalog,public,pg_temp as '
 select public.is_admin() and exists (
   select 1 from public.profiles p where p.id=public.current_profile_id()
   and p.app_role=''admin'' and p.firebase_uid !~* ''^demo[_-]''
   and coalesce(to_jsonb(p)->>''is_demo_account'',''false'')<>''true''
 )';
revoke all on function public.private_admin_058() from public,anon;
grant execute on function public.private_admin_058() to authenticated;

alter table public.audit_logs enable row level security;
alter table public.owner_applications enable row level security;
revoke all on public.audit_logs,public.owner_applications from public,anon;
revoke update,delete,truncate on public.audit_logs from authenticated;
grant select on public.audit_logs,public.owner_applications to authenticated;
drop policy if exists audit_boundary_058 on public.audit_logs;
drop policy if exists audit_read_058 on public.audit_logs;
create policy audit_boundary_058 on public.audit_logs as restrictive for select to authenticated using ((select public.private_admin_058()));
create policy audit_read_058 on public.audit_logs for select to authenticated using ((select public.private_admin_058()));
drop policy if exists app_boundary_058 on public.owner_applications;
drop policy if exists app_read_058 on public.owner_applications;
create policy app_boundary_058 on public.owner_applications as restrictive for select to authenticated
 using (user_id::text=(select public.current_profile_id())::text or (select public.private_admin_058()));
create policy app_read_058 on public.owner_applications for select to authenticated
 using (user_id::text=(select public.current_profile_id())::text or (select public.private_admin_058()));
drop policy if exists app_insert_058 on public.owner_applications;
create policy app_insert_058 on public.owner_applications as restrictive for insert to authenticated
 with check (user_id::text=(select public.current_profile_id())::text and status='pending');
drop policy if exists app_update_058 on public.owner_applications;
create policy app_update_058 on public.owner_applications as restrictive for update to authenticated
 using ((select public.private_admin_058())) with check ((select public.private_admin_058()));
drop policy if exists app_delete_058 on public.owner_applications;
create policy app_delete_058 on public.owner_applications as restrictive for delete to authenticated using ((select public.private_admin_058()));

-- Chặn truy vấn hóa đơn trực tiếp của khách và đóng RPC một tham số cũ.
revoke all on public.invoices,public.invoice_items,public.k23_tenants from anon,public;
do '
begin
 if to_regprocedure(''public.lookup_tenant_invoices(text)'') is not null then
   revoke execute on function public.lookup_tenant_invoices(text) from public,anon,authenticated;
 end if;
end;
';
create or replace function public.lookup_invoice_058(p_code text,p_phone text) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,pg_temp as '
 with matches as (
 select jsonb_build_object(
  ''id'',i.id,''room_id'',i.room_id,''owner_id'',i.owner_id,
  ''invoice_code'',i.invoice_code,''billing_month'',i.billing_month,''billing_year'',i.billing_year,
  ''total_amount'',i.total_amount,''paid_amount'',coalesce((to_jsonb(i)->>''paid_amount'')::numeric,0),
  ''status'',i.status,''due_date'',to_jsonb(i)->''due_date'',
  ''room'',jsonb_build_object(''room_number'',r.room_number,''building_id'',r.building_id),
  ''building_info'',jsonb_build_object(''id'',b.id,''name'',b.name,
    ''bank_id'',to_jsonb(b)->''bank_id'',''bank_account_no'',to_jsonb(b)->''bank_account_no'',
    ''bank_account_name'',to_jsonb(b)->''bank_account_name''),
  ''items'',coalesce((select jsonb_agg(jsonb_build_object(''description'',it.description,
     ''amount'',it.amount,''quantity'',to_jsonb(it)->''quantity'',''unit_price'',to_jsonb(it)->''unit_price''))
    from public.invoice_items it where it.invoice_id::text=i.id::text),''[]''::jsonb)
 ) as result
 from public.invoices i
 join public.k23_tenants tn on tn.id::text=i.tenant_id::text and tn.owner_id::text=i.owner_id::text
 join public.rooms r on r.id::text=i.room_id::text and r.owner_id::text=i.owner_id::text
 left join public.buildings b on b.id::text=r.building_id::text and b.owner_id::text=i.owner_id::text
 where length(btrim(p_code)) between 4 and 100 and upper(i.invoice_code)=upper(btrim(p_code))
 and p_phone ~ ''^[+0-9 .()-]{9,25}$''
 and regexp_replace(p_phone,''[^0-9]'','''',''g'') ~ ''^(0|84)[0-9]{9,10}$''
 and regexp_replace(regexp_replace(tn.phone,''[^0-9]'','''',''g''),''^84'',''0'')
   =regexp_replace(regexp_replace(p_phone,''[^0-9]'','''',''g''),''^84'',''0'')
 limit 2
 ) select case when count(*)=1 then jsonb_agg(result) else ''[]''::jsonb end from matches';
revoke all on function public.lookup_invoice_058(text,text) from public;
grant execute on function public.lookup_invoice_058(text,text) to anon,authenticated;
do '
begin
 if exists(select from pg_class where oid in (''public.audit_logs''::regclass,''public.owner_applications''::regclass,
 ''public.invoices''::regclass,''public.invoice_items''::regclass,''public.k23_tenants''::regclass)
 and has_any_column_privilege(''anon'',oid,''SELECT'')) then raise exception ''Quyền đọc khách chưa đóng''; end if;
 if public.lookup_invoice_058('''','''')<>''[]''::jsonb or not has_function_privilege(''anon'',''public.lookup_invoice_058(text,text)'',''EXECUTE'')
 or (select count(*) from pg_policy where not polpermissive and polname in (''audit_boundary_058'',''app_boundary_058'')
 and polrelid in (''public.audit_logs''::regclass,''public.owner_applications''::regclass))<>2 then
 raise exception ''Kiểm tra 058 thất bại''; end if;
end;
';
notify pgrst,'reload schema';
commit;
select 'Tro Xinh 058 OK' as ket_qua;
