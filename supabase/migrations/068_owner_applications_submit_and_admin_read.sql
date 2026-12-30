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
