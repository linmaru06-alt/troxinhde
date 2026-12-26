-- BAT DAU TRO XINH 056
do 'declare
-- Sao lưu trước. Chạy toàn bộ cùng bản web mới. Không bôi đen riêng một đoạn.
-- Mọi thay đổi và kiểm tra nằm trong cùng một khối DO nguyên tử.
  missing text;
begin
  perform set_config(''lock_timeout'',''5s'',true);
  perform set_config(''search_path'',''pg_catalog,public,pg_temp'',true);
  missing := (select string_agg(label, '', '') from (values
    (''032 current_profile_id()'', to_regprocedure(''public.current_profile_id()'') is not null),
    (''032 is_admin()'', to_regprocedure(''public.is_admin()'') is not null),
    (''profiles'', to_regclass(''public.profiles'') is not null),
    (''rooms'', to_regclass(''public.rooms'') is not null),
    (''saved_rooms'', to_regclass(''public.saved_rooms'') is not null),
    (''notifications'', to_regclass(''public.notifications'') is not null),
    (''viewing_requests'', to_regclass(''public.viewing_requests'') is not null)
  ) as prereq(label,ok) where not ok);
  if missing is not null then
    raise exception ''Thiếu cấu hình nền %. Dừng cập nhật.'', missing;
  end if;
  perform id,firebase_uid from public.profiles limit 0;
  perform id,title,owner_id from public.rooms limit 0;
  perform user_id,room_id from public.saved_rooms limit 0;
  perform user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;
  perform id,room_id,owner_id,renter_id,requested_date,requested_time,status,contact_phone,message from public.viewing_requests limit 0;

  -- Bổ sung phần cần thiết của 045 và 047 nếu chưa có.
  begin
    create unique index if not exists idx_unique_active_viewing_slot
      on public.viewing_requests(room_id,requested_date,requested_time)
      where status in (''pending'',''confirmed'');
  exception when unique_violation then
    raise exception ''Có lịch đang trùng giờ. Dừng cập nhật, giữ nguyên các lịch.'';
  end;
  if not exists (select 1 from pg_index where indexrelid=to_regclass(''public.idx_unique_active_viewing_slot'')
      and indrelid=''public.viewing_requests''::regclass and indisunique and indisvalid
      and indnkeyatts=3 and pg_get_indexdef(indexrelid,1,true)=''room_id''
      and pg_get_indexdef(indexrelid,2,true)=''requested_date''
      and pg_get_indexdef(indexrelid,3,true)=''requested_time''
      and pg_get_expr(indpred,indrelid) like ''%pending%confirmed%'') then
    raise exception ''Chỉ mục chống trùng lịch 045 khác cấu trúc dự kiến.'';
  end if;
  create table if not exists public.booking_audit_logs (
    id uuid primary key default gen_random_uuid(),
    booking_id uuid not null references public.viewing_requests(id) on delete cascade,
    from_status text, to_status text not null, actor_id uuid,
    actor_role text not null check(actor_role in (''renter'',''owner'',''system'',''admin'')),
    actor_name text, note text, created_at timestamptz not null default now()
  );
  perform booking_id,from_status,to_status,actor_id,actor_role,actor_name,note from public.booking_audit_logs limit 0;
  create index if not exists idx_booking_audit_booking_id on public.booking_audit_logs(booking_id,created_at);
  alter table public.booking_audit_logs enable row level security;
  if not exists (select 1 from pg_policies where schemaname=''public'' and tablename=''booking_audit_logs''
      and policyname=''booking_audit_logs_read_policy'') then
    create policy booking_audit_logs_read_policy on public.booking_audit_logs for select to authenticated using(false);
  end if;
  grant select on public.booking_audit_logs to authenticated;
  revoke select on public.booking_audit_logs from public,anon;

-- 054_firebase_saves
-- Requires current_profile_id() from 032. Keep all existing rows and policy predicates.

do ''
declare
  p record;
  clauses text;
begin
  for p in
    select * from pg_policies
    where schemaname = ''''public''''
      and tablename in (''''saved_rooms'''',''''marketplace_items'''',''''user_hidden_items'''',''''viewing_requests'''')
      and (qual like ''''%auth.uid()%'''' or with_check like ''''%auth.uid()%'''')
  loop
    clauses := '''''''';
    if p.qual is not null then
      clauses := clauses || '''' using ('''' || replace(p.qual, ''''auth.uid()'''', ''''public.current_profile_id()'''') || '''')'''';
    end if;
    if p.with_check is not null then
      clauses := clauses || '''' with check ('''' || replace(p.with_check, ''''auth.uid()'''', ''''public.current_profile_id()'''') || '''')'''';
    end if;
    execute format(''''alter policy %I on public.%I%s'''',p.policyname,p.tablename,clauses);
  end loop;
end '';

create table if not exists public.saved_listings (
  user_id uuid not null references public.profiles(id),
  kind text not null check (kind in (''roommate'',''marketplace'')),
  listing_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id,kind,listing_id)
);
alter table public.saved_listings enable row level security;
do ''
begin
  if not exists (select 1 from pg_policies where schemaname=''''public'''' and tablename=''''saved_listings'''' and policyname=''''Own saved listings'''') then
    create policy "Own saved listings" on public.saved_listings for all to authenticated
      using (user_id = (select public.current_profile_id()))
      with check (user_id = (select public.current_profile_id()));
  end if;
end '';
grant select, insert, delete on public.saved_listings to authenticated;
-- 055_booking_participants
-- Apply after 032, 045 and 047. Keep the RPC signatures used by the web client.

alter table public.viewing_requests add column if not exists updated_at timestamptz default now();
alter table public.viewing_requests add column if not exists owner_response_note text;
-- Expand the original check from 003 without rewriting historical rows.
alter table public.viewing_requests drop constraint if exists viewing_requests_status_check;
alter table public.viewing_requests add constraint viewing_requests_status_check
  check (status in (''pending'',''confirmed'',''declined'',''completed'',''cancelled'',
    ''cancelled_by_renter'',''cancelled_by_owner'',''expired'',''rescheduled'')) not valid;

create or replace function public.valid_viewing_slot(slot text) returns boolean
language sql immutable as ''
  select coalesce(slot in (
    ''''08:30 - 09:30 (Sáng)'''',
    ''''09:30 - 10:30 (Sáng)'''',
    ''''10:30 - 11:30 (Trưa)'''',
    ''''14:00 - 15:00 (Chiều)'''',
    ''''15:30 - 16:30 (Chiều)'''',
    ''''17:30 - 18:30 (Tối)'''',
    ''''19:00 - 20:00 (Tối)''''
  ), false);
'';

create or replace function public.book_viewing_slot_atomic(
  p_room_id uuid, p_renter_id uuid, p_owner_id uuid, p_requested_date date,
  p_requested_time text, p_contact_phone text, p_message text default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as ''
declare
  actor uuid := public.current_profile_id();
  new_id uuid;
begin
  if actor is null or actor is distinct from p_renter_id or actor = p_owner_id
     or not exists (select 1 from public.rooms where id=p_room_id and owner_id=p_owner_id) then
    raise insufficient_privilege;
  end if;
  if coalesce(p_contact_phone,'''''''') !~ ''''^0[35789][0-9]{8}$'''' then
    return jsonb_build_object(''''success'''',false,''''message'''',''''Số điện thoại không hợp lệ.'''');
  end if;
  perform 1 from public.rooms where id=p_room_id and owner_id=p_owner_id
    and moderation_status=''''approved'''' and status in (''''available'''',''''Còn trống'''')
    and availability_status is distinct from ''''rented''''
    and coalesce(expires_at,coalesce(published_at,created_at)+interval ''''30 days'''') > now() for share;
  if not found then
    return jsonb_build_object(''''success'''',false,''''message'''',''''Phòng không còn nhận lịch.'''');
  end if;
  if not public.valid_viewing_slot(p_requested_time) or p_requested_date is null
     or p_requested_date < (now() at time zone ''''Asia/Ho_Chi_Minh'''')::date then
    return jsonb_build_object(''''success'''',false,''''message'''',''''Ngày hoặc giờ không hợp lệ.'''');
  end if;
  perform 1 from public.profiles where id=actor for update;
  if (select count(*) from public.viewing_requests where renter_id=actor and status=''''pending'''') >= 5 then
    return jsonb_build_object(''''success'''',false,''''error_code'''',''''MAX_PENDING_LIMIT_REACHED'''',''''message'''',''''Bạn đã có 5 lịch đang chờ.'''');
  end if;
  insert into public.viewing_requests(room_id,renter_id,owner_id,requested_date,requested_time,contact_phone,message,status)
    values(p_room_id,actor,p_owner_id,p_requested_date,p_requested_time,p_contact_phone,p_message,''''pending'''')
    returning id into new_id;
  return jsonb_build_object(''''success'''',true,''''booking_id'''',new_id);
exception when unique_violation then
  return jsonb_build_object(''''success'''',false,''''error_code'''',''''SLOT_ALREADY_BOOKED'''',''''message'''',''''Khung giờ đã được đặt.'''');
end;
'';

create or replace function public.transition_booking_status(
  p_booking_id uuid, p_next_status text, p_actor_id uuid, p_actor_role text,
  p_actor_name text default null, p_note text default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as ''
declare
  actor uuid := public.current_profile_id();
  b public.viewing_requests%rowtype;
  allowed boolean;
begin
  b := (select v from public.viewing_requests v where v.id=p_booking_id for update);
  if actor is null or actor is distinct from p_actor_id then raise insufficient_privilege; end if;
  if actor=b.owner_id and p_actor_role=''''owner'''' then
    allowed := (b.status=''''pending'''' and p_next_status in (''''confirmed'''',''''rescheduled''''))
      or (b.status=''''confirmed'''' and p_next_status=''''completed'''')
      or (b.status in (''''pending'''',''''confirmed'''',''''rescheduled'''') and p_next_status in (''''cancelled'''',''''cancelled_by_owner''''));
  elsif actor=b.renter_id and p_actor_role=''''renter'''' then
    allowed := (b.status=''''rescheduled'''' and p_next_status=''''confirmed'''')
      or (b.status in (''''pending'''',''''confirmed'''',''''rescheduled'''') and p_next_status in (''''cancelled'''',''''cancelled_by_renter''''));
  else
    raise insufficient_privilege;
  end if;
  if allowed is not true then
    return jsonb_build_object(''''success'''',false,''''error_code'''',''''INVALID_STATE_TRANSITION'''',''''message'''',''''Lịch đã thay đổi. Vui lòng tải lại.'''');
  end if;
  if (p_next_status=''''rescheduled'''' and (not public.valid_viewing_slot(p_note) or p_note=b.requested_time))
     or (b.status=''''rescheduled'''' and p_next_status=''''confirmed'''' and not public.valid_viewing_slot(b.owner_response_note)) then
    return jsonb_build_object(''''success'''',false,''''message'''',''''Giờ đề xuất không hợp lệ. Vui lòng đặt lại.'''');
  end if;
  update public.viewing_requests set status=p_next_status, updated_at=now(),
    requested_time=case when b.status=''''rescheduled'''' and p_next_status=''''confirmed''''
      then b.owner_response_note else b.requested_time end,
    owner_response_note=case when p_actor_role=''''owner'''' then coalesce(p_note,b.owner_response_note) else b.owner_response_note end
    where id=b.id;
  insert into public.booking_audit_logs(booking_id,from_status,to_status,actor_id,actor_role,actor_name,note)
    values(b.id,b.status,p_next_status,actor,p_actor_role,p_actor_name,p_note);
  return jsonb_build_object(''''success'''',true,''''booking_id'''',b.id,''''from_status'''',b.status,''''to_status'''',p_next_status);
exception when unique_violation then
  return jsonb_build_object(''''success'''',false,''''error_code'''',''''SLOT_ALREADY_BOOKED'''',''''message'''',''''Khung giờ đã được đặt.'''');
end;
'';
revoke execute on function public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text),
  public.transition_booking_status(uuid,text,uuid,text,text,text) from public, anon;
grant execute on function public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text),
  public.transition_booking_status(uuid,text,uuid,text,text,text) to authenticated;
revoke insert,update,delete on public.booking_audit_logs from public,anon,authenticated;
alter policy booking_audit_logs_read_policy on public.booking_audit_logs to authenticated
  using (exists (select 1 from public.viewing_requests v where v.id=booking_id
    and public.current_profile_id() in (v.owner_id,v.renter_id)));
-- Only RPCs may write. A restrictive policy also bounds older permissive read policies.
alter table public.viewing_requests enable row level security;
revoke insert,update,delete on public.viewing_requests from public,anon,authenticated;
revoke select on public.viewing_requests from public,anon;
grant select on public.viewing_requests to authenticated;
drop policy if exists booking_participants_only on public.viewing_requests;
create policy booking_participants_only on public.viewing_requests as restrictive for select to authenticated
  using ((select public.current_profile_id()) in (owner_id,renter_id) or (select public.is_admin()));
drop policy if exists booking_participants_read on public.viewing_requests;
create policy booking_participants_read on public.viewing_requests for select to authenticated
  using ((select public.current_profile_id()) in (owner_id,renter_id) or (select public.is_admin()));
alter view if exists public.view_owner_bookings set (security_invoker=true);

create or replace function public.occupied_viewing_slots(p_room_id uuid,p_requested_date date)
returns table(requested_time text) language sql stable security definer
set search_path = pg_catalog, public, pg_temp as ''
  select v.requested_time from public.viewing_requests v
  where v.room_id=p_room_id and v.requested_date=p_requested_date and v.status in (''''pending'''',''''confirmed'''');
'';
revoke execute on function public.occupied_viewing_slots(uuid,date) from public;
grant execute on function public.occupied_viewing_slots(uuid,date) to authenticated,anon;

create or replace function public.trg_booking_outbox_notify_fn()
returns trigger language plpgsql security definer set search_path = pg_catalog,public,pg_temp as ''
declare
  b public.viewing_requests%rowtype;
  recipient uuid;
  heading text;
begin
  b := (select v from public.viewing_requests v where v.id=new.booking_id);
  if b.id is null then raise no_data_found; end if;
  recipient := case when new.actor_role=''''owner'''' then b.renter_id else b.owner_id end;
  heading := case
    when new.to_status=''''confirmed'''' then ''''Lịch xem phòng đã được xác nhận''''
    when new.to_status=''''rescheduled'''' then ''''Chủ trọ đề xuất đổi giờ''''
    when new.to_status like ''''cancelled%'''' then ''''Lịch xem phòng đã hủy''''
    when new.to_status=''''completed'''' then ''''Đã hoàn thành lịch xem phòng''''
  end;
  if recipient is not null and heading is not null then
    insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
    values(recipient,''''booking_status_change'''',heading,
      format(''''%s • %s • %s'''',coalesce((select title from public.rooms where id=b.room_id),''''Phòng trọ''''),
        b.requested_date,case when new.to_status=''''rescheduled'''' then new.note else b.requested_time end),
      case when recipient=b.owner_id then ''''/chu-tro/lich-hen'''' else ''''/lich-hen'''' end,''''Xem lịch'''',false);
  end if;
  return new;
end;
'';
-- 056_e2e
-- Run as part of the atomic bundle generated with --056.

perform id,user_id,status,reviewed_at from public.owner_applications limit 0;
perform id,app_role,role,owner_application_status,updated_at from public.profiles limit 0;
perform id,owner_id,building_id,created_at,expires_at,published_at,status,moderation_status,availability_status,is_boosted,boost_expires_at from public.rooms limit 0;

-- Firebase subjects are text. Preserve each policy''s predicates and roles.
do ''
declare pol record; clauses text;
begin
  for pol in select * from pg_policies where schemaname=''''public''''
    and tablename in (''''messages'''',''''conversations'''',''''k23_issues'''',''''k23_expenses'''',''''k23_contracts'''',''''k23_tenants'''',''''meter_readings'''',''''building_services'''')
    and (qual like ''''%auth.uid()%'''' or with_check like ''''%auth.uid()%'''')
  loop
    clauses := coalesce('''' using ('''' || replace(pol.qual,''''auth.uid()'''',''''public.current_profile_id()'''') || '''')'''','''''''')
            || coalesce('''' with check ('''' || replace(pol.with_check,''''auth.uid()'''',''''public.current_profile_id()'''') || '''')'''','''''''');
    execute format(''''alter policy %I on public.%I%s'''',pol.policyname,pol.tablename,clauses);
  end loop;
end;
'';

alter table public.rooms enable row level security;
revoke delete on public.rooms from public,anon;
drop policy if exists room_delete_guard_056 on public.rooms;
create policy room_delete_guard_056 on public.rooms as restrictive for delete to public
  using (owner_id=public.current_profile_id() or public.is_admin());

create or replace function public.guard_boost_056() returns trigger
language plpgsql set search_path=pg_catalog,public,pg_temp as ''
begin
  if new.is_boosted and (not coalesce(old.is_boosted,false) or new.boost_expires_at is distinct from old.boost_expires_at)
    and (coalesce(new.expires_at,coalesce(new.published_at,new.created_at)+interval ''''30 days'''') <= now()
      or new.moderation_status is distinct from ''''approved''''
      or new.status not in (''''available'''',''''Còn trống'''') or new.availability_status=''''rented'''') then
    raise exception ''''Tin không còn khả dụng để đẩy.'''';
  end if;
  return new;
end;
'';
drop trigger if exists guard_boost_056 on public.rooms;
create trigger guard_boost_056 before update of is_boosted,boost_expires_at on public.rooms
  for each row execute function public.guard_boost_056();

create or replace function public.approve_owner_056(p_application uuid,p_user text)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as ''
declare target uuid;
begin
  if public.is_admin() is not true then raise insufficient_privilege; end if;
  select p.id into strict target from public.owner_applications a
    join public.profiles p on p.id::text=a.user_id::text
    where a.id=p_application and a.status=''''pending'''' and p.id::text=p_user
    and p.app_role is distinct from ''''admin'''' and p.role is distinct from ''''admin''''
    for update of a,p;
  update public.profiles set app_role=''''owner'''',role=''''owner'''',owner_application_status=''''approved'''',updated_at=now()
    where id=target;
  update public.owner_applications set status=''''approved'''',reviewed_at=now() where id=p_application;
end;
'';
revoke execute on function public.approve_owner_056(uuid,text) from public,anon;
grant execute on function public.approve_owner_056(uuid,text) to authenticated;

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
perform building_id,owner_id,staff_name,staff_phone,building_name,role_type,can_record_meter,can_manage_issues,can_collect_cash,can_view_revenue,created_at from public.k23_staff_assignments limit 0;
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
-- All writes run under the caller''s RLS, in one transaction.
create or replace function public.contract_056(op text, payload jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as ''
declare
  actor uuid := public.current_profile_id();
  rid uuid;
  tid uuid;
  cid uuid;
  result jsonb;
  months integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  if op=''''create'''' then
    rid := (payload->>''''room_id'''')::uuid;
  else
    cid := (payload->>''''contract_id'''')::uuid;
    select room_id into strict rid from public.k23_contracts where id=cid and owner_id=actor;
  end if;
  perform 1 from public.rooms where id=rid and owner_id=actor for update;
  if not found then raise insufficient_privilege; end if;
  if op=''''create'''' then
    if not coalesce((payload->>''''is_roommate_member'''')::boolean,false)
       and exists(select 1 from public.k23_contracts where room_id=rid and status=''''active'''' and end_date>=current_date) then
      raise exception ''''Phòng đã có hợp đồng đang hoạt động.'''';
    end if;
    if (payload->>''''end_date'''')::date <= (payload->>''''start_date'''')::date
       or (payload->>''''rent_amount'''')::numeric < 0 or (payload->>''''deposit_amount'''')::numeric < 0 then
      raise exception ''''Thời hạn hoặc số tiền không hợp lệ.'''';
    end if;
    tid := (payload->>''''tenant_id'''')::uuid;
    if tid is null then
      insert into public.k23_tenants(owner_id,full_name,phone,email,id_card_number,hometown,vehicle_plate,id_card_front_url,id_card_back_url)
      values(actor,payload->>''''tenant_name'''',payload->>''''tenant_phone'''',payload->>''''tenant_email'''',payload->>''''tenant_id_card'''',
        payload->>''''tenant_hometown'''',payload->>''''tenant_vehicle_plate'''',payload->>''''tenant_id_front_url'''',payload->>''''tenant_id_back_url'''')
      returning id into strict tid;
    elsif not exists(select 1 from public.k23_tenants where owner_id=actor and id=tid) then
      raise insufficient_privilege;
    end if;
    insert into public.k23_contracts as c(contract_code,owner_id,room_id,tenant_id,start_date,end_date,rent_amount,deposit_amount,
      payment_cycle_months,payment_due_day,status,notes)
    values(''''HD-''''||left(gen_random_uuid()::text,8),actor,rid,tid,(payload->>''''start_date'''')::date,(payload->>''''end_date'''')::date,
      (payload->>''''rent_amount'''')::numeric,(payload->>''''deposit_amount'''')::numeric,coalesce((payload->>''''payment_cycle_months'''')::int,1),
      coalesce((payload->>''''payment_due_day'''')::int,5),''''active'''',payload->>''''notes'''')
    returning to_jsonb(c) into strict result;
    update public.rooms set status=''''rented'''',availability_status=''''rented'''' where id=rid and owner_id=actor;
    if not found then raise insufficient_privilege; end if;
  elsif op=''''renew'''' then
    months := (payload->>''''months'''')::integer;
    if months is null or months<=0 then raise exception ''''Số tháng không hợp lệ.''''; end if;
    update public.k23_contracts as c set end_date=(end_date+make_interval(months=>months))::date,status=''''active'''',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status=''''active'''' returning to_jsonb(c) into strict result;
  elsif op=''''terminate'''' then
    update public.k23_contracts as c set status=''''terminated'''',updated_at=now()
      where id=cid and owner_id=actor and room_id=rid and status<>''''terminated'''' returning to_jsonb(c) into strict result;
    if not exists(select 1 from public.k23_contracts where room_id=rid and status=''''active'''' and end_date>=current_date) then
      update public.rooms set status=''''available'''',availability_status=''''available'''' where id=rid and owner_id=actor;
      if not found then raise insufficient_privilege; end if;
    end if;
  else raise exception ''''Thao tác hợp đồng không hợp lệ.'''';
  end if;
  return result;
end;
'';
revoke execute on function public.contract_056(text,jsonb) from public,anon;
grant execute on function public.contract_056(text,jsonb) to authenticated;
  if not exists (select 1 from pg_trigger where tgrelid=''public.booking_audit_logs''::regclass
      and tgname=''trg_booking_outbox_notify'') then
    create trigger trg_booking_outbox_notify after insert on public.booking_audit_logs
      for each row execute function public.trg_booking_outbox_notify_fn();
  end if;
  perform user_id,kind,listing_id,created_at from public.saved_listings limit 0;
  if has_table_privilege(''authenticated'',''public.viewing_requests'',''INSERT,UPDATE,DELETE'')
     or has_function_privilege(''anon'',''public.transition_booking_status(uuid,text,uuid,text,text,text)'',''EXECUTE'')
     or has_function_privilege(''anon'',''public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)'',''EXECUTE'') then
    raise exception ''Quyền ghi lịch chưa được giới hạn. Hủy cập nhật.'';
  end if;
  missing := (-- Chỉ đọc cấu hình. Không sửa dữ liệu.
with checks(ten, ok) as (values
(''054 - Mục đã lưu'', exists (
 select 1 from pg_policies where schemaname=''public'' and tablename=''saved_listings''
 and policyname=''Own saved listings'' and qual like ''%current_profile_id%'' and with_check like ''%current_profile_id%'' and (select relrowsecurity from pg_class where oid=to_regclass(''public.saved_listings'')))),
(''055 - Khung giờ'', to_regprocedure(''public.occupied_viewing_slots(uuid,date)'') is not null),
(''055 - Quyền xem lịch'', exists (
 select 1 from pg_policies where schemaname=''public'' and tablename=''viewing_requests''
 and policyname=''booking_participants_only'' and permissive=''RESTRICTIVE'')),
(''055 - Đặt lịch'', exists (select 1 from pg_proc where oid=to_regprocedure(''public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)'') and prosrc like ''%valid_viewing_slot%'')),
(''055 - Đổi giờ'', exists (select 1 from pg_proc where oid=to_regprocedure(''public.transition_booking_status(uuid,text,uuid,text,text,text)'') and prosrc like ''%valid_viewing_slot%'')),
(''055 - Hàm thông báo'', exists (select 1 from pg_proc where oid=to_regprocedure(''public.trg_booking_outbox_notify_fn()'') and prosrc like ''%Chủ trọ đề xuất đổi giờ%'')),
(''055 - Kích hoạt thông báo'', exists (select 1 from pg_trigger where tgrelid=to_regclass(''public.booking_audit_logs'') and tgname=''trg_booking_outbox_notify'' and tgtype=5 and tgfoid=to_regprocedure(''public.trg_booking_outbox_notify_fn()'') and tgenabled in (''O'',''A'')))
,
(''056 - Lịch'', exists(select 1 from pg_proc where oid=to_regprocedure(''public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)'') and prosrc like ''%expires_at%'' and prosrc like ''%35789%'')),
(''056 - Duyệt chủ trọ'', not has_function_privilege(''anon'',''public.approve_owner_056(uuid,text)'',''EXECUTE'')),
(''056 - Xóa phòng'', not has_table_privilege(''anon'',''public.rooms'',''DELETE'') and exists(select 1 from pg_policies where schemaname=''public'' and tablename=''rooms'' and policyname=''room_delete_guard_056'')),
(''056 - Đẩy tin'', exists(select 1 from pg_trigger where tgrelid=''public.rooms''::regclass and tgname=''guard_boost_056'' and tgenabled=''O'')),
(''056 - Nhân viên'', exists(select 1 from pg_policies where schemaname=''public'' and tablename=''k23_staff_assignments'' and policyname=''staff_boundary_056'' and permissive=''RESTRICTIVE'')),
(''056 - Hợp đồng'', not has_function_privilege(''anon'',''public.contract_056(text,jsonb)'',''EXECUTE'')),
(''056 - Firebase'', not exists(select 1 from pg_policies where schemaname=''public'' and tablename in (''messages'',''conversations'',''k23_issues'',''k23_expenses'',''k23_contracts'',''k23_tenants'',''meter_readings'',''building_services'') and (qual like ''%auth.uid()%'' or with_check like ''%auth.uid()%'')))
)
  select string_agg(ten, '', '') from checks where ok is not true);
  if missing is not null then
    raise exception ''Hủy cập nhật. Chưa đạt kiểm tra %'', missing;
  end if;
  notify pgrst, ''reload schema'';
end;';

-- Chỉ đọc cấu hình. Không sửa dữ liệu.
with checks(ten, ok) as (values
('054 - Mục đã lưu', exists (
 select 1 from pg_policies where schemaname='public' and tablename='saved_listings'
 and policyname='Own saved listings' and qual like '%current_profile_id%' and with_check like '%current_profile_id%' and (select relrowsecurity from pg_class where oid=to_regclass('public.saved_listings')))),
('055 - Khung giờ', to_regprocedure('public.occupied_viewing_slots(uuid,date)') is not null),
('055 - Quyền xem lịch', exists (
 select 1 from pg_policies where schemaname='public' and tablename='viewing_requests'
 and policyname='booking_participants_only' and permissive='RESTRICTIVE')),
('055 - Đặt lịch', exists (select 1 from pg_proc where oid=to_regprocedure('public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)') and prosrc like '%valid_viewing_slot%')),
('055 - Đổi giờ', exists (select 1 from pg_proc where oid=to_regprocedure('public.transition_booking_status(uuid,text,uuid,text,text,text)') and prosrc like '%valid_viewing_slot%')),
('055 - Hàm thông báo', exists (select 1 from pg_proc where oid=to_regprocedure('public.trg_booking_outbox_notify_fn()') and prosrc like '%Chủ trọ đề xuất đổi giờ%')),
('055 - Kích hoạt thông báo', exists (select 1 from pg_trigger where tgrelid=to_regclass('public.booking_audit_logs') and tgname='trg_booking_outbox_notify' and tgtype=5 and tgfoid=to_regprocedure('public.trg_booking_outbox_notify_fn()') and tgenabled in ('O','A')))
,
('056 - Lịch', exists(select 1 from pg_proc where oid=to_regprocedure('public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)') and prosrc like '%expires_at%' and prosrc like '%35789%')),
('056 - Duyệt chủ trọ', not has_function_privilege('anon','public.approve_owner_056(uuid,text)','EXECUTE')),
('056 - Xóa phòng', not has_table_privilege('anon','public.rooms','DELETE') and exists(select 1 from pg_policies where schemaname='public' and tablename='rooms' and policyname='room_delete_guard_056')),
('056 - Đẩy tin', exists(select 1 from pg_trigger where tgrelid='public.rooms'::regclass and tgname='guard_boost_056' and tgenabled='O')),
('056 - Nhân viên', exists(select 1 from pg_policies where schemaname='public' and tablename='k23_staff_assignments' and policyname='staff_boundary_056' and permissive='RESTRICTIVE')),
('056 - Hợp đồng', not has_function_privilege('anon','public.contract_056(text,jsonb)','EXECUTE')),
('056 - Firebase', not exists(select 1 from pg_policies where schemaname='public' and tablename in ('messages','conversations','k23_issues','k23_expenses','k23_contracts','k23_tenants','meter_readings','building_services') and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')))
)
select count(*) filter (where ok) || '/' || count(*) as so_muc_dat,
  case when bool_and(ok is true) then 'ĐẠT' else 'CHƯA ĐỦ' end as ket_qua,
  string_agg(ten, ', ') filter (where ok is not true) as con_thieu,
  (select count(*) from public.rooms r where r.expires_at <= now()) as tin_het_han,
  (select count(*) from public.rooms r where not exists (select 1 from public.buildings b where b.id=r.building_id and b.owner_id=r.owner_id)) as phong_can_kiem_tra_toa
from checks;
-- HET TRO XINH 056
