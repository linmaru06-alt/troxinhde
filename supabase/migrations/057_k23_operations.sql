-- Trọ Xinh K23 057. Sao lưu, chọn đúng project rồi chạy toàn bộ tệp một lần.
-- Không tự chuyển phòng, kích hoạt thuê bao hoặc tạo dữ liệu mẫu.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog,public,pg_temp;
do '
declare missing text;
begin
  select string_agg(t, '', '') into missing from unnest(array[
    ''profiles'',''rooms'',''buildings'',''k23_tenants'',''k23_contracts'',''k23_issues'',''k23_expenses'',
    ''building_services'',''meter_readings'',''service_catalog''
  ]) t where to_regclass(''public.''||t) is null;
  if missing is not null then raise exception ''Thiếu bảng nền %. Dừng cập nhật.'',missing; end if;
  if to_regprocedure(''public.current_profile_id()'') is null then raise exception ''Thiếu hàm current_profile_id của bản 032.''; end if;
  perform id,firebase_uid from public.profiles limit 0;
  perform id,name,address,owner_id from public.buildings limit 0;
  perform id,building_id,owner_id,room_number,title,price,status,availability_status from public.rooms limit 0;
  perform id,owner_id,building_id,room_id,title,description,status,priority,repair_cost,created_at from public.k23_issues limit 0;
  perform id,owner_id,building_id,expense_date,title,category,amount from public.k23_expenses limit 0;
  perform id,owner_id,full_name,phone from public.k23_tenants limit 0;
  perform id,owner_id,contract_code,room_id,tenant_id,start_date,end_date,rent_amount,deposit_amount,
    payment_cycle_months,payment_due_day,status,created_at from public.k23_contracts limit 0;
  perform id,owner_id,building_id,service_id,custom_price,is_active,created_at from public.building_services limit 0;
  perform id,icon,charge_type from public.service_catalog limit 0;
  perform room_id,owner_id,building_service_id,billing_month,billing_year,previous_reading,current_reading from public.meter_readings limit 0;
end;
';
alter table public.k23_expenses add column if not exists invoice_proof_url text,
  add column if not exists building_name text, add column if not exists category_name text;
alter table public.k23_issues add column if not exists assigned_to text,
  add column if not exists building_name text, add column if not exists room_number text,
  add column if not exists resolved_at timestamptz;
alter table public.k23_tenants add column if not exists email text, add column if not exists id_card_number text,
  add column if not exists hometown text, add column if not exists vehicle_plate text,
  add column if not exists id_card_front_url text, add column if not exists id_card_back_url text;
alter table public.k23_contracts add column if not exists notes text, add column if not exists updated_at timestamptz default now();
alter table public.meter_readings add column if not exists read_at timestamptz,
  add column if not exists photo_url text;
-- Nếu đã có dữ liệu trùng, dừng thay vì xóa hoặc ghi đè các bản ghi.
do '
begin
  if not exists (select from pg_index where indrelid=''public.meter_readings''::regclass and indisunique and indisvalid
    and indpred is null and indnkeyatts=4 and (select count(*) from pg_attribute
      where attrelid=indrelid and attnum=any(indkey) and attname in (''room_id'',''building_service_id'',''billing_month'',''billing_year''))=4) then
    create unique index k23_meter_period_057 on public.meter_readings(room_id,building_service_id,billing_month,billing_year);
  end if;
end;
';
create table if not exists public.k23_staff_assignments (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings(id),
  owner_id uuid not null references public.profiles(id),
  staff_user_id uuid references public.profiles(id),
  staff_name text not null, staff_phone text not null, building_name text,
  role_type text not null, can_record_meter boolean not null default false,
  can_manage_issues boolean not null default false, can_collect_cash boolean not null default false,
  can_view_revenue boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists staff_owner_056 on public.k23_staff_assignments(owner_id,building_id);
alter table public.k23_staff_assignments enable row level security;
revoke all on public.k23_staff_assignments from public,anon;
grant select,insert,update,delete on public.k23_staff_assignments to authenticated;
drop policy if exists staff_owner_056 on public.k23_staff_assignments;
drop policy if exists staff_boundary_056 on public.k23_staff_assignments;
create policy staff_boundary_056 on public.k23_staff_assignments as restrictive for all to authenticated
  using (owner_id=public.current_profile_id() and exists (
    select 1 from public.buildings b where b.id=k23_staff_assignments.building_id and b.owner_id=public.current_profile_id()))
  with check (owner_id=public.current_profile_id() and exists (
    select 1 from public.buildings b where b.id=k23_staff_assignments.building_id and b.owner_id=public.current_profile_id()));
create policy staff_owner_056 on public.k23_staff_assignments for all to authenticated
  using (owner_id=public.current_profile_id()) with check (owner_id=public.current_profile_id());
-- All writes run under the caller's RLS, in one transaction.
create or replace function public.contract_056(op text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as '
declare
  actor uuid := public.current_profile_id();
  rid uuid;
  tid uuid;
  cid uuid;
  result jsonb;
  months integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  if op=''create'' then
    rid := (payload->>''room_id'')::uuid;
  else
    cid := (payload->>''contract_id'')::uuid;
    select room_id into strict rid from public.k23_contracts where id=cid and owner_id=actor;
  end if;
  perform 1 from public.rooms where id=rid and owner_id=actor for update;
  if not found then raise insufficient_privilege; end if;
  if op=''create'' then
    if not coalesce((payload->>''is_roommate_member'')::boolean,false)
       and exists(select 1 from public.k23_contracts where room_id=rid and status=''active'' and end_date>=current_date) then
      raise exception ''Phòng đã có hợp đồng đang hoạt động.'';
    end if;
    if coalesce(payload->>''start_date'','''')='''' or coalesce(payload->>''end_date'','''')=''''
       or payload->>''rent_amount'' is null or payload->>''deposit_amount'' is null
       or (payload->>''end_date'')::date <= (payload->>''start_date'')::date
       or (payload->>''rent_amount'')::numeric < 0 or (payload->>''deposit_amount'')::numeric < 0 then
      raise exception ''Thời hạn hoặc số tiền không hợp lệ.'';
    end if;
    tid := (payload->>''tenant_id'')::uuid;
    if tid is null then
      if nullif(btrim(payload->>''tenant_name''),'''') is null or nullif(btrim(payload->>''tenant_phone''),'''') is null then
        raise exception ''Thiếu thông tin khách thuê.'';
      end if;
      insert into public.k23_tenants(owner_id,full_name,phone,email,id_card_number,hometown,vehicle_plate,id_card_front_url,id_card_back_url)
      values(actor,payload->>''tenant_name'',payload->>''tenant_phone'',payload->>''tenant_email'',payload->>''tenant_id_card'',
        payload->>''tenant_hometown'',payload->>''tenant_vehicle_plate'',payload->>''tenant_id_front_url'',payload->>''tenant_id_back_url'')
      returning id into strict tid;
    elsif not exists(select 1 from public.k23_tenants where owner_id=actor and id=tid) then
      raise insufficient_privilege;
    end if;
    insert into public.k23_contracts as c(contract_code,owner_id,room_id,tenant_id,start_date,end_date,rent_amount,deposit_amount,
      payment_cycle_months,payment_due_day,status,notes)
    values(''HD-''||left(gen_random_uuid()::text,8),actor,rid,tid,(payload->>''start_date'')::date,(payload->>''end_date'')::date,
      (payload->>''rent_amount'')::numeric,(payload->>''deposit_amount'')::numeric,coalesce((payload->>''payment_cycle_months'')::int,1),
      coalesce((payload->>''payment_due_day'')::int,5),''active'',payload->>''notes'')
    returning to_jsonb(c) into strict result;
    update public.rooms set status=''rented'',availability_status=''rented'' where id=rid and owner_id=actor;
    if not found then raise insufficient_privilege; end if;
  elsif op=''renew'' then
    months := (payload->>''months'')::integer;
    if months is null or months<=0 then raise exception ''Số tháng không hợp lệ.''; end if;
    update public.k23_contracts as c set end_date=(end_date+make_interval(months=>months))::date,status=''active'',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status=''active'' returning to_jsonb(c) into strict result;
  elsif op=''terminate'' then
    update public.k23_contracts as c set status=''terminated'',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status<>''terminated'' returning to_jsonb(c) into strict result;
    if not exists(select 1 from public.k23_contracts where room_id=rid and status=''active'' and end_date>=current_date) then
      update public.rooms set status=''available'',availability_status=''available'' where id=rid and owner_id=actor;
      if not found then raise insufficient_privilege; end if;
    end if;
  else raise exception ''Thao tác hợp đồng không hợp lệ.'';
  end if;
  return result;
end;
';
revoke execute on function public.contract_056(text,jsonb) from public,anon;
grant execute on function public.contract_056(text,jsonb) to authenticated;
-- Firebase subjects are text. Preserve each policy's predicates and roles.
do '
declare pol record; clauses text;
begin
  for pol in select * from pg_policies where schemaname=''public''
    and tablename in (''k23_staff_assignments'',''k23_issues'',''k23_expenses'',''k23_contracts'',''k23_tenants'',''meter_readings'',''building_services'')
    and (qual like ''%auth.uid()%'' or with_check like ''%auth.uid()%'')
  loop
    clauses := coalesce('' using ('' || replace(pol.qual,''auth.uid()'',''public.current_profile_id()'') || '')'','''')
            || coalesce('' with check ('' || replace(pol.with_check,''auth.uid()'',''public.current_profile_id()'') || '')'','''');
    execute format(''alter policy %I on public.%I%s'',pol.policyname,pol.tablename,clauses);
  end loop;
end;
';


-- Không thay đổi quyền đọc của người thuê. Chỉ bổ sung ràng buộc cho thao tác ghi.
create or replace function public.k23_guard_057() returns trigger
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as '
begin
  if tg_table_name=''rooms'' then
    if tg_op=''UPDATE'' then
      if new.building_id is not distinct from old.building_id then return new; end if;
    end if;
    if new.building_id is null then return new; end if;
  elsif tg_table_name=''meter_readings'' then
    if new.current_reading is null or new.previous_reading is null or new.current_reading < new.previous_reading
       or new.previous_reading < 0 or new.billing_month not between 1 and 12 then
      raise exception ''Chỉ số điện nước hoặc tháng không hợp lệ.'';
    end if;
    if not exists(select from public.rooms r join public.building_services s on r.building_id=s.building_id
      where r.id=new.room_id and r.owner_id=new.owner_id and s.id=new.building_service_id and s.owner_id=new.owner_id) then
      raise exception ''Dịch vụ không thuộc tòa nhà của phòng.'';
    end if;
    return new;
  elsif tg_table_name=''k23_expenses'' then
    if new.amount is null or new.amount<=0 then raise exception ''Số tiền phải lớn hơn 0.''; end if;
  elsif tg_table_name=''k23_issues'' then
    if new.room_id is not null and not exists(select from public.rooms r where r.id=new.room_id
      and r.owner_id=new.owner_id and r.building_id=new.building_id) then raise exception ''Phòng không thuộc tòa nhà.'';end if;
  end if;
  if not exists(select from public.buildings b where b.id=new.building_id and b.owner_id=new.owner_id) then
    raise exception ''Tòa nhà không thuộc chủ phòng.'';
  end if;
  return new;
end;
';
revoke execute on function public.k23_guard_057() from public,anon;
drop trigger if exists k23_guard_057 on public.rooms;
create trigger k23_guard_057 before insert or update of building_id on public.rooms
  for each row execute function public.k23_guard_057();
do '
declare t text;
begin
  perform id,building_id,owner_id,staff_name,staff_phone,building_name,role_type,can_record_meter,
          can_manage_issues,can_collect_cash,can_view_revenue,created_at from public.k23_staff_assignments limit 0;
  if has_function_privilege(''anon'',''public.contract_056(text,jsonb)'',''EXECUTE'') then
    raise exception ''Quyền hợp đồng không hợp lệ.'';
  end if;
  foreach t in array array[''meter_readings'',''k23_expenses'',''k23_issues''] loop
    execute format(''drop trigger if exists k23_guard_057 on public.%I'',t);
    execute format(''create trigger k23_guard_057 before insert or update on public.%I for each row execute function public.k23_guard_057()'',t);
  end loop;
  foreach t in array array[''k23_tenants'',''k23_contracts'',''k23_issues'',''k23_expenses'',''k23_staff_assignments'',''building_services'',''meter_readings''] loop
    if not exists(select from pg_class where oid=to_regclass(''public.''||t) and relrowsecurity)
      or not exists(select from pg_policies where schemaname=''public'' and tablename=t and permissive=''PERMISSIVE'' and cmd in (''SELECT'',''ALL''))
      or not has_table_privilege(''authenticated'',to_regclass(''public.''||t),''SELECT'') then
      raise exception ''Cần kiểm tra RLS và quyền đọc của %. Đã hoàn tác.'',t;
    end if;
    if exists(select from pg_policies where schemaname=''public'' and tablename=t
      and (qual like ''%auth.uid()%'' or with_check like ''%auth.uid()%'')) then raise exception ''Chưa sửa được RLS %'',t; end if;
  end loop;
end;
';
notify pgrst, 'reload schema';
commit;
select case when (select count(*) from pg_trigger where tgname='k23_guard_057' and tgenabled in ('O','A'))=4
  and to_regclass('public.k23_staff_assignments') is not null
  and has_function_privilege('authenticated','public.contract_056(text,jsonb)','EXECUTE')
  then 'K23 057 · Đã cập nhật cấu trúc' else 'Cần kiểm tra lại' end as ket_qua,
  (select count(*) from public.rooms r where not exists(select from public.buildings b where b.id=r.building_id and b.owner_id=r.owner_id)) as so_phong_can_lien_ket,
  (select count(*) from pg_trigger where tgname='k23_guard_057' and tgenabled in ('O','A')) as so_trigger_du_kien_4,
  has_function_privilege('authenticated','public.contract_056(text,jsonb)','EXECUTE') as co_ham_hop_dong;
