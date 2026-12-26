-- Trọ Xinh 054 + 055. Chạy cùng bản web đã cập nhật. Không chứa tài khoản hay khóa.
-- Bản gộp tạo từ scripts/bundle-stabilization-sql.mjs
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regprocedure('public.current_profile_id()') is null or to_regprocedure('public.is_admin()') is null
      or to_regclass('public.idx_unique_active_viewing_slot') is null
      or not exists (select 1 from pg_trigger where tgrelid='public.booking_audit_logs'::regclass
        and tgname='trg_booking_outbox_notify' and tgenabled <> 'D') then
    raise exception 'Thiếu cấu hình nền 032, 045 hoặc 047. Dừng cập nhật.';
  end if;
  perform id,firebase_uid from public.profiles limit 0;
  perform id,title,owner_id from public.rooms limit 0;
  perform user_id,room_id from public.saved_rooms limit 0;
  perform user_id,type,title,body,cta_url,cta_label,is_read from public.notifications limit 0;
  perform id,room_id,owner_id,renter_id,requested_date,requested_time,status,contact_phone,message from public.viewing_requests limit 0;
  perform booking_id,from_status,to_status,actor_id,actor_role,actor_name,note from public.booking_audit_logs limit 0;
end $$;
-- 054_firebase_saves
-- Requires current_profile_id() from 032. Keep all existing rows and policy predicates.

do $$
declare
  p record;
  clauses text;
begin
  for p in
    select * from pg_policies
    where schemaname = 'public'
      and tablename in ('saved_rooms','marketplace_items','user_hidden_items','viewing_requests')
      and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    clauses := '';
    if p.qual is not null then
      clauses := clauses || ' using (' || replace(p.qual, 'auth.uid()', 'public.current_profile_id()') || ')';
    end if;
    if p.with_check is not null then
      clauses := clauses || ' with check (' || replace(p.with_check, 'auth.uid()', 'public.current_profile_id()') || ')';
    end if;
    execute format('alter policy %I on public.%I%s',p.policyname,p.tablename,clauses);
  end loop;
end $$;

create table if not exists public.saved_listings (
  user_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('roommate','marketplace')),
  listing_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id,kind,listing_id)
);
alter table public.saved_listings enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='saved_listings' and policyname='Own saved listings') then
    create policy "Own saved listings" on public.saved_listings for all to authenticated
      using (user_id = (select public.current_profile_id()))
      with check (user_id = (select public.current_profile_id()));
  end if;
end $$;
grant select, insert, delete on public.saved_listings to authenticated;

-- 055_booking_participants
-- Apply after 032, 045 and 047. Keep the RPC signatures used by the web client.

alter table public.viewing_requests add column if not exists updated_at timestamptz default now();
alter table public.viewing_requests add column if not exists owner_response_note text;
-- Expand the original check from 003 without rewriting historical rows.
alter table public.viewing_requests drop constraint if exists viewing_requests_status_check;
alter table public.viewing_requests add constraint viewing_requests_status_check
  check (status in ('pending','confirmed','declined','completed','cancelled',
    'cancelled_by_renter','cancelled_by_owner','expired','rescheduled')) not valid;

create or replace function public.valid_viewing_slot(slot text) returns boolean
language sql immutable as $$
  select coalesce(slot in (
    '08:30 - 09:30 (Sáng)',
    '09:30 - 10:30 (Sáng)',
    '10:30 - 11:30 (Trưa)',
    '14:00 - 15:00 (Chiều)',
    '15:30 - 16:30 (Chiều)',
    '17:30 - 18:30 (Tối)',
    '19:00 - 20:00 (Tối)'
  ), false);
$$;

create or replace function public.book_viewing_slot_atomic(
  p_room_id uuid, p_renter_id uuid, p_owner_id uuid, p_requested_date date,
  p_requested_time text, p_contact_phone text, p_message text default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  actor uuid := public.current_profile_id();
  new_id uuid;
begin
  if actor is null or actor is distinct from p_renter_id or actor = p_owner_id
     or not exists (select 1 from public.rooms where id=p_room_id and owner_id=p_owner_id) then
    raise insufficient_privilege;
  end if;
  if not public.valid_viewing_slot(p_requested_time) or p_requested_date is null
     or p_requested_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    return jsonb_build_object('success',false,'message','Ngày hoặc giờ không hợp lệ.');
  end if;
  perform 1 from public.profiles where id=actor for update;
  if (select count(*) from public.viewing_requests where renter_id=actor and status='pending') >= 5 then
    return jsonb_build_object('success',false,'error_code','MAX_PENDING_LIMIT_REACHED','message','Bạn đã có 5 lịch đang chờ.');
  end if;
  insert into public.viewing_requests(room_id,renter_id,owner_id,requested_date,requested_time,contact_phone,message,status)
    values(p_room_id,actor,p_owner_id,p_requested_date,p_requested_time,p_contact_phone,p_message,'pending')
    returning id into new_id;
  return jsonb_build_object('success',true,'booking_id',new_id);
exception when unique_violation then
  return jsonb_build_object('success',false,'error_code','SLOT_ALREADY_BOOKED','message','Khung giờ đã được đặt.');
end;
$$;

create or replace function public.transition_booking_status(
  p_booking_id uuid, p_next_status text, p_actor_id uuid, p_actor_role text,
  p_actor_name text default null, p_note text default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  actor uuid := public.current_profile_id();
  b public.viewing_requests%rowtype;
  allowed boolean;
begin
  select * into b from public.viewing_requests where id=p_booking_id for update;
  if actor is null or actor is distinct from p_actor_id then raise insufficient_privilege; end if;
  if actor=b.owner_id and p_actor_role='owner' then
    allowed := (b.status='pending' and p_next_status in ('confirmed','rescheduled'))
      or (b.status='confirmed' and p_next_status='completed')
      or (b.status in ('pending','confirmed','rescheduled') and p_next_status in ('cancelled','cancelled_by_owner'));
  elsif actor=b.renter_id and p_actor_role='renter' then
    allowed := (b.status='rescheduled' and p_next_status='confirmed')
      or (b.status in ('pending','confirmed','rescheduled') and p_next_status in ('cancelled','cancelled_by_renter'));
  else
    raise insufficient_privilege;
  end if;
  if allowed is not true then
    return jsonb_build_object('success',false,'error_code','INVALID_STATE_TRANSITION','message','Lịch đã thay đổi. Vui lòng tải lại.');
  end if;
  if (p_next_status='rescheduled' and (not public.valid_viewing_slot(p_note) or p_note=b.requested_time))
     or (b.status='rescheduled' and p_next_status='confirmed' and not public.valid_viewing_slot(b.owner_response_note)) then
    return jsonb_build_object('success',false,'message','Giờ đề xuất không hợp lệ. Vui lòng đặt lại.');
  end if;
  update public.viewing_requests set status=p_next_status, updated_at=now(),
    requested_time=case when b.status='rescheduled' and p_next_status='confirmed'
      then b.owner_response_note else b.requested_time end,
    owner_response_note=case when p_actor_role='owner' then coalesce(p_note,b.owner_response_note) else b.owner_response_note end
    where id=b.id;
  insert into public.booking_audit_logs(booking_id,from_status,to_status,actor_id,actor_role,actor_name,note)
    values(b.id,b.status,p_next_status,actor,p_actor_role,p_actor_name,p_note);
  return jsonb_build_object('success',true,'booking_id',b.id,'from_status',b.status,'to_status',p_next_status);
exception when unique_violation then
  return jsonb_build_object('success',false,'error_code','SLOT_ALREADY_BOOKED','message','Khung giờ đã được đặt.');
end;
$$;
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
set search_path = pg_catalog, public, pg_temp as $$
  select v.requested_time from public.viewing_requests v
  where v.room_id=p_room_id and v.requested_date=p_requested_date and v.status in ('pending','confirmed');
$$;
revoke execute on function public.occupied_viewing_slots(uuid,date) from public;
grant execute on function public.occupied_viewing_slots(uuid,date) to authenticated,anon;

create or replace function public.trg_booking_outbox_notify_fn()
returns trigger language plpgsql security definer set search_path = pg_catalog,public,pg_temp as $$
declare
  b public.viewing_requests%rowtype;
  recipient uuid;
  heading text;
begin
  select * into strict b from public.viewing_requests where id=new.booking_id;
  recipient := case when new.actor_role='owner' then b.renter_id else b.owner_id end;
  heading := case
    when new.to_status='confirmed' then 'Lịch xem phòng đã được xác nhận'
    when new.to_status='rescheduled' then 'Chủ trọ đề xuất đổi giờ'
    when new.to_status like 'cancelled%' then 'Lịch xem phòng đã hủy'
    when new.to_status='completed' then 'Đã hoàn thành lịch xem phòng'
  end;
  if recipient is not null and heading is not null then
    insert into public.notifications(user_id,type,title,body,cta_url,cta_label,is_read)
    values(recipient,'booking_status_change',heading,
      format('%s • %s • %s',coalesce((select title from public.rooms where id=b.room_id),'Phòng trọ'),
        b.requested_date,case when new.to_status='rescheduled' then new.note else b.requested_time end),
      case when recipient=b.owner_id then '/chu-tro/lich-hen' else '/lich-hen' end,'Xem lịch',false);
  end if;
  return new;
end;
$$;

commit;
select 'Tro Xinh 054 + 055 OK' as ket_qua;
