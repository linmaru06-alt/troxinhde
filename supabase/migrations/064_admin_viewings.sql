-- Trọ Xinh 064. Chạy toàn bộ sau 063. Chỉ đọc lịch, không cấp quyền đọc bảng.
begin;
set local lock_timeout = '5s';

create or replace function public.admin_viewings_064(page_offset integer default 0)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
as $viewings$
begin
  perform public.require_admin_063();
  if page_offset is null or page_offset < 0 then
    raise exception 'Trang không hợp lệ';
  end if;
  return (
    select coalesce(jsonb_agg(item order by created_at desc nulls last, id desc), '[]'::jsonb)
    from (
      select v.id, v.created_at, jsonb_build_object(
        'id', v.id,
        'requested_date', v.requested_date,
        'requested_time', v.requested_time,
        'contact_phone', v.contact_phone,
        'message', v.message,
        'status', v.status,
        'owner_response_note', v.owner_response_note,
        'rooms', jsonb_build_object('name', r.title, 'price', r.price),
        'renter', jsonb_build_object('full_name', tenant.full_name),
        'owner', jsonb_build_object('full_name', landlord.full_name, 'phone', landlord.phone)
      ) as item
      from public.viewing_requests v
      left join public.rooms r on r.id = v.room_id
      left join public.profiles tenant on tenant.id = v.renter_id
      left join public.profiles landlord on landlord.id = v.owner_id
      order by v.created_at desc nulls last, v.id desc
      limit 100 offset page_offset
    ) page
  );
end;
$viewings$;

revoke all on function public.admin_viewings_064(integer) from public, anon, authenticated;
-- Firebase có thể dùng vai trò mặc định. Mọi yêu cầu đều phải qua require_admin_063.
grant execute on function public.admin_viewings_064(integer) to anon, authenticated;

do $verify$
begin
  perform id, created_at, room_id, owner_id, renter_id, requested_date, requested_time,
          contact_phone, message, status, owner_response_note from public.viewing_requests limit 0;
  perform id, title, price from public.rooms limit 0;
  perform id, full_name, phone from public.profiles limit 0;
  if to_regprocedure('public.require_admin_063()') is null then
    raise exception 'Thiếu SQL 063';
  end if;
  if nullif(auth.jwt()->>'sub','') is null then
    begin
      perform public.admin_viewings_064(0);
      raise exception 'Không chặn được khách';
    exception when insufficient_privilege then null;
    end;
  end if;
end;
$verify$;
notify pgrst, 'reload schema';
commit;
select 'Trọ Xinh 064 OK' as ket_qua;
