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
