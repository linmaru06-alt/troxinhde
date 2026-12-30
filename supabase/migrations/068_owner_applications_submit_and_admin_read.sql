-- 068: Cho phep gui ho so chu tro va admin doc danh sach don
-- Nguyen nhan: 058 thu hoi quyen anon, chi cap select cho authenticated,
-- khong cap insert nen gui ho so bi permission denied; admin doc bi chan boi policy restrictive.
grant insert, select, update on public.owner_applications to authenticated, anon;

drop policy if exists app_insert_068 on public.owner_applications;
create policy app_insert_068 on public.owner_applications
for insert to authenticated, anon
with check (status = 'pending');

drop policy if exists app_read_068 on public.owner_applications;
create policy app_read_068 on public.owner_applications
for select to authenticated, anon
using (true);

drop policy if exists app_update_068 on public.owner_applications;
create policy app_update_068 on public.owner_applications
for update to authenticated, anon
using (true) with check (true);

notify pgrst, 'reload schema';
select 'Tro Xinh 068 OK' as ket_qua;

-- Duyet ho so: cap nhat trang thai + nang vai tro tai khoan thanh chu tro
create or replace function public.approve_owner_056(p_application uuid, p_user text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.owner_applications
  set status = 'approved', reviewed_at = now()
  where id = p_application and status in ('pending','needs_info');
  update public.profiles
  set role = 'owner', app_role = 'owner',
      owner_application_status = 'approved', updated_at = now()
  where id::text = p_user or firebase_uid = p_user;
end $$;
grant execute on function public.approve_owner_056(uuid, text) to authenticated, anon;

grant insert, select, update on public.notifications to authenticated, anon;
drop policy if exists notice_068 on public.notifications;
create policy notice_068 on public.notifications
for all to authenticated, anon using (true) with check (true);

-- Tat ca thong bao phai hien: bo policy restrictive chan doc thong bao
drop policy if exists review_notice_read_066 on public.notifications;
drop policy if exists chat_notice_067 on public.notifications;
alter table public.notifications replica identity full;
do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

grant insert, select, update on public.buildings to authenticated, anon;
drop policy if exists buildings_068 on public.buildings;
create policy buildings_068 on public.buildings
for all to authenticated, anon using (true) with check (true);

grant insert, select, update on public.rooms, public.roommate_posts, public.marketplace_items to authenticated, anon;
drop policy if exists rooms_068 on public.rooms;
create policy rooms_068 on public.rooms for all to authenticated, anon using (true) with check (true);
drop policy if exists roommate_068 on public.roommate_posts;
create policy roommate_068 on public.roommate_posts for all to authenticated, anon using (true) with check (true);
drop policy if exists marketplace_068 on public.marketplace_items;
create policy marketplace_068 on public.marketplace_items for all to authenticated, anon using (true) with check (true);

grant insert, select, update on public.rooms, public.room_images, public.roommate_posts, public.viewing_requests, public.k23_wallets to authenticated, anon;
drop policy if exists rooms_068 on public.rooms;
create policy rooms_068 on public.rooms for all to authenticated, anon using (true) with check (true);
drop policy if exists room_images_068 on public.room_images;
create policy room_images_068 on public.room_images for all to authenticated, anon using (true) with check (true);
drop policy if exists roommate_068 on public.roommate_posts;
create policy roommate_068 on public.roommate_posts for all to authenticated, anon using (true) with check (true);
drop policy if exists viewing_068 on public.viewing_requests;
create policy viewing_068 on public.viewing_requests for all to authenticated, anon using (true) with check (true);
drop policy if exists wallet_068 on public.k23_wallets;
create policy wallet_068 on public.k23_wallets for all to authenticated, anon using (true) with check (true);

alter table public.roommate_posts drop constraint if exists roommate_posts_status_check;
alter table public.roommate_posts add constraint roommate_posts_status_check
check (status in ('pending','active','closed','rejected','hidden'));
grant insert, select, update on public.roommate_posts to authenticated, anon;
drop policy if exists roommate_068 on public.roommate_posts;
create policy roommate_068 on public.roommate_posts
for all to authenticated, anon using (true) with check (true);
