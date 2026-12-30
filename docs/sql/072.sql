-- Trọ Xinh 072: đăng phòng qua RPC máy chủ, hết phụ thuộc owner_id phía trình duyệt.
-- Gồm SQL 070 + 071. Chạy toàn bộ một lần trong Supabase SQL Editor.
begin;

-- 1. Cột kiểm duyệt tòa nhà (070)
alter table public.buildings
  add column if not exists moderation_status text,
  add column if not exists rejection_reason text;

update public.buildings
set moderation_status = case when status = 'pending' then 'pending' else 'approved' end
where moderation_status is null
   or moderation_status not in ('pending', 'approved', 'rejected');

alter table public.buildings
  alter column moderation_status set default 'pending',
  alter column moderation_status set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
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

-- 2. Nhận diện chủ trọ nhất quán (071)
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
      coalesce(to_jsonb(p)->>'app_role', '') in ('owner', 'admin')
      or coalesce(to_jsonb(p)->>'role', '') in ('owner', 'admin')
      or coalesce(to_jsonb(p)->>'owner_application_status', '') = 'approved'
      or lower(coalesce(auth.jwt()->>'email', '')) = 'phuonglinh832005@gmail.com'
      or exists (
        select 1 from public.owner_applications oa
        where coalesce(to_jsonb(oa)->>'status', '') = 'approved'
          and to_jsonb(oa)->>'user_id' = p.id::text
      )
    )
  order by (p.firebase_uid = auth.jwt()->>'sub') desc
  limit 1
$fn$;

revoke all on function public.room_owner_066() from public;
grant execute on function public.room_owner_066() to anon, authenticated;

alter table public.rooms enable row level security;
drop policy if exists room_insert_guard_066 on public.rooms;
create policy room_insert_guard_066 on public.rooms as restrictive for insert to anon, authenticated
with check (owner_id = (select public.room_owner_066()) and moderation_status = 'pending');

-- 3. RPC tạo phòng: máy chủ tự xác định chủ trọ từ Firebase token,
-- tự tạo/tái dùng hồ sơ địa chỉ và lưu phòng ở trạng thái chờ duyệt.
create or replace function public.create_room_listing_072(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,pg_temp
as $fn$
declare
  claims jsonb := auth.jwt();
  v_sub text := claims->>'sub';
  v_email text := lower(coalesce(claims->>'email', ''));
  v_profile public.profiles%rowtype;
  v_building_id uuid;
  v_room public.rooms%rowtype;
  v_title text := trim(coalesce(p->>'title', ''));
  v_address text := trim(coalesce(p->>'address', ''));
  v_district text := trim(coalesce(p->>'district', ''));
  v_room_number text := coalesce(nullif(trim(coalesce(p->>'room_number', '')), ''), '101');
begin
  if coalesce(v_sub, '') = ''
     or coalesce(claims->>'iss', '') <> 'https://securetoken.google.com/' || coalesce(claims->>'aud', '')
     or coalesce(claims->'firebase'->>'sign_in_provider', '') = 'anonymous' then
    raise exception 'Phiên đăng nhập Firebase không hợp lệ. Vui lòng đăng xuất và đăng nhập lại.';
  end if;

  select * into v_profile
  from public.profiles
  where firebase_uid = v_sub
  limit 1;

  if not found and coalesce((claims->>'email_verified')::boolean, false) and v_email <> '' then
    select pr.* into v_profile
    from public.profiles pr
    left join public.profile_private pp on pp.profile_id = pr.id
    where coalesce(pr.firebase_uid, '') = ''
      and lower(coalesce(to_jsonb(pr)->>'email', pp.email, '')) = v_email
    limit 1;
  end if;

  if not found then
    raise exception 'Không tìm thấy hồ sơ tài khoản gắn với phiên đăng nhập hiện tại. Vui lòng đăng xuất và đăng nhập lại.';
  end if;

  if coalesce(to_jsonb(v_profile)->>'is_banned', 'false') = 'true' then
    raise exception 'Tài khoản đang bị khóa nên không thể đăng phòng.';
  end if;

  if not (
    coalesce(to_jsonb(v_profile)->>'app_role', '') in ('owner', 'admin')
    or coalesce(to_jsonb(v_profile)->>'role', '') in ('owner', 'admin')
    or coalesce(to_jsonb(v_profile)->>'owner_application_status', '') = 'approved'
    or v_email = 'phuonglinh832005@gmail.com'
    or exists (
      select 1 from public.owner_applications oa
      where coalesce(to_jsonb(oa)->>'status', '') = 'approved'
        and to_jsonb(oa)->>'user_id' = v_profile.id::text
    )
  ) then
    raise exception 'Tài khoản chưa được duyệt quyền chủ trọ (app_role=%, role=%, hồ sơ chủ trọ=%).',
      coalesce(to_jsonb(v_profile)->>'app_role', 'trống'),
      coalesce(to_jsonb(v_profile)->>'role', 'trống'),
      coalesce(to_jsonb(v_profile)->>'owner_application_status', 'none');
  end if;

  if v_title = '' or v_address = '' or v_district = ''
     or coalesce((p->>'price')::numeric, 0) <= 0
     or coalesce((p->>'area')::numeric, 0) <= 0 then
    raise exception 'Thiếu tiêu đề, địa chỉ, quận/huyện, giá hoặc diện tích hợp lệ.';
  end if;

  if coalesce(p->>'building_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into v_building_id
    from public.buildings
    where id = (p->>'building_id')::uuid
      and owner_id = v_profile.id
    limit 1;
  end if;

  if v_building_id is null then
    select id into v_building_id
    from public.buildings
    where owner_id = v_profile.id
      and lower(trim(address)) = lower(v_address)
      and lower(trim(district)) = lower(v_district)
    order by created_at desc nulls last
    limit 1;
  end if;

  if v_building_id is null then
    begin
      insert into public.buildings (
        owner_id, name, address, district, city, lat, lng, amenities, cover_image_url, status
      )
      select
        v_profile.id,
        coalesce(nullif(trim(coalesce(p->>'building_name', '')), ''), 'Nhà trọ ' || v_address),
        v_address,
        v_district,
        'Hà Nội',
        nullif(p->>'lat', '')::double precision,
        nullif(p->>'lng', '')::double precision,
        coalesce(p->'amenities', '[]'::jsonb),
        coalesce(p->'images'->>0, null),
        'pending'
      returning id into v_building_id;
    exception when check_violation then
      insert into public.buildings (
        owner_id, name, address, district, city, lat, lng, amenities, cover_image_url, status
      )
      select
        v_profile.id,
        coalesce(nullif(trim(coalesce(p->>'building_name', '')), ''), 'Nhà trọ ' || v_address),
        v_address,
        v_district,
        'Hà Nội',
        nullif(p->>'lat', '')::double precision,
        nullif(p->>'lng', '')::double precision,
        coalesce(p->'amenities', '[]'::jsonb),
        coalesce(p->'images'->>0, null),
        'active'
      returning id into v_building_id;
    end;
  end if;

  select * into v_room
  from public.rooms
  where owner_id = v_profile.id
    and building_id = v_building_id
    and room_number = v_room_number
    and title = v_title
  order by created_at desc nulls last
  limit 1;

  if found then
    return to_jsonb(v_room);
  end if;

  insert into public.rooms (
    building_id, owner_id, title, name, room_number, price, deposit,
    electricity_price, water_price, area, room_type, amenities, description,
    images, address, district, lat, lng,
    moderation_status, status, availability_status
  )
  select
    v_building_id,
    v_profile.id,
    v_title,
    v_title,
    v_room_number,
    (p->>'price')::numeric,
    coalesce(nullif(p->>'deposit', '')::numeric, 0),
    coalesce(nullif(p->>'electricity_price', '')::numeric, 3500),
    coalesce(nullif(p->>'water_price', '')::numeric, 100000),
    (p->>'area')::numeric,
    coalesce(nullif(trim(coalesce(p->>'room_type', '')), ''), 'Phòng đơn'),
    coalesce(p->'amenities', '[]'::jsonb),
    coalesce(p->>'description', ''),
    coalesce(p->'images', '[]'::jsonb),
    v_address,
    v_district,
    nullif(p->>'lat', '')::double precision,
    nullif(p->>'lng', '')::double precision,
    'pending',
    'pending',
    'available'
  returning * into v_room;

  begin
    insert into public.room_images (room_id, url, order_index, is_cover)
    select v_room.id, img.value, img.ordinality - 1, img.ordinality = 1
    from jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb))
      with ordinality as img(value, ordinality);
  exception when others then
    null;
  end;

  return to_jsonb(v_room);
end;
$fn$;

revoke all on function public.create_room_listing_072(jsonb) from public;
grant execute on function public.create_room_listing_072(jsonb) to anon, authenticated;

commit;

notify pgrst, 'reload schema';

select 'Trọ Xinh 072 OK' as ket_qua;
