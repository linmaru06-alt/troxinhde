begin;
set local lock_timeout='5s';
select 'public.valid_viewing_slot(text)'::regprocedure,
       'public.current_profile_id()'::regprocedure,
       'public.book_viewing_slot_atomic(uuid,uuid,uuid,date,text,text,text)'::regprocedure,
       'public.transition_booking_status(uuid,text,uuid,text,text,text)'::regprocedure;
select requested_date,requested_time,owner_response_note from public.viewing_requests limit 0;
-- Tính hạn khi đọc và ghi. Giữ nguyên lịch sử và nhật ký cũ.
create or replace function public.viewing_future_061(d date, slot text)
returns boolean language sql volatile set search_path=pg_catalog as $$
  select case when d is not null and slot ~ '^([01][0-9]|2[0-3]):[0-5][0-9]'
    then (d + left(slot,5)::time) > (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')
    else false end;
$$;
revoke execute on function public.viewing_future_061(date,text) from public,anon,authenticated;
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
  if coalesce(p_contact_phone,'') !~ '^0[35789][0-9]{8}$' then
    return jsonb_build_object('success',false,'message','Số điện thoại không hợp lệ.');
  end if;
  perform 1 from public.rooms where id=p_room_id and owner_id=p_owner_id
    and moderation_status='approved' and status in ('available','Còn trống')
    and availability_status is distinct from 'rented'
    and coalesce(expires_at,coalesce(published_at,created_at)+interval '30 days') > now() for share;
  if not found then
    return jsonb_build_object('success',false,'message','Phòng không còn nhận lịch.');
  end if;
  if not public.valid_viewing_slot(p_requested_time) or p_requested_date is null
     or not public.viewing_future_061(p_requested_date,p_requested_time) then
    return jsonb_build_object('success',false,'message','Ngày hoặc giờ không hợp lệ.');
  end if;
  perform 1 from public.profiles where id=actor for update;
  if not public.viewing_future_061(p_requested_date,p_requested_time) then
    return jsonb_build_object('success',false,'message','Đã qua giờ hẹn.');
  end if;
  if (select count(*) from public.viewing_requests where renter_id=actor and status='pending'
        and public.viewing_future_061(requested_date,requested_time)) >= 5 then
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
  b := (select v from public.viewing_requests v where v.id=p_booking_id for update);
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
  if (b.status='pending' and not public.viewing_future_061(b.requested_date,b.requested_time))
     or (b.status='rescheduled' and not public.viewing_future_061(b.requested_date,b.owner_response_note))
     or (p_next_status='rescheduled' and not public.viewing_future_061(b.requested_date,p_note))
     or (b.status='confirmed' and p_next_status<>'completed'
         and not public.viewing_future_061(b.requested_date,b.requested_time)) then
    return jsonb_build_object('success',false,'error_code','SLOT_EXPIRED','message','Đã qua giờ hẹn.');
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
do $check$
begin
  if public.viewing_future_061(current_date-2,'08:30')
     or not public.viewing_future_061(current_date+2,'08:30')
     or public.viewing_future_061(current_date+2,'25:30') then
    raise exception 'Kiểm tra thời gian không đạt';
  end if;
end;
$check$;
commit;
select 'Trọ Xinh 061 OK' as ket_qua;
