-- Trọ Xinh 071: sửa lỗi đăng phòng bị RLS room_insert_guard_066 chặn
-- và bổ sung cột kiểm duyệt tòa nhà của SQL 070 trong cùng một lần chạy.
-- Nguyên nhân: room_owner_066() cũ chỉ công nhận profiles.app_role='owner',
-- trong khi một số hồ sơ đã duyệt chủ trọ lại lệch giữa role/app_role/
-- owner_application_status hoặc đơn owner_applications đã approved.
begin;

-- 1. Bổ sung cột kiểm duyệt cho buildings (SQL 070)
alter table public.buildings
  add column if not exists moderation_status text,
  add column if not exists rejection_reason text;

update public.buildings
set moderation_status = case
  when status = 'pending' then 'pending'
  else 'approved'
end
where moderation_status is null
   or moderation_status not in ('pending', 'approved', 'rejected');

alter table public.buildings
  alter column moderation_status set default 'pending',
  alter column moderation_status set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'buildings_moderation_status_check'
      and conrelid = 'public.buildings'::regclass
  ) then
    alter table public.buildings
      add constraint buildings_moderation_status_check
      check (moderation_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

create index if not exists idx_buildings_moderation_status
  on public.buildings (moderation_status);

-- 2. Công nhận chủ trọ nhất quán với giao diện và hồ sơ đã duyệt.
-- Vẫn bắt buộc đúng Firebase UID trong token, đúng project troxinh-eb,
-- không phải phiên ẩn danh/demo và không bị khóa.
create or replace function public.room_owner_066() returns uuid
language sql stable security definer set search_path=pg_catalog,public,pg_temp
as $fn$
  select p.id
  from public.profiles p
  where (
      p.firebase_uid = auth.jwt()->>'sub'
      or (
        coalesce(p.firebase_uid, '') = ''
        and coalesce((auth.jwt()->>'email_verified')::boolean, false)
        and coalesce(auth.jwt()->>'email', '') <> ''
        and lower(coalesce(to_jsonb(p)->>'email', '')) = lower(auth.jwt()->>'email')
      )
    )
    and auth.jwt()->>'iss' = 'https://securetoken.google.com/troxinh-eb'
    and auth.jwt()->>'aud' = 'troxinh-eb'
    and coalesce(auth.jwt()->'firebase'->>'sign_in_provider', '') not in ('', 'anonymous')
    and coalesce(p.firebase_uid, '') !~* '^demo[_-]'
    and coalesce(to_jsonb(p)->>'is_demo_account', 'false') = 'false'
    and coalesce(to_jsonb(p)->>'is_banned', 'false') = 'false'
    and (
      coalesce(to_jsonb(p)->>'app_role', '') = 'owner'
      or coalesce(to_jsonb(p)->>'role', '') = 'owner'
      or coalesce(to_jsonb(p)->>'owner_application_status', '') = 'approved'
      or exists (
        select 1
        from public.owner_applications oa
        where coalesce(to_jsonb(oa)->>'status', '') = 'approved'
          and to_jsonb(oa)->>'user_id' = p.id::text
      )
    )
  order by (p.firebase_uid = auth.jwt()->>'sub') desc
  limit 1
$fn$;

revoke all on function public.room_owner_066() from public;
grant execute on function public.room_owner_066() to anon, authenticated;

-- 3. Giữ nguyên hàng rào kiểm duyệt: chỉ chủ trọ thật, phòng mới luôn pending.
alter table public.rooms enable row level security;
drop policy if exists room_insert_guard_066 on public.rooms;
create policy room_insert_guard_066 on public.rooms as restrictive for insert to anon, authenticated
with check (owner_id = (select public.room_owner_066()) and moderation_status = 'pending');

commit;

notify pgrst, 'reload schema';

select 'Trọ Xinh 071 OK' as ket_qua;
